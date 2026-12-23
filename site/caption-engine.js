/* Caption Pace's local subtitle parser and timing checks. */
export const DEFAULTS = Object.freeze({
  max_cps: 18,
  min_duration_ms: 650,
  min_gap_ms: 80,
  max_line_chars: 42,
});

export const PROFILES = {
  general: DEFAULTS,
  "en-us": {...DEFAULTS, max_cps: 20},
  "zh-hans": {...DEFAULTS, max_cps: 9, max_line_chars: 16},
};
export const RULE_LABELS = {
  "empty-cue": "Empty cue",
  "fast-reading": "Fast reading",
  "invalid-block": "Invalid WebVTT block",
  "invalid-header": "Invalid WebVTT header",
  "invalid-timing": "Invalid timing",
  "long-line": "Long line",
  "no-cues": "No cues",
  "nonpositive-duration": "Nonpositive duration",
  "out-of-order": "Out of order",
  overlap: "Overlap",
  "possible-missing-separator": "Possible missing blank line",
  "short-duration": "Short cue",
  "short-gap": "Short gap",
};

const SRT_TIME = /^([0-9]{2,9}):([0-5][0-9]):([0-5][0-9]),([0-9]{3})$/;
const VTT_TIME = /^(?:([0-9]{1,9}):)?([0-5][0-9]):([0-5][0-9])\.([0-9]{3})$/;
const TIME_LINE = /^\s*(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+.*?)?\s*$/;
const VTT_HEADER = /^WEBVTT(?:[ \t].*)?$/;
const NOTE_HEADER = /^NOTE(?:[ \t].*)?$/;
const IGNORED_CHAR = /[\p{White_Space}\p{Mn}\p{Mc}\p{Me}\p{Cf}\x1c-\x1f]/u;
const BASIC_NAMES = Object.freeze({
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0",
  lrm: "\u200e", rlm: "\u200f", copy: "\u00a9", reg: "\u00ae",
  ndash: "\u2013", mdash: "\u2014", hellip: "\u2026", trade: "\u2122",
});
const C1_REFERENCES = Object.freeze({
  128: 8364, 130: 8218, 131: 402, 132: 8222, 133: 8230, 134: 8224,
  135: 8225, 136: 710, 137: 8240, 138: 352, 139: 8249, 140: 338,
  142: 381, 145: 8216, 146: 8217, 147: 8220, 148: 8221, 149: 8226,
  150: 8211, 151: 8212, 152: 732, 153: 8482, 154: 353, 155: 8250,
  156: 339, 158: 382, 159: 376,
});

function finding(code, line, message, cue = null, evidence = {}) {
  return { code, line, cue: cue?.number ?? null, message, evidence };
}

function* blocks(lines, start, vtt) {
  let first = start;
  let body = [];
  let timed = false;
  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    // A space-only WebVTT display row isn't empty. Continue accepting
    // padded separators before the next timecode or cue identifier.
    let padding = false;
    if (vtt && timed && /^[ \t]+$/.test(line)) {
      const after = lines[index + 1] ?? "";
      const identifier = after.trim() && lines[index + 2]?.includes("-->");
      const marker = NOTE_HEADER.test(after.trim()) || ["STYLE", "REGION"].includes(after.trim());
      padding = !after.includes("-->") && !identifier && !marker;
    }
    if (line.trim() || padding) {
      if (body.length === 0) first = index;
      body.push(line);
      if (body.length <= 2 && line.includes("-->")) timed = true;
    } else if (body.length > 0) {
      yield [first + 1, body];
      body = [];
      timed = false;
    }
  }
  if (body.length > 0) yield [first + 1, body];
}

function timestamp(token, format) {
  const parts = (format === "vtt" ? VTT_TIME : SRT_TIME).exec(token);
  if (!parts) return null;
  const [hour, minute, second, millis] = parts.slice(1).map(part => Number(part || 0));
  return ((hour * 60 + minute) * 60 + second) * 1000 + millis;
}

export function parse(filename, text) {
  if (typeof filename !== "string" || typeof text !== "string") {
    throw new TypeError("Expected a filename and subtitle text.");
  }
  const extension = filename.slice(-4).toLowerCase();
  if (extension !== ".srt" && extension !== ".vtt") throw new Error("Use an .srt or .vtt subtitle file.");
  const format = extension.slice(1);

  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  const findings = [];
  const cues = [];
  let start = 0;
  if (format === "vtt") {
    if (!VTT_HEADER.test(lines[0]) || lines[0].includes("-->")) {
      findings.push(finding("invalid-header", 1, "Expected a WEBVTT header on the first line."));
    } else {
      start = 1;
      while (start < lines.length && lines[start].trim() && !lines[start].includes("-->")) start += 1;
      if (start < lines.length && lines[start].trim()) {
        findings.push(finding("invalid-header", start + 1, "Insert an empty line before the first cue."));
        if (start > 1 && !lines[start - 1].includes(":")) start -= 1;
      }
    }
  }

  let number = 0;
  for (const [firstLine, block] of blocks(lines, start, format === "vtt")) {
    const first = block[0].trim();
    if (format === "vtt") {
      if (NOTE_HEADER.test(first)) continue;
      if ((first === "STYLE" || first === "REGION") && !block[1]?.includes("-->")) {
        if (number > 0) findings.push(finding("invalid-block", firstLine, "Move this " + first + " block before the first cue."));
        continue;
      }
    }

    number += 1;
    const offset = first.includes("-->") ? 0 : 1;
    const line = firstLine + Math.min(offset, block.length - 1);
    if (offset >= block.length) {
      findings.push(finding("invalid-timing", line, "This cue has no timing line."));
      continue;
    }
    const range = TIME_LINE.exec(block[offset]);
    if (!range) {
      findings.push(finding("invalid-timing", line, "Expected a start time, -->, and an end time."));
      continue;
    }
    const start_ms = timestamp(range[1], format);
    const end_ms = timestamp(range[2], format);
    if (start_ms === null || end_ms === null) {
      const template = format === "srt" ? "HH:MM:SS,mmm" : "[HH:]MM:SS.mmm";
      findings.push(finding("invalid-timing", line, "Expected " + template + " timestamps."));
      continue;
    }
    const payload = block.slice(offset + 1);
    const cue = { number, line, identifier: offset ? first : null, start_ms, end_ms, text: payload.join("\n") };
    // WebVTT playback parsing recovers one-digit hours. Source timestamps need at least two.
    if (format === "vtt" && (range[1].indexOf(":") === 1 || range[2].indexOf(":") === 1)) {
      findings.push(finding("invalid-timing", line, "WebVTT hours need at least two digits. Add a leading zero.", cue));
    }
    if (payload.some(value => value.includes("-->"))) {
      findings.push(finding("possible-missing-separator", line, "Cue payload contains -->. Check for a missing blank line."));
    }
    cues.push(cue);
  }
  if (number === 0) findings.push(finding("no-cues", 1, "No timed cues found."));
  return { file: filename, format, cues, findings };
}

function decodeNumeric(reference) {
  const hex = reference[1]?.toLowerCase() === "x";
  const point = Number.parseInt(reference.slice(hex ? 2 : 1), hex ? 16 : 10);
  if (point === 0 || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff)) return "\ufffd";
  if ((point >= 1 && point <= 8) || point === 11 || (point >= 14 && point <= 31) ||
      point === 127 || (point >= 0xfdd0 && point <= 0xfdef) || (point & 0xffff) >= 0xfffe) return "";
  return String.fromCodePoint(C1_REFERENCES[point] ?? point);
}

function decodeReferences(text) {
  // Only ampersand-plus-alphanumeric named references enter the inert
  // decoder. Raw caption markup never enters any HTML parser.
  let decoder;
  return text.replace(/&(#(?:[xX][0-9a-fA-F]+|[0-9]+);?|[A-Za-z][A-Za-z0-9]{0,31};?)/g,
    (raw, reference) => {
      if (reference.startsWith("#")) return decodeNumeric(reference);
      const name = reference.replace(/;$/, "");
      if (Object.hasOwn(BASIC_NAMES, name) && reference.endsWith(";")) return BASIC_NAMES[name];
      if (typeof document === "undefined") return Object.hasOwn(BASIC_NAMES, name) ? BASIC_NAMES[name] : raw;
      decoder ??= document.createElement("textarea");
      decoder.innerHTML = raw;
      return decoder.textContent;
    });
}

export function visibleText(text) {
  return decodeReferences(text
    .replace(/<br[ \t]*\/?[ \t]*>/gi, "\n")
    .replace(/<\/?(?:b|i|u|c|v|lang|ruby|rt|font)(?:[. \t][^<>\n]*)?>/gi, "")
    .replace(/<(?:[0-9]{2,9}:)?[0-9]{2}:[0-9]{2}\.[0-9]{3}>/g, "")
    .replace(/\{\\[^{}\n]+\}/g, ""));
}

function countCharacters(line) {
  let count = 0;
  for (const char of line) if (!IGNORED_CHAR.test(char)) count += 1;
  return count;
}

function validatedLimits(overrides) {
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new TypeError("Expected an object containing numeric thresholds.");
  }
  const limits = { ...DEFAULTS, ...overrides };
  const { max_cps, min_duration_ms, min_gap_ms, max_line_chars } = limits;
  if (!Number.isFinite(max_cps) || max_cps <= 0) {
    throw new RangeError("Maximum reading pace must be finite and positive.");
  }
  if (!Number.isSafeInteger(min_duration_ms) || min_duration_ms < 0 ||
      !Number.isSafeInteger(min_gap_ms) || min_gap_ms < 0 ||
      !Number.isSafeInteger(max_line_chars) || max_line_chars < 1) {
    throw new RangeError("Duration and gap must be nonnegative integers, and line length must be a positive integer.");
  }
  return limits;
}

export function formatPace(value, precision) {
  // Match Python's even-digit rule for exact decimal halfway values.
  const scale = 10 ** precision;
  const scaled = value * scale;
  const lower = Math.floor(scaled);
  if (scaled - lower === 0.5 && lower % 2 === 0 &&
      Number.isInteger(value * 2 ** (precision + 1))) {
    return (lower / scale).toFixed(precision);
  }
  return value.toFixed(precision);
}

function cueMetrics(cue, preceding, limits, findings) {
  const text = visibleText(cue.text);
  const lengths = text.split("\n").map(countCharacters);
  const characters = lengths.reduce((sum, length) => sum + length, 0);
  const duration_ms = cue.end_ms - cue.start_ms;
  const cps = duration_ms > 0 ? characters * 1000 / duration_ms : null;

  if (preceding && cue.start_ms < preceding.start_ms) {
    findings.push(finding("out-of-order", cue.line, "This cue starts before cue " + preceding.number + ".",
      cue, { other_cue: preceding.number }));
  }
  if (!characters) findings.push(finding("empty-cue", cue.line, "This cue has no visible characters.", cue));
  if (duration_ms <= 0) {
    findings.push(finding("nonpositive-duration", cue.line, "End time must be later than start time.", cue, { duration_ms }));
  } else if (duration_ms < limits.min_duration_ms) {
    findings.push(finding("short-duration", cue.line, "Cue is displayed for only " + duration_ms + " ms.", cue, { duration_ms }));
  }
  if (cps !== null && cps > limits.max_cps) {
    const target = characters * 1000 / limits.max_cps;
    const durationHint = Number.isFinite(target) && target <= 1e15
      ? "Add " + (Math.ceil(target) - duration_ms) + " ms or shorten the text."
      : "Shorten the text or use a longer display time.";
    findings.push(finding("fast-reading", cue.line, formatPace(cps, 2) + " chars/s. " + durationHint,
      cue, { cps: Number(formatPace(cps, 3)) }));
  }
  for (const [index, length] of lengths.entries()) {
    if (length > limits.max_line_chars) {
      const line = index + 1;
      findings.push(finding("long-line", cue.line, "Display line " + line + " has " + length + " counted characters.",
        cue, { display_line: line, characters: length }));
    }
  }
  return { ...cue, text, characters, duration_ms, cps: cps === null ? null : Number(formatPace(cps, 3)) };
}

function timelineFindings(cues, limits, findings) {
  const ordered = [...cues].sort((left, right) => left.start_ms - right.start_ms || left.number - right.number);
  // The cue whose end extends furthest remains active when a shorter cue
  // is entirely inside it. A single frontier also keeps this sweep linear.
  let frontier = null;
  for (const cue of ordered) {
    if (cue.end_ms <= cue.start_ms) continue;
    if (frontier !== null) {
      const gap = cue.start_ms - frontier.end_ms;
      if (gap < 0) {
        const overlap_ms = Math.min(cue.end_ms, frontier.end_ms) - cue.start_ms;
        const description = "Cues " + frontier.number + " and " + cue.number + " share " + overlap_ms + " ms.";
        findings.push(finding("overlap", cue.line, description, cue, { other_cue: frontier.number, overlap_ms }));
      } else if (gap > 0 && gap < limits.min_gap_ms) {
        const description = "Only " + gap + " ms of blank screen after cue " + frontier.number + ".";
        findings.push(finding("short-gap", cue.line, description, cue, { other_cue: frontier.number, gap_ms: gap }));
      }
    }
    if (frontier === null || frontier.end_ms < cue.end_ms) frontier = cue;
  }
}

export function analyze(parsed, overrides = {}) {
  const limits = validatedLimits(overrides);
  const findings = [...parsed.findings];
  const metrics = parsed.cues.map((cue, index) => cueMetrics(cue, parsed.cues[index - 1], limits, findings));
  timelineFindings(parsed.cues, limits, findings);
  findings.sort((left, right) => left.line - right.line ||
    (left.code < right.code ? -1 : left.code > right.code ? 1 : 0));
  const counts = {};
  for (const issue of findings) counts[issue.code] = (counts[issue.code] ?? 0) + 1;
  const finding_counts = Object.fromEntries(Object.keys(counts).sort().map(code => [code, counts[code]]));
  return { file: parsed.file, format: parsed.format, cue_count: metrics.length, finding_counts, cues: metrics, findings };
}

export function audit(filename, text, overrides = {}) {
  return analyze(parse(filename, text), overrides);
}

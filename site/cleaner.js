/* Use the same time parser as the checker. Everything in this module runs locally. */
import { audit, parse, PROFILES, visibleText } from "./caption-engine.js";

export const LIMIT = 5 * 1024 * 1024;
const GAP = 250;

export function clock(ms, separator = ".") {
  const pad = n => String(n).padStart(2, "0");
  return [pad(Math.floor(ms / 3600000)), pad(Math.floor(ms / 60000) % 60),
    pad(Math.floor(ms / 1000) % 60)].join(":") + separator + String(ms % 1000).padStart(3, "0");
}

function fail(code, line = 1) {
  throw Object.assign(new Error(code), { line, code });
}

function adjacent(left, right) {
  if (!left || !right || left.voiced || right.voiced) return false;
  const gap = right.start_ms - left.end_ms;
  return Math.abs(gap) <= GAP && right.start_ms > left.start_ms && right.end_ms >= left.end_ms;
}

// Only whole-line suffixes that reappear at the start of the next cue.
// A short bound keeps work linear even on unusual files with thousands of lines per cue.
function overlap(left, right) {
  if (!adjacent(left, right)) return 0;
  const a = left.keys, b = right.keys;
  for (let n = Math.min(a.length, b.length, 8); n; n--) {
    if (a.slice(-n).every((key, i) => key === b[i])) return n;
  }
  return 0;
}

export function inspectTrack(source) {
  if (source.length > LIMIT || new TextEncoder().encode(source).length > LIMIT) fail("size");
  const input = source.trim();
  if (!input) fail("empty");
  if (input.includes("\0")) fail("encoding");
  // Keep line numbers relative to the pasted source, including leading blanks.
  const leading = source.slice(0, source.length - source.trimStart().length);
  const offset = leading.match(/\r\n?|\n/g)?.length ?? 0;
  const vtt = /^WEBVTT(?:\s|$)/.test(input);
  const { cues, findings } = parse(vtt ? "input.vtt" : "input.srt", input);
  // Never export a partial subtitle file when a timing block failed to parse.
  if (findings.length) fail("format", findings[0].line + offset);
  const blocks = cues.map((cue, i) => {
    const line = cue.line + offset;
    if (cue.end_ms <= cue.start_ms || i && cues[i - 1].start_ms > cue.start_ms) fail("time", line);
    // Keep a 10 ms YouTube clear screen as a boundary during comparison.
    // Neither a missing payload nor an empty styling tag is a spacer.
    if (vtt && cue.identifier === null && cue.end_ms - cue.start_ms === 10 &&
        i > 0 && i + 1 < cues.length && /^[ \t]+(?:\n[ \t]+)*$/.test(cue.text) &&
        cues[i - 1].end_ms === cue.start_ms && cue.end_ms === cues[i + 1].start_ms &&
        cues[i - 1].text.trim() && cues[i + 1].text.trim()) {
      return { ...cue, line, voiced: false, lines: [], keys: [], spacer: true };
    }
    const voiced = /<v[. \t]/i.test(cue.text);
    const payload = cue.text.replace(/<v(?:\.[^\s<>]+)*[ \t]+([^<>\n]+)>/gi, "[$1] ");
    const lines = visibleText(payload).split(/\r\n?|\n/).map(s => s.trim()).filter(Boolean);
    if (!lines.length || lines.some(text => text.includes("-->"))) fail("payload", line);
    const keys = lines.map(s => s.normalize("NFC").replace(/\s+/gu, " "));
    return { ...cue, line, voiced, lines, keys };
  });
  return blocks.map((block, i) => {
    if (block.spacer) return { ...block, cut: 0 };
    const current = block.lines.length;
    const match = overlap(blocks[i - 1], block);
    // A roll-up track often has a very short, unchanged cue between two line updates.
    // Never merge a pair of identical standalone captions just because they touch.
    const next = blocks[i + 1];
    const bridge = match === current && next && next.lines.length > current &&
      overlap(block, next) === current &&
      (block.end_ms - block.start_ms <= GAP || blocks[i - 1].lines.length > current);
    const cut = match < current || bridge ? match : 0;
    return { ...block, cut };
  });
}

export function cleanTrack(blocks, keep = new Set()) {
  const cues = [];
  let removed = 0;
  let spacers = 0;
  for (const b of blocks) {
    if (b.spacer) {
      spacers++;
      continue;
    }
    const cut = keep.has(b.number) ? 0 : b.cut;
    removed += cut;
    if (cut === b.lines.length) {
      // Carry the brief unchanged display time into the preceding subtitle.
      cues.at(-1).end_ms = b.end_ms;
    } else {
      cues.push({ number: b.number, start_ms: b.start_ms, end_ms: b.end_ms,
        text: b.lines.slice(cut).join("\n") });
    }
  }
  return { cues, removed, spacers };
}

export function renderTrack(cues, format) {
  if (format === "txt") return cues.map(c => c.text).join("\n") + "\n";
  if (!["srt", "vtt"].includes(format)) throw new TypeError("Unknown output format");
  const vtt = format === "vtt";
  const stamp = ms => clock(ms, vtt ? "." : ",");
  const caption = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return (vtt ? "WEBVTT\n\n" : "") + cues.map((cue, i) =>
    (vtt ? "" : String(i + 1) + "\n") + stamp(cue.start_ms) + " --> " +
    stamp(cue.end_ms) + "\n" + caption(cue.text)
  ).join("\n\n") + "\n";
}

// Review the actual export after cuts, restores, renumbering and bridge merges.
// Use the serialized VTT so escaped text is decoded exactly once by the checker.
export function checkExport(cues, profile, name = "captions") {
  if (!Object.hasOwn(PROFILES, profile)) throw new TypeError("Unknown reading profile");
  const limits = PROFILES[profile];
  const file = audit(name + ".clean.vtt", renderTrack(cues, "vtt"), limits);
  return {schema_version: 1, limits, files: [file]};
}

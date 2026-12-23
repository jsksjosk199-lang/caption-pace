/* Recover complete word-highlight passes. The user's original is never edited. */
import { parse, visibleText } from "./caption-engine.js";

export const HIGHLIGHT_BYTES = 5 * 1024 * 1024;
const TIME = /^(\s*\S+[ \t]+-->[ \t]+)(\S+)([ \t]*)$/;
const WORD = /<u>([^<>\r\n]+)<\/u>/;
const special = /[<>]|\{\\/;
const blank = /^\s*$/u;

function problem(code, line = 1) {
  throw Object.assign(new Error(code), { code, line });
}

function describe(cue, lines, srt) {
  const payload = cue.text;
  const start = cue.line - 1;
  const head = start - (cue.identifier === null ? 0 : 1);
  const tail = start + 1 + payload.split("\n").length;
  const time = TIME.exec(lines[start]);
  const id = cue.identifier;
  const match = WORD.exec(payload);
  const word = match?.[1];
  const left = match?.index;
  const text = match ? payload.slice(0, left) + word + payload.slice(left + match[0].length) : payload;
  const mark = word && !/\s/u.test(word)
    ? { left, right: left + word.length } : null;
  // Only accept literal Whisper-style markup. Styled captions, speakers, custom
  // IDs and position settings are still carried into the output unchanged.
  const eligible = Boolean(time && (id === null || srt && id === String(cue.number)) &&
    !special.test(text) && (!match || mark));
  return { cue, text, mark, head, tail, time, eligible };
}

function joined(a, b, lines) {
  if (!b?.eligible || a.text !== b.text || a.cue.end_ms !== b.cue.start_ms) return false;
  // Do not skip a NOTE, STYLE, REGION or any other intervening block.
  for (let i = a.tail; i < b.head; i++) if (!blank.test(lines[i])) return false;
  return true;
}

// A reset to the left edge is a separate utterance, even with identical text.
// One unmarked frame may fill a pause, but only between two moving highlights.
function completePass(frames, first, lines) {
  const start = frames[first];
  if (!start.eligible || !start.mark || !blank.test(start.text.slice(0, start.mark.left))) return null;
  let last = first;
  let right = start.mark.right;
  let words = 1;
  const finish = start.text.trimEnd().length;
  while (right < finish) {
    let next = last + 1;
    if (!joined(frames[last], frames[next], lines)) return null;
    if (!frames[next].mark) {
      if (!joined(frames[next], frames[next + 1], lines)) return null;
      next++;
    }
    const mark = frames[next].mark;
    if (!mark || mark.left < right || !blank.test(start.text.slice(right, mark.left))) return null;
    right = mark.right;
    words++;
    last = next;
  }
  if (words < 2 || frames[last].cue.end_ms <= start.cue.start_ms) return null;
  return { first, last, words, text: start.text,
    start_ms: start.cue.start_ms, end_ms: frames[last].cue.end_ms };
}

export function inspectHighlights(source) {
  if (typeof source !== "string") throw new TypeError("Expected subtitle text.");
  if (source.length > HIGHLIGHT_BYTES || new TextEncoder().encode(source).length > HIGHLIGHT_BYTES) problem("size");
  if (source.includes("\0")) problem("encoding");
  if (!source.trim()) problem("empty");
  const bom = source.startsWith("\ufeff") ? "\ufeff" : "";
  const eol = source.match(/\r\n|\r|\n/)?.[0] ?? "\n";
  const lines = source.slice(bom.length).split(/\r\n?|\n/);
  const offset = lines.findIndex(line => !blank.test(line));
  const body = lines.slice(offset).join("\n");
  const format = /^WEBVTT(?:\s|$)/.test(body) ? "vtt" : "srt";
  const { cues, findings } = parse("input." + format, body);
  if (findings.length) problem("format", findings[0].line + offset);
  if (cues.length > 20000) problem("limit");
  const frames = cues.map((cue, i) => {
    cue.line += offset;
    if (cue.start_ms > cue.end_ms || i && cues[i - 1].start_ms > cue.start_ms) problem("time", cue.line);
    if (!visibleText(cue.text).trim()) problem("payload", cue.line);
    return describe(cue, lines, format === "srt");
  });
  const groups = [];
  for (let i = 0; i < frames.length; i++) {
    const group = completePass(frames, i, lines);
    if (group) {
      groups.push(group);
      i = group.last;
    }
  }
  const sequential = format === "srt" && frames.every(f => f.cue.identifier === String(f.cue.number));
  return { groups, frames, format, source, bom, eol, lines, sequential };
}

export function restoreHighlights(track, keep = new Set()) {
  const { frames, format, groups, source, lines, eol, bom, sequential } = track;
  const picked = new Map(groups.filter(g => !keep.has(g.first)).map(g => [g.first, g]));
  const transcript = [], rewritten = [];
  let cursor = 0, left = 0, hidden = 0, zero = 0, zeroLine = null;
  const copyUntil = end => {
    while (cursor < end) rewritten.push(lines[cursor++]);
  };
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    copyUntil(f.head);
    if (sequential) {
      rewritten.push(String(transcript.length + 1));
      cursor++;
    }
    const group = picked.get(i);
    if (!group) {
      if (/<u>/i.test(f.cue.text)) left++;
      // Whisper can round a word to 0 ms. Preserve it when the whole pass
      // isn't selected, count it, and let the UI offer text only in that case.
      if (f.cue.start_ms === f.cue.end_ms) {
        zero++;
        zeroLine ??= f.cue.line;
      }
      transcript.push(visibleText(f.cue.text));
      copyUntil(f.tail);
      continue;
    }
    const end = frames[group.last];
    rewritten.push(f.time[1] + end.time[2] + f.time[3], group.text);
    transcript.push(visibleText(group.text));
    cursor = end.tail;
    hidden += group.last - group.first;
    i = group.last;
  }
  copyUntil(lines.length);
  const timed = picked.size ? bom + rewritten.join(eol).replace(/\r\n|\r|\n/g, eol) : source;
  return { format, timed, transcript: transcript.join("\n") + "\n",
    merged: picked.size, count: transcript.length, hidden, left, zero, zeroLine };
}

import { parse } from "./caption-engine.js";
import { inspectTrack, LIMIT } from "./cleaner.js";

// Suggest a single edit only when there is one structural finding and the
// entire result passes the regular cleaner. Nothing applies it automatically.
// Preserve the original BOM, line endings, timing settings and dialogue.
export function suggestSeparator(source) {
  if (!source || source.length > LIMIT || source.includes("\0") ||
      new TextEncoder().encode(source).length > LIMIT) return null;
  const vtt = /^WEBVTT(?:\s|$)/.test(source.trimStart());
  const ext = vtt ? "vtt" : "srt";
  const { cues, findings } = parse("input." + ext, source);
  if (findings.length !== 1 || !cues.length) return null;
  const [issue] = findings;
  const lines = source.split(/\r\n?|\n/);
  const empty = cues.filter(c => !c.text);
  let index, insert;
  if (issue.code === "invalid-timing" && empty.length === 1) {
    // A timestamp, exactly one empty line, then an orphaned dialogue block.
    // A two-line block reports its *second* line as the invalid timing line.
    index = empty[0].line;
    const dialogue = lines[index + 1]?.trim();
    if (lines[index] !== "" || !dialogue || /^\d+$/.test(dialogue) ||
        /^(?:NOTE(?:\s|$)|STYLE$|REGION$|WEBVTT(?:\s|$))/.test(dialogue) ||
        issue.line < index + 2 || issue.line > index + 3) return null;
    insert = false;
  } else if (issue.code === "possible-missing-separator" && !empty.length) {
    const cue = cues.find(c => c.line === issue.line);
    if (!cue) return null;
    const payload = cue.text.split("\n");
    const arrow = payload.findIndex(line => line.includes("-->"));
    if (arrow < 1 || arrow === payload.length - 1) return null;
    index = cue.line + arrow;
    // For numbered SRT, keep the next identifier with its own timecode.
    // Don't guess the boundary for named cues or mixed numbering.
    if (!vtt && cue.identifier !== null) {
      if (arrow < 2 || cue.identifier !== String(cue.number) ||
          payload[arrow - 1] !== String(cue.number + 1)) return null;
      index--;
    } else if (cues.some(c => c.identifier !== null) || /^\d+$/.test(payload[arrow - 1].trim())) {
      return null;
    }
    insert = true;
  } else {
    return null;
  }

  // Find the exact string offset, including mixed CRLF/LF/CR separators.
  const breaks = /\r\n?|\n/g;
  let previous;
  for (let i = 0; i < index; i++) previous = breaks.exec(source);
  if (!previous) return null;
  const at = breaks.lastIndex;
  const change = insert ? previous[0] : breaks.exec(source)?.[0];
  if (!change) return null;
  const fixed = source.slice(0, at) + (insert ? change + source.slice(at) : source.slice(at + change.length));
  let checked;
  try {
    checked = inspectTrack(fixed);
  } catch (error) {
    if (error.code) return null;
    throw error;
  }
  if (checked.length !== cues.length + Number(insert)) return null;
  if (insert && !vtt && checked.some(c => c.identifier !== null && c.identifier !== String(c.number))) return null;
  const excerpt = line => Array.from(line.slice(0, 180)).slice(0, 84).join("") + (line.length > 84 ? "…" : "");
  const before = excerpt(lines[index - 1]);
  const after = excerpt(lines[index + Number(!insert)]);
  return { line: index + 1, insert, fixed, ext, before, after };
}

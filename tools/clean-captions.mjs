#!/usr/bin/env node
// No package install. Write only the result to stdout for use in a pipeline.
import { readFileSync, statSync } from "node:fs";
import { LIMIT, inspectTrack, cleanTrack, renderTrack } from "../site/cleaner.js";

const [source, format = "txt", ...extra] = process.argv.slice(2);
const usage = "Usage: node tools/clean-captions.mjs INPUT.{vtt,srt} [txt|srt|vtt]";
if (source === "--help") {
  console.log(usage);
} else if (!source || !["txt", "srt", "vtt"].includes(format) || extra.length) {
  console.error(usage);
  process.exitCode = 2;
} else {
  try {
    const info = statSync(source);
    if (!info.isFile() || info.size > LIMIT) throw new Error("Select a UTF-8 subtitle file up to 5 MiB.");
    const input = new TextDecoder("utf-8", {fatal: true}).decode(readFileSync(source));
    const blocks = inspectTrack(input);
    const { cues, removed, spacers } = cleanTrack(blocks);
    process.stdout.write(renderTrack(cues, format));
    console.error("Caption Pace · %d input cues · %d repeated lines removed · %d output cues", blocks.length, removed, cues.length);
    if (spacers) console.error("%d blank 10 ms %s omitted", spacers, spacers === 1 ? "screen" : "screens");
  } catch (err) {
    console.error(err.line ? "Check subtitle near line " + err.line + " (" + err.code + ")." : err.message);
    process.exitCode = 2;
  }
}

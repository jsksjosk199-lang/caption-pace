import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectTrack, cleanTrack, renderTrack, clock, LIMIT } from "../site/cleaner.js";

const cue = (start, end, text) => clock(start) + " --> " + clock(end) + "\n" + text;
const track = (...cues) => "WEBVTT\n\n" + cues.join("\n\n") + "\n";
const input = track(cue(0, 2000, "A"), cue(2000, 4000, "A\nB"), cue(4000, 4010, "B"), cue(4010, 6900, "B\nC"));
const run = (s, keep) => cleanTrack(inspectTrack(s), keep);
const txt = s => renderTrack(run(s).cues, "txt");

test("a rolling window removes three lines and carries bridge duration", () => {
  const { cues, removed } = run(input);
  assert.equal(removed, 3);
  assert.deepEqual(cues.map(c => [c.start_ms, c.end_ms, c.text]),
    [[0, 2000, "A"], [2000, 4010, "B"], [4010, 6900, "C"]]);
  assert.equal(renderTrack(cues, "srt").split("\n\n")[2], "3\n00:00:04,010 --> 00:00:06,900\nC\n");
});
test("undo can keep an individual flagged cue or every repeat", () => {
  assert.equal(run(input, new Set([2])).cues[1].text, "A\nB");
  const all = run(input, new Set([2, 3, 4]));
  assert.equal(all.removed, 0);
  assert.equal(all.cues.length, 4);
});
test("keeps intentional one-line repetition, changed case, punctuation and distant matches", () => {
  const lines = ["No", "No", "no\nYes", "Yes!\nNow", "Now\nLater"];
  const s = track(...lines.map((v,i) => cue(i*1000, i*1000+(i===3?500:1000), v)));
  assert.equal(run(s).removed, 0);
});
test("handles real-world inline timings, spacing, identifiers, note blocks and Chinese", () => {
  const s = "\uFEFFWEBVTT\nKind: captions\nLanguage: zh\n\nNOTE test\n\n1\n00:00.000 --> 00:01.300 align:start position:0%\n<c>开始</c><00:00:00.700><c>吧</c>\n\nid\n00:01.300 --> 00:02.800\n开始吧\n再见！";
  assert.equal(txt(s.replaceAll("\n","\r\n")), "开始吧\n再见！\n");
});
test("SRT conversion keeps hours, literal markup and escaped entities safe", () => {
  const s = "1\n123:01:03,123 --> 123:01:05,001\n<i>R&amp;D</i> &lt;b&gt;\n\n2\n123:01:05,001 --> 123:01:07,010\nR&amp;D &lt;b&gt;\nNext";
  const { cues } = run(s);
  assert.equal(txt(s), "R&D <b>\nNext\n");
  for (const fmt of ["vtt","srt"]) {
    const result = renderTrack(cues, fmt);
    assert.match(result, /R&amp;D &lt;b&gt;/);
    assert.equal(txt(result), txt(s));
    assert.equal(run(result).cues[1].end_ms, cues[1].end_ms);
  }
});
test("keeps voice labels and avoids joining speakers or simultaneous captions", () => {
  const voiced = track(cue(0,1500,"<v Ann>Thanks</v>"),cue(1500,2200,"<v Bob>Thanks</v>\nOK"));
  assert.equal(txt(voiced), "[Ann] Thanks\n[Bob] Thanks\nOK\n");
  assert.equal(run(track(cue(0,2000,"Hi"),cue(500,2600,"Hi\nHello"))).removed, 0);
});
test("removes full line windows, never repeated fragments inside sentences", () => {
  const s = track(cue(0,1200,"A\nB\nC"), cue(1200,2400,"B\nC\nGo now"), cue(2400,3300,"now please"));
  assert.equal(txt(s), "A\nB\nC\nGo now\nnow please\n");
});
test("rejects empty, malformed, oversize and out-of-order tracks without partial output", () => {
  for (const [s,code] of [["","empty"],["\0bad","encoding"],["汉".repeat(LIMIT/2),"size"],
    [input+"\nnot a cue","format"],[track(cue(2000,1000,"X")),"time"],
    [track(cue(0,1000,"<c></c>")),"payload"],[track(cue(1100,1500,"a"),cue(0,500,"b")),"time"]]) {
    assert.throws(()=>run(s), {code});
  }
});

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("the CLI writes only clean dialogue to stdout, with counts on stderr", () => {
  const cli = fileURLToPath(new URL("../tools/clean-captions.mjs", import.meta.url));
  const fixture = fileURLToPath(new URL("../examples/rolling.vtt", import.meta.url));
  const cmd = (...args) => spawnSync(process.execPath, [cli, ...args], {encoding:"utf8"});
  const result = cmd(fixture);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "Set the camera by the window.\nWait for the clouds to part.\nNow take the shot.\n");
  assert.match(result.stderr, /3 repeated lines removed/);
  for (const fmt of ["srt","vtt"]) assert.equal(txt(cmd(fixture, fmt).stdout), result.stdout);
  const invalid = cmd(fixture, "html");
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, "");
});

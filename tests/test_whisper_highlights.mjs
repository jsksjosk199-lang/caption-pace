import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "../site/caption-engine.js";
import { inspectHighlights, restoreHighlights, HIGHLIGHT_BYTES } from "../site/whisper-highlights.js";
import { whisperExample } from "../site/whisper-example.js";

const a = "<u>Close</u> the door.";
const b = "Close <u>the</u> door.";
const c = "Close the <u>door.</u>";
const plain = "Close the door.";
const stamp = i => "00:" + String(i).padStart(2, "0") + ".000";
function vtt(lines) {
  return "WEBVTT\n\n" + lines.map((text, i) =>
    stamp(i) + " --> " + stamp(i + 1) + "\n" + text + "\n\n").join("");
}
const restore = (source, keep) => restoreHighlights(inspectHighlights(source), keep);
const without = source => {
  assert.equal(inspectHighlights(source).groups.length, 0);
  assert.equal(restore(source).timed, source);
};

test("Whisper tiny.en example restores the two distinct utterances and the last short gap", () => {
  const track = inspectHighlights(whisperExample);
  const output = restoreHighlights(track);
  assert.equal(track.frames.length, 12);
  assert.equal(track.groups.length, 3);
  assert.equal(output.merged, 3);
  assert.equal(output.zero, 0);
  assert.equal(output.hidden, 9);
  assert.equal(output.transcript, "Please close the door.\nPlease close the door.\nThe baby is sleeping.\n");
  const normalized = output.timed.replaceAll("\r\n", "\n");
  assert.equal(normalized, "1\n00:00:00,000 --> 00:00:02,900\nPlease close the door.\n\n" +
    "2\n00:00:02,900 --> 00:00:05,480\nPlease close the door.\n\n" +
    "3\n00:00:05,500 --> 00:00:06,880\nThe baby is sleeping.\n\n");
  without(output.timed);
  const one = restoreHighlights(track, new Set([0]));
  assert.equal(one.zero, 1);
  assert.equal(one.zeroLine, 14);
  assert.equal(one.count, 6);
  assert.equal(one.left, 4);
  assert.equal(restoreHighlights(track, new Set([0, 4, 8])).timed, whisperExample);
  assert.deepEqual(restoreHighlights(track), output);
});

test("word progress, plain pause, and an immediate restart are independent", () => {
  const source = vtt([a, plain, b, c, a, b, c, plain]);
  const track = inspectHighlights(source);
  assert.deepEqual(track.groups.map(g => [g.first, g.last, g.words]), [[0, 3, 3], [4, 6, 3]]);
  const kept = restoreHighlights(track, new Set([4]));
  assert.equal(kept.count, 5);
  assert.equal(kept.merged, 1);
  assert.equal(kept.timed, "WEBVTT\n\n00:00.000 --> 00:04.000\nClose the door.\n\n" +
    source.slice(source.indexOf("00:04.000 -->")));
  assert.equal(restoreHighlights(track).transcript, (plain + "\n").repeat(3));
});

test("ordinary repeats, repeated underlining, incomplete passes and changed wording survive", () => {
  for (const sequence of [
    [plain, plain], [a, a], [b, c], [c, b, a], [a, b], [a, c], [a, b, a, b],
    ["<u>Again!</u>", "<u>Again!</u>"], [a, b, "Close the <u>Door.</u>"],
    [a, plain, plain, b, c], [a, b, "Close the <u>door</u>."],
    [a, "Close <u>the</u> <u>door.</u>"], [a, "Close <u>the door.</u>"],
    ["<u>Close</u> the door.", "Close <u>the</u>  door.", c],
  ]) without(vtt(sequence));
});

test("only time-contiguous cues without settings, notes, custom IDs or voice markup can join", () => {
  const file = vtt([a, b, c]);
  for (const text of [
    file.replace("00:01.000 -->", "00:01.001 -->"),
    file.replace("00:01.000 -->", "00:00.999 -->"),
    file.replace("00:01.000 -->", "NOTE source\n\n00:01.000 -->"),
    file.replace("00:01.000 -->", "second\n00:01.000 -->"),
    file.replace(" --> 00:02.000", " --> 00:02.000 align:start"),
    vtt([a, b, c].map(t => "<v Speaker>" + t)),
    vtt([a, b, c].map(t => "<i>" + t + "</i>")),
    vtt([a, b, c].map(t => "&lt;u&gt;" + t.replace(/<\/?u>/g, ""))),
    vtt([a, b, c].map(t => "{\\an8}" + t)),
  ]) without(text);
});

test("plain pauses between adjacent Chinese words and multiline highlights retain layout", () => {
  const src = vtt(["<u>等</u>一\n等！", "等一\n等！", "等<u>一</u>\n等！", "等一\n<u>等！</u>"]);
  for (const eol of ["\n", "\r\n", "\r"]) {
    for (const bom of ["", "\ufeff"]) {
      const raw = bom + src.replaceAll("\n", eol);
      const out = restore(raw);
      assert.equal(out.count, 1);
      assert.equal(out.timed, bom + "WEBVTT\n\n00:00.000 --> 00:04.000\n等一\n等！\n\n".replaceAll("\n", eol));
      assert.equal(out.transcript, "等一\n等！\n");
      assert.equal(restore(raw, new Set([0])).timed, raw);
    }
  }
});

test("a timed copy retains untouched markup, headers and spacing", () => {
  const file = vtt(["<v Sam>Hey &amp; hi.</v>", a, b, c, "<i>Fine.</i>"])
    .replace("WEBVTT", "WEBVTT - test\nKind: captions")
    .replace("00:01.000 -->", "NOTE speaker change\n\n00:01.000 -->");
  const out = restore(file);
  assert.equal(out.count, 3);
  assert.equal(out.transcript, "Hey & hi.\nClose the door.\nFine.\n");
  assert.ok(out.timed.startsWith(file.slice(0, file.indexOf("00:01.000 -->"))));
  assert.ok(out.timed.endsWith("00:04.000 --> 00:05.000\n<i>Fine.</i>\n\n"));
  assert.equal(parse("t.vtt", out.timed).cues[1].end_ms, 4000);
});

test("unresolved zero durations stay visible and invalid input cannot produce partial output", () => {
  const equal = vtt([a, b, c]).replace(" --> 00:03.000", " --> 00:02.000");
  assert.equal(restore(equal).zero, 0);
  assert.equal(restore(equal, new Set([0])).zero, 1);
  assert.equal(restore(equal.replaceAll(/00:0[12]\.000/g, "00:00.000")).zero, 3);
  for (const [src, code] of [
    ["   ", "empty"], ["\0", "encoding"], ["😀".repeat(HIGHLIGHT_BYTES / 4 + 1), "size"],
    ["\n\n1\nINVALID", "format"], [vtt([a, b, c]) + "BAD\n", "format"],
    [vtt([a, b, c]).replace(" --> 00:03.000", " --> 00:01.500"), "time"],
    [vtt(["<u></u>"]), "payload"],
    ["WEBVTT\n\n" + "00:00.000 --> 00:01.000\nX\n\n".repeat(20001), "limit"],
  ]) assert.throws(() => inspectHighlights(src), e => e.code === code);
});

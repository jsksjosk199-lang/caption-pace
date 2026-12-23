import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectTrack, cleanTrack, renderTrack, clock, LIMIT, checkExport } from "../site/cleaner.js";
import { audit, PROFILES } from "../site/caption-engine.js";
import { batchLimit, batchZip, prepareFile } from "../site/batch.js";
import { suggestSeparator } from "../site/separator.js";

const cue = (start, end, text) => clock(start) + " --> " + clock(end) + "\n" + text;
const track = (...cues) => "WEBVTT\n\n" + cues.join("\n\n") + "\n";
const input = track(cue(0, 2000, "A"), cue(2000, 4000, "A\nB"), cue(4000, 4010, "B"), cue(4010, 6900, "B\nC"));
const run = (s, keep) => cleanTrack(inspectTrack(s), keep);
const txt = s => renderTrack(run(s).cues, "txt");

test("space-padded WebVTT preserves numbers and doesn't cut across a 10 ms clear screen", () => {
  const data = track(cue(0,1000," \n42"), cue(1000,1010,"42\n "),
    cue(1010,2000,"42\nWait<00:01.300><c> here.</c>"), cue(2000,2010," \n "),
    cue(2010,3000,"\t\nWait here.\nReady."));
  for (const eol of ["\n", "\r\n", "\r"]) {
    const source = "\uFEFF" + data.replaceAll("\n", eol);
    const blocks = inspectTrack(source);
    const { cues, removed, spacers } = cleanTrack(blocks);
    assert.deepEqual([blocks.length, removed, spacers], [5, 2, 1]);
    assert.deepEqual(cues.map(c => [c.number, c.start_ms, c.end_ms]), [[1,0,1010],[3,1010,2000],[5,2010,3000]]);
    assert.equal(renderTrack(cues, "txt"), "42\nWait here.\nWait here.\nReady.\n");
    const restored = cleanTrack(blocks, new Set([2,3]));
    assert.equal(restored.removed, 0);
    assert.equal(restored.spacers, 1);
    assert.equal(restored.cues.length, 4);
    const batch = prepareFile({name:"42.vtt"}, 0, new TextEncoder().encode(source));
    assert.deepEqual([batch.sourceLines, batch.removed, batch.spacers], [6,2,1]);
    assert.equal(suggestSeparator(source), null);
    const report = audit("42.vtt", source);
    assert.equal(report.cue_count, 5);
    assert.equal(report.finding_counts["empty-cue"], 1);
    assert.equal(report.finding_counts["invalid-timing"], undefined);
  }
});

test("a clear screen must be unnamed, padded, 10 ms and touching two visible VTT cues", () => {
  const a = cue(0,1000,"A"), mid = cue(1000,1010," \n "), b = cue(1010,2000,"B");
  for (const input of [
    track(mid,b), track(a,mid), track(a,"id\n"+mid,b),
    track(a,mid,cue(1011,2000,"B")), track(cue(0,999,"A"),mid,b),
    track(a,cue(1000,1011," "),cue(1011,2000,"B")),
    track(a,cue(1000,1000," "),b), track(a,cue(1000,1010,""),b),
    track(a,cue(1000,1010,"<c></c>"),b), track(a,cue(1000,1010,"\u00a0"),b),
    track(a,mid,cue(1010,1020," "),cue(1020,2000,"B")),
    [a,mid,b].join("\n\n").replaceAll(".", ","),
  ]) assert.throws(() => run(input));
  for (const gap of [" \n", "\t\n \n", " \nnext\n", " \nNOTE private reminder\n\n"]) {
    assert.equal(txt("WEBVTT\n\n"+a+"\n"+gap+b), "A\nB\n");
  }
});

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
test("checking a restored bridge uses its actual duration and new export number", () => {
  const blocks = inspectTrack(input);
  const cleaned = checkExport(cleanTrack(blocks).cues, "general");
  assert.deepEqual(cleaned.files[0].findings, []);
  assert.equal(cleaned.files[0].cues[1].end_ms, 4010);
  const restored = checkExport(cleanTrack(blocks, new Set([3])).cues, "general");
  assert.equal(restored.files[0].cue_count, 4);
  assert.deepEqual(restored.files[0].finding_counts, {"fast-reading":1, "short-duration":1});
  assert.ok(restored.files[0].findings.every(item => item.cue === 3));
  assert.deepEqual(checkExport(cleanTrack(blocks).cues, "general"), cleaned);
});
test("SRT and VTT exports agree with the review for every reading profile", () => {
  const source = track(cue(0,1000,"一二三四五六七八九十"), cue(800,1900,"R&amp;D &lt;b&gt;"));
  const { cues } = run(source);
  for (const profile of ["general","zh-hans","en-us"]) {
    const result = checkExport(cues, profile, "旅程");
    assert.deepEqual(result.limits, PROFILES[profile]);
    assert.equal(result.files[0].file, "旅程.clean.vtt");
    assert.equal(result.files[0].cues[1].text, "R&D <b>");
    assert.equal(result.files[0].finding_counts.overlap, 1);
    assert.equal(result.files[0].finding_counts["fast-reading"] ?? 0, profile === "zh-hans" ? 1 : 0);
    for (const fmt of ["srt","vtt"]) {
      const actual = audit("export." + fmt, renderTrack(cues, fmt), PROFILES[profile]);
      const evidence = f => f.findings.map(({code, cue, evidence}) => ({code, cue, evidence}));
      assert.deepEqual(evidence(actual), evidence(result.files[0]));
    }
  }
  assert.throws(() => checkExport(cues, "bad"), TypeError);
});
test("source lines include leading blanks even after cue renumbering", () => {
  const blocks = inspectTrack("\uFEFF\r\n \r\n" + input.replaceAll("\n","\r\n"));
  const clean = cleanTrack(blocks);
  assert.equal(blocks[0].line, 5);
  assert.equal(clean.cues[2].number, 4);
  assert.equal(blocks[clean.cues[2].number - 1].line, 15);
  assert.throws(() => inspectTrack("\n\nWEBVTT\n\ninvalid"), {code:"format", line:5});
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

test("the browser entry point parses before bundling", () => {
  const ui = fileURLToPath(new URL("../site/cleaner-ui.js", import.meta.url));
  const result = spawnSync(process.execPath, ["--check", ui], {encoding: "utf8"});
  assert.equal(result.status, 0, result.stderr);
});

test("the Python cleaner and browser export the same multilingual fixtures", () => {
  const samples = [
    input,
    track(cue(0, 1000, "等等！"), cue(1000, 2000, "等等！")),
    track(cue(0, 1000, "Cafe\u0301"), cue(1250, 2100, "Café\n撮りましょう")),
    track(cue(0, 1200, "١\n٢\n٣"), cue(1200, 2200, "٢\n٣\n٤")),
    track(cue(0, 1100, "<v A>Wait</v>"), cue(1100, 2500, "<v B>Wait</v>\nOK")),
    track(cue(0, 1000, "R&amp;D &lt;b&gt;"), cue(1251, 2100, "R&amp;D &lt;b&gt;\nEnd")),
    "1\n123:01:03,123 --> 123:01:05,001\n<i>Yes</i>\n\n2\n123:01:05,001 --> 123:01:06,201\nYes\nNo",
  ];
  const expected = samples.map(source => {
    const {cues, removed} = run(source);
    return [removed, ...["txt", "srt", "vtt"].map(fmt => renderTrack(cues, fmt))];
  });
  const python = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
  const compare = [
    "import json, sys",
    "from caption_pace.cleaner import clean, render, FORMATS",
    "data = json.load(sys.stdin.buffer)",
    "print(json.dumps([[t.removed, *(render(t, f) for f in FORMATS)] for t in map(clean, data)]))",
  ].join("\n");
  const result = spawnSync(python, ["-c", compare], {cwd: fileURLToPath(new URL("..", import.meta.url)),
    input: JSON.stringify(samples), encoding: "utf8"});
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), expected);
});

test("batch outputs use flat, unique names and preserve real repeats", async () => {
  const bytes = new TextEncoder();
  const twice = track(cue(0, 1000, "Wait!"), cue(1000, 2000, "Wait!"));
  const batch = [input, twice].map((source, i) =>
    prepareFile({name: "../../CON/窗口.vtt"}, i, bytes.encode(source)));
  assert.deepEqual(batch.map(r => [r.sourceLines, r.removed]), [[6, 3], [2, 0]]);
  const blob = batchZip(batch);
  assert.equal(blob.type, "application/zip");
  const python = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
  const verify = [
    "import io, sys, zipfile",
    "z = zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))",
    "assert z.testzip() is None",
    "names = z.namelist()",
    "assert len(set(names)) == len(names) == 6",
    "assert all('/' not in n and '..' not in n for n in names)",
    "assert names[0].startswith('01-') and names[3].startswith('02-')",
    "assert all('\\u7a97\\u53e3' in n for n in names)",
    "assert z.read(names[0]) == b'A\\nB\\nC\\n'",
    "assert z.read(names[3]) == b'Wait!\\nWait!\\n'",
    "assert b'00:00:04,010' in z.read(names[1])",
    "assert z.read(names[2]).startswith(b'WEBVTT\\n\\n')",
  ].join("\n");
  const result = spawnSync(python, ["-c", verify], {input: Buffer.from(await blob.arrayBuffer())});
  assert.equal(result.status, 0, result.stderr?.toString());
});

test("batch limits and parse errors cannot yield an empty or partial track", () => {
  assert.equal(batchLimit(Array(20).fill({size: 1})), null);
  assert.equal(batchLimit(Array(21).fill({size: 1})), "many");
  assert.equal(batchLimit([{size: LIMIT}, {size: LIMIT}]), null);
  assert.equal(batchLimit([{size: LIMIT}, {size: LIMIT + 1}]), "total");
  assert.throws(() => batchZip([]), RangeError);
  const prepare = (buffer, name = "x.vtt") => prepareFile({name}, 0, buffer);
  assert.throws(() => prepare(new Uint8Array([0xff])), /encoding/);
  assert.throws(() => prepare(new Uint8Array(LIMIT + 1)), /size/);
  assert.throws(() => prepare(new Uint8Array(), "wrong.txt"), /extension/);
  assert.throws(() => prepare(new TextEncoder().encode(input + "\ninvalid")), {code: "format"});
});

test("a separator suggestion preserves BOM, mixed line endings, dialogue and style", () => {
  const first = "\uFEFF1\r\n00:00:00,000 --> 00:00:01,000\r\n";
  const rest = "<i>Wait!</i>\n你好。\r\n\r\n2\r\n00:00:01,000 --> 00:00:02,000\r\nWait!";
  const original = first + "\r\n" + rest;
  const edit = suggestSeparator(original);
  assert.deepEqual([edit.line, edit.insert, edit.ext], [3, false, "srt"]);
  assert.equal(edit.fixed, first + rest);
  assert.equal(txt(edit.fixed), "Wait!\n你好。\nWait!\n");
  assert.throws(() => inspectTrack(original), {code:"format"});
  assert.equal(suggestSeparator(edit.fixed), null);
});

test("a missing WebVTT separator goes before the timing line and keeps settings", () => {
  const first = "\uFEFFWEBVTT\nLanguage: fr\n\n00:00.000 --> 00:02.000\nA\nB\n";
  const second = "00:02.010 --> 00:04.000 align:start position:10%\nC\n";
  for (const eol of ["\n", "\r\n", "\r"]) {
    const convert = s => s.replaceAll("\n", eol);
    const edit = suggestSeparator(convert(first + second));
    assert.deepEqual([edit.line, edit.insert, edit.before, edit.ext], [7, true, "B", "vtt"]);
    assert.equal(edit.fixed, convert(first + "\n" + second));
    assert.equal(txt(edit.fixed), "A\nB\nC\n");
  }
});

test("missing separators in numbered SRT keep cue numbers out of the dialogue", () => {
  const first = "1\n00:00:00,000 --> 00:00:01,000\nHello.\n";
  const second = "2\n00:00:01,000 --> 00:00:02,000\nGoodbye.\n";
  const edit = suggestSeparator(first + second);
  assert.equal(edit.line, 4);
  assert.equal(edit.fixed, first + "\n" + second);
  assert.equal(txt(edit.fixed), "Hello.\nGoodbye.\n");
  assert.equal(suggestSeparator(first + second.replace(/^2/, "4")), null);
});

test("valid, invalid or ambiguous boundaries never silently change a track", () => {
  const start = "WEBVTT\n\n00:00.000 --> 00:01.000\n";
  const next = "00:01.000 --> 00:02.000\nB\n";
  for (const s of [
    "", input, start + "A\n\n" + next, start + "\n" + next, start + "A --> B\n",
    start + "\n\nA\n", start + "\nNOTE text\n", start + "\n2\n",
    start + "A\n42\n" + next, start + "A\n" + next + next,
    start + "\nA\n\n" + next.replace("\n", "\n\n"),
    start + "A\n00:02.000 --> 00:01.000\nB\n",
    start.replace("\n\n", "\n\nnamed\n") + "A\nother\n" + next,
    start + "\nA\u0000\n", start + "\n" + "X".repeat(LIMIT)
  ]) assert.equal(suggestSeparator(s), null);
});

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

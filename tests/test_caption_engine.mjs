import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import "./test_whisper_highlights.mjs";

import { DEFAULTS, analyze, audit, parse, visibleText } from "../site/caption-engine.js";
import { htmlReport } from "../site/report.js";
import { guideExample } from "../site/samples.js";

test("report labels agree with the number of cues and findings in both locales", () => {
  const first = "1\n00:00:00,000 --> 00:00:01,000\nOkay.";
  for (const [source, expected] of [
    ["", "0 cues · 1 finding"],
    [first, "1 cue · 0 findings"],
    [first.replace("01,000", "00,500"), "1 cue · 1 finding"],
    [first.replace("01,000", "00,100"), "1 cue · 2 findings"],
    [first + "\n\n2\n00:00:01,040 --> 00:00:03,000\nGo.", "2 cues · 1 finding"],
  ]) {
    const file = audit("example.srt", source);
    const report = {limits: DEFAULTS, files: [file]};
    assert.ok(htmlReport(report).includes("<p>" + expected + "</p>"), expected);
    const translated = htmlReport(report, "zh-CN");
    assert.ok(translated.includes(file.cues.length + " 条字幕 · " + file.findings.length + " 项问题"));
    assert.ok(translated.includes('"显示 " + visible + " 条字幕，共 " + rows.length + " 条"'));
    assert.ok(!translated.includes('"Showing " + visible'));
  }
});

test("padding WebVTT hours clears format warnings and preserves the overlap", () => {
  for (const [key, expected] of [
    ["hour-width", {"invalid-timing": 2, overlap: 1}],
    ["hour-width-padded", {overlap: 1}],
  ]) {
    const {tracks: [track]} = guideExample(`?example=${key}`);
    const result = audit(track.name, track.text);
    assert.equal(result.cue_count, 2);
    assert.deepEqual(result.finding_counts, expected);
    assert.equal(result.findings.find(({code}) => code === "overlap").evidence.overlap_ms, 500);
  }
});

const here = dirname(fileURLToPath(import.meta.url));
const fixtureRoot = resolve(here, "..");

test("shareable examples reproduce and fix the same 140 ms overlap in both formats", () => {
  for (const key of ["overlap", "fixed"]) {
    const {kind, tracks} = guideExample(`?example=${key}`);
    assert.equal(kind, key);
    assert.deepEqual(tracks.map(({name}) => name), [`subtitle-${key}.srt`, `subtitle-${key}.vtt`]);
    for (const {name, text} of tracks) {
      const result = audit(name, text);
      assert.equal(result.cue_count, 2);
      assert.deepEqual(result.findings.map(({code, evidence}) => [code, evidence.overlap_ms]),
        key === "overlap" ? [["overlap", 140]] : []);
    }
  }
  for (const query of ["", "?example=unrecognized", "?example=constructor"]) {
    assert.equal(guideExample(query), null);
  }
});

for (const extension of ["srt", "vtt"]) {
  test("bundled " + extension.toUpperCase() + " compares with Python's output", () => {
    const fixture = "examples/field-notes." + extension;
    const python = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
    const cli = spawnSync(python, ["-m", "caption_pace", fixture, "--format", "json"],
      { cwd: fixtureRoot, encoding: "utf8" });
    assert.ifError(cli.error);
    assert.equal(cli.status, 1, cli.stderr);
    const expected = JSON.parse(cli.stdout);
    assert.deepEqual({ ...DEFAULTS }, expected.limits);
    assert.deepEqual(audit(fixture, readFileSync(resolve(fixtureRoot, fixture), "utf8")), expected.files[0]);
  });
}

test("short/long VTT timestamps, BOM, CRLF, markup, Unicode, and cue settings", () => {
  const result = audit("review.VTT",
    "\ufeffWEBVTT Review\r\n\r\nNOTE text\r\nignored\r\n\r\nmarker\r\n" +
    "00:00:00.010 --> 00:03.010 align:start\r\n<v Guide>你 好&amp; café<br />e\u0301&#x1F600;");
  assert.equal(result.format, "vtt");
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.cues, [{
    number: 1, line: 7, identifier: "marker", start_ms: 10, end_ms: 3010,
    text: "你 好& café\ne\u0301😀", characters: 9, duration_ms: 3000, cps: 3,
  }]);
  assert.equal(visibleText("&lt;example&gt;&lrm;\u001c"), "<example>\u200e\u001c");
  assert.equal(visibleText("&#128; &#xD800; &#x10FFFF;"), "€ \uFFFD ");
});

test("recovers nonconforming VTT hours and matches the strict CLI findings", () => {
  const fixture = "tests/fixtures/webvtt-hour-width.vtt";
  const python = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
  const cli = spawnSync(python, ["-m", "caption_pace", fixture, "--format", "json"],
    { cwd: fixtureRoot, encoding: "utf8" });
  assert.ifError(cli.error);
  assert.equal(cli.status, 1, cli.stderr);
  const report = audit(fixture, readFileSync(resolve(fixtureRoot, fixture), "utf8"));
  assert.deepEqual(report, JSON.parse(cli.stdout).files[0]);
  assert.equal(report.cue_count, 3);
  assert.deepEqual(report.findings.filter(({code}) => code === "invalid-timing").map(({line, cue}) => [line, cue]),
    [[3, 1], [6, 2], [12, null]]);
  assert.equal(report.findings.find(({code}) => code === "overlap").evidence.overlap_ms, 500);
  assert.ok(htmlReport({ limits: DEFAULTS, files: [report] }, "zh-CN").includes("请在前面补一个 0。"));
  const srt = audit("example.srt", "1\n1:00:01,000 --> 1:00:03,000\nStill invalid in SRT.");
  assert.equal(srt.cue_count, 0);
  assert.deepEqual(srt.finding_counts, { "invalid-timing": 1 });
});

test("reports structural problems and preserves source lines", () => {
  const bad = audit("bad.srt",
    "1\n00:60:00,000 --> 00:00:10,000\nBad\n\n2\n00:00:03,010 --> 00:00:02,010\nEnd");
  assert.deepEqual(bad.findings.map(issue => [issue.code, issue.line, issue.cue]), [
    ["invalid-timing", 2, null], ["nonpositive-duration", 6, 2],
  ]);
  assert.equal(bad.cues[0].cps, null);
  assert.deepEqual(audit("empty.vtt", "WEBVTT\n\nNOTE no content").finding_counts, { "no-cues": 1 });

  const missing = audit("bad.vtt",
    "WEBVTT\ncue-id\n00:00.000 --> 00:02.000\nFirst cue\n\nSTYLE\n::cue { color: red }");
  assert.equal(missing.cues[0].identifier, "cue-id");
  assert.deepEqual(missing.findings.map(issue => [issue.code, issue.line]), [
    ["invalid-header", 3], ["invalid-block", 6],
  ]);
});

test("analyzes nested and unsorted cues without mutating the parsed report", () => {
  const sample = parse("nested.srt",
    "1\n00:00:00,000 --> 00:00:10,000\nOne\n\n" +
    "2\n00:00:05,000 --> 00:00:06,000\nTwo\n\n" +
    "3\n00:00:02,000 --> 00:00:04,000\nThree\n\n" +
    "4\n00:00:10,000 --> 00:00:11,000\nTouch");
  const original = JSON.stringify(sample);
  const result = analyze(sample);
  assert.equal(JSON.stringify(sample), original);
  assert.deepEqual(result.finding_counts, { "out-of-order": 1, overlap: 2 });
  assert.deepEqual(result.findings.filter(item => item.code === "overlap")
    .map(item => [item.cue, item.evidence.other_cue, item.evidence.overlap_ms]),
  [[2, 1, 1000], [3, 1, 2000]]);
});

test("overrides thresholds without changing shared defaults", () => {
  assert.throws(() => parse("sample.ass", ""), /srt or .vtt/);
  assert.throws(() => parse("sample.srt", null), TypeError);
  assert.throws(() => parse("sample.srt\n", ""), /srt or .vtt/);
  assert.throws(() => audit("sample.srt", "", { max_cps: Infinity }), RangeError);
  assert.throws(() => audit("sample.srt", "", { min_gap_ms: 0.5 }), RangeError);
  assert.throws(() => audit("sample.srt", "", { max_line_chars: 0 }), RangeError);
  assert.throws(() => audit("sample.srt", "", null), TypeError);
  const caption = "00:00:00,000 --> 00:00:01,000\nHello world";
  assert.deepEqual(audit("sample.srt", caption).finding_counts, {});
  assert.deepEqual(audit("sample.srt", caption, { max_cps: 9, max_line_chars: 9 }).finding_counts,
    { "fast-reading": 1, "long-line": 1 });
  assert.equal(DEFAULTS.max_cps, 18);
});

test("preserves escaped markup as data and matches rounding of binary halves", () => {
  const marker = "<custom data-role=\"preview\">Text</custom>";
  assert.equal(audit("sample.srt", "00:00:00,000 --> 00:00:10,000\n" + marker).cues[0].text, marker);
  const cue = "00:00:00,000 --> 00:00:16,000\n12345678901234567";
  assert.equal(audit("sample.srt", cue).cues[0].cps, 1.062);
  const halfway = "00:00:00,000 --> 00:00:08,000\n123456789012345678901";
  assert.match(audit("sample.srt", halfway, { max_cps: 2 }).findings[0].message, /^2\.62 chars\/s/);
});

test("malformed styling is retained when no closing delimiter appears", () => {
  const code = "<v speaker ".repeat(20000) + "{\\region ".repeat(20000);
  assert.equal(visibleText(code), code);
});

test("browser HTML contains the same standalone report as the CLI for both formats", () => {
  const fixtures = ["examples/field-notes.srt", "examples/field-notes.vtt"];
  const python = process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3");
  const cli = spawnSync(python, ["-m", "caption_pace", ...fixtures, "--format", "html"],
    { cwd: fixtureRoot, encoding: "utf8" });
  assert.ifError(cli.error);
  assert.equal(cli.status, 1, cli.stderr);
  const files = fixtures.map((path) => audit(path, readFileSync(resolve(fixtureRoot, path), "utf8")));
  assert.equal(htmlReport({ limits: DEFAULTS, files }), cli.stdout.replace(/\r\n/g, "\n"));
});

test("downloaded reports display markup, template tokens, and parse warnings as text", () => {
  const title = 'unsafe <img src="https://example.invalid/filename"> & $defaults.vtt';
  const cueText = '</script><img src="https://example.invalid/pixel"> & $tracks';
  const files = [
    audit(title, "WEBVTT\n\n00:00.000 --> 00:05.000\n" + cueText),
    audit("empty.srt", ""),
  ];
  const html = htmlReport({ limits: DEFAULTS, files });
  assert.ok(html.includes('<h2>unsafe &lt;img src=&quot;https://example.invalid/filename&quot;&gt; &amp; $defaults.vtt</h2>'));
  assert.ok(html.includes('&lt;/script&gt;&lt;img src=&quot;https://example.invalid/pixel&quot;&gt; &amp; $tracks'));
  assert.ok(html.includes('<strong>Line 1</strong><ul><li><span class="tag">no-cues</span>'));
  assert.ok(html.includes('<p>No readable cues.</p>'));
  assert.doesNotMatch(html, /<img[\s>]|<script[^>]+src=|<link[\s>]/);
  assert.equal(html.match(/<script>/g)?.length, 1);
});

test("Chinese offline reports translate controls and evidence without changing data or cue text", () => {
  const path = '片段 & 合集.vtt';
  const subtitle = 'WEBVTT\n\n00:00.000 --> 00:02.000\n字幕 &lt;保留&gt; $tracks\n\n' +
    '00:01.860 --> 00:03.860\nEnglish subtitle.';
  const files = [audit(path, subtitle), audit("empty.srt", "")];
  const report = { limits: DEFAULTS, files };
  const before = JSON.stringify(report);
  const html = htmlReport(report, "zh-CN");
  assert.match(html, /<html lang="zh-CN">/);
  assert.ok(html.includes("<title>Caption Pace · 字幕检查报告</title>"));
  assert.ok(html.includes("<h2>片段 &amp; 合集.vtt</h2>"));
  assert.ok(html.includes("字幕 &lt;保留&gt; $tracks"));
  assert.ok(html.includes("English subtitle."));
  assert.ok(html.includes("第 1 条和第 2 条字幕重叠 140 毫秒。"));
  assert.ok(html.includes('<option value="overlap">时间重叠</option>'));
  assert.ok(html.includes('data-codes="overlap"'));
  assert.ok(html.includes('results.textContent = "显示 " + visible + " 条字幕，共 " + rows.length + " 条"'));
  assert.ok(html.includes("<p>没有可读取的字幕。</p>"));
  assert.equal(JSON.stringify(report), before);
  assert.equal(htmlReport(report, "en"), htmlReport(report));
});

// Run the browser cleaner tests in the existing CI entry point.
import "./cleaner.mjs";
import "./test_notes.mjs";

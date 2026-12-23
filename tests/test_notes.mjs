import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

// Exercise the exact offline engine, without running the interface or loading assets.
const page = readFileSync(new URL("../site/notes/index.html", import.meta.url), "utf8");
const script = page.match(/<script\b([^>]*)>([\s\S]*?)<\/script>/i);
assert.ok(script, "Missing notes engine");
assert.doesNotMatch(script[1], /\bsrc\s*=/i);
const context = { TextEncoder, URL };
runInNewContext(script[2], context, { filename: "notes-engine.js", timeout: 2000 });
const { parse, stamp, videoId, format } = context.CPNotes;

const drops = source => Array.from(parse(source).cues, cue => cue.drop);
const id = "Ab-cD_01234";

test("padded WebVTT notes keep speech, digits and the boundary at a blank screen", () => {
  const source = "WEBVTT\nKind: captions\n\n00:00.000 --> 00:01.000\n \n42\n\n" +
    "00:01.000 --> 00:01.010\n \n \n\n00:01.010 --> 00:03.000\n \n42\nReady.";
  for (const eol of ["\n","\r","\r\n"]) {
    const { cues, skipped } = parse(source.replaceAll("\n",eol));
    assert.equal(skipped,1);
    assert.deepEqual(Array.from(cues,c => [c.text,c.drop]), [["42",0], ["42\nReady.",0]]);
  }
  const head = "WEBVTT\n\n00:00.000 --> 00:01.000\nOne\n \n";
  for (const s of ["","name\n","NOTE private reminder\n\n"]) {
    const { cues, skipped } = parse(head + s + "00:01.000 --> 00:02.000\nTwo");
    assert.equal(skipped,0);
    assert.deepEqual(Array.from(cues,c => c.text), ["One","Two"]);
  }
});

test("the train example trims one rolling line but keeps both calls of Wait!", () => {
  const { cues, skipped } = parse(`WEBVTT

00:00.000 --> 00:02.000
我们没赶上火车。

00:02.000 --> 00:05.000
我们没赶上火车。
走回去吧。

00:06.000 --> 00:07.000
等等！

00:08.500 --> 00:09.500
等等！`);
  assert.equal(skipped, 0);
  assert.deepEqual(Array.from(cues, cue => cue.drop), [0, 1, 0, 0]);
  assert.equal(cues[1].text, "我们没赶上火车。\n走回去吧。");
  const rows = cues.map(({ text, drop, start }) => ({ start, text: text.split("\n").slice(drop).join("\n") }));
  assert.equal(format(rows), "- 00:00 我们没赶上火车。\n- 00:02 走回去吧。\n- 00:06 等等！\n- 00:08 等等！");
});

test("WebVTT skips metadata, preserves voice labels and decodes escaped text only once", () => {
  const { cues, skipped } = parse("WEBVTT\n\nNOTE draft\nignore\n\nSTYLE\n::cue {}\n\nREGION\nid:r\n\n" +
    "intro\n00:01.2 --> 00:02.35 align:start\n<v.a Lee><i>Tea</i> &amp; <00:01.900>coffee<br>&lt;i&gt; &#x1F600;");
  assert.equal(skipped, 0);
  assert.deepEqual({ ...cues[0] }, { start: 1200, end: 2350, text: "[Lee] Tea & coffee\n<i> 😀", drop: 0 });
});

test("numbered SRT accepts BOM, CRLF, comma fractions and a final block without a newline", () => {
  const result = parse("\ufeff1\r\n01:00:02,345 --> 01:00:03,400\r\n{\\an8}One\r\nTwo");
  assert.equal(result.skipped, 0);
  assert.deepEqual({ ...result.cues[0] }, { start: 3602345, end: 3603400, text: "One\nTwo", drop: 0 });
});

test("rolling overlap uses normalized suffixes and an inclusive 250 ms gap", () => {
  const left = "00:00.000 --> 00:01.000\nA\nCafé\nNext  stop\n\n";
  const right = " --> 00:02.000\nCafe\u0301\nNext stop\nD";
  assert.deepEqual(drops(left + "00:01.250" + right), [0, 2]);
  assert.deepEqual(drops(left + "00:01.251" + right), [0, 0]);
});

test("adjacent complete repeats and speaker labels do not become rolling text", () => {
  assert.deepEqual(drops("00:00.0 --> 00:01.0\nWait!\n\n00:01.0 --> 00:02.0\nWait!"), [0, 0]);
  assert.deepEqual(drops("00:00.0 --> 00:01.0\n<v Lee>A\n\n00:01.0 --> 00:02.0\n<v Lee>A\nB"), [0, 0]);
});

test("a brief repeated bridge can disappear when the next cue expands it", () => {
  const start = "00:00.0 --> 00:01.0\nA\n\n00:01.0 --> 00:01.2\nA";
  assert.deepEqual(drops(start), [0, 0]);
  assert.deepEqual(drops(start + "\n\n00:01.2 --> 00:02.0\nA\nB"), [0, 1, 1]);
});

test("invalid timings, empty text and missing separators cannot bleed into notes", () => {
  const { cues, skipped } = parse([
    "00:00.0 --> 00:01.0\nA",
    "00:03.0 --> 00:03.0\nempty interval",
    "00:02.0 --> 00:01.0\nbackwards",
    "00:60.0 --> 01:05.0\ninvalid seconds",
    "00:02.0 --> 00:03.0\n<i></i>",
    "00:01.0 --> 00:02.0\nfirst\n00:02.0 --> 00:03.0\nsecond",
    "00:01.0 --> 00:02.0\nA\nB",
  ].join("\n\n"));
  assert.equal(skipped, 5);
  assert.deepEqual(Array.from(cues, c => [c.text, c.drop]), [["A", 0], ["A\nB", 0]]);
});

test("the 5 MiB import limit counts UTF-8 bytes, not just code units", () => {
  const limit = 5 * 1024 * 1024;
  const exact = "NOTE " + "x".repeat(limit - 8) + "雪";
  assert.equal(parse(exact).skipped, 0);
  assert.throws(() => parse(exact + "!"), /limit/);
  assert.throws(() => parse("x".repeat(limit + 1)), /limit/);
});

test("20,000 cues are accepted and one more is rejected", () => {
  const block = "00:00.0 --> 00:01.0\nA\n\n";
  const full = block.repeat(20000);
  assert.equal(parse(full).cues.length, 20000);
  assert.throws(() => parse(full + block), /limit/);
});

test("both physical lines and inline breaks count toward the per-cue limit", () => {
  const head = "1\n00:00.0 --> 00:01.0\n";
  for (const separator of ["\n", "<br>"]) {
    const line = "x" + separator;
    assert.equal(parse(head + line.repeat(8191) + "x").cues.length, 1);
    assert.throws(() => parse(head + line.repeat(8192) + "x"), /limit/);
  }
});

test("timestamps floor fractional seconds and never wrap hours at midnight", () => {
  for (const [ms, label] of [
    [-1, "00:00"], [NaN, "00:00"], [Infinity, "00:00"], [59999, "00:59"],
    [60000, "01:00"], [3599999, "59:59"], [3600000, "01:00:00"], [360001999, "100:00:01"],
  ]) assert.equal(stamp(ms), label);
});

test("YouTube links are rebuilt from the ID and current cue, dropping tracking and old times", () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${id}&t=99`, `youtu.be/${id}?si=tracking`,
    `https://m.youtube.com/shorts/${id}`, `youtube.com/embed/${id}`, `youtube.com/live/${id}`,
  ]) assert.equal(videoId(url), id);
  const lines = [{ start: 61999, text: " A\nB " }, { start: 62000, text: " \t " }];
  assert.equal(format(lines, "md", id), `- [01:01](https://youtu.be/${id}?t=61) A B`);
  assert.equal(format(lines, "txt", id), `01:01  A B  https://youtu.be/${id}?t=61`);
});

test("ambiguous IDs, impersonating hosts and non-video links never become playback links", () => {
  for (const input of [
    null, id, `https://youtube.com.evil.example/watch?v=${id}`, `https://youtube.com@evil.example/${id}`,
    `https://youtu.be/${id}/more`, `youtube.com/watch?v=${id}&v=${id}`, `youtube.com/watch?v=${id}+`,
    `ftp://youtube.com/watch?v=${id}`, `youtu.be/${id}#${"x".repeat(4096)}`,
  ]) assert.equal(videoId(input), "");
  assert.equal(format([{ start: 0, text: "Hello" }], "md", "bad](url)"), "- 00:00 Hello");
});

test("Markdown neutralizes HTML, links, mentions, issue references and extra lines", () => {
  const text = "<i>& [go](https://example.org)\n@team #123 www.example.org *bold* | ~x~";
  const rows = [{ start: 0, text }];
  assert.equal(format(rows), "- 00:00 &lt;i&gt;&amp; \\[go\\](https&#58;//example.org) " +
    "&#64;team &#35;123 www&#46;example.org \\*bold\\* \\| \\~x\\~");
  assert.equal(format(rows, "txt"), "00:00  " + text.replace("\n", " "));
});

import { inspectHighlights, restoreHighlights, HIGHLIGHT_BYTES } from "./whisper-highlights.js";
import { whisperExample } from "./whisper-example.js";

const byId = id => document.getElementById(id);
const browser = document.documentElement;
const isZh = () => browser.lang === "zh-CN";
const localize = (en, zh) => isZh() ? zh : en;
const label = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
const isLocal = location.protocol === "file:";
const site = "https://jsksjosk199-lang.github.io/caption-pace/";
const sample = "door.srt";
const kept = new Set();
let data, result, current = 0, raw = false, demo = false, name = "", problem = null;
let sequence = 0, loading = false;

function time(ms) {
  const minutes = Math.floor(ms / 60000) % 60;
  const hours = Math.floor(ms / 3600000);
  return (hours ? String(hours).padStart(2, "0") + ":" : "") +
    String(minutes).padStart(2, "0") + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0") +
    "." + String(ms % 1000).padStart(3, "0");
}

function describeError(error) {
  const line = localize("Line " + error.line + ". ", "第 " + error.line + " 行。");
  switch (error.code) {
    case "size": return localize("Choose a file up to 5 MiB.", "文件大小不能超过 5 MiB。");
    case "limit": return localize("Split the file into tracks of up to 20,000 cues.", "每份字幕最多 20,000 条，请先拆分。");
    case "encoding": return localize("Save the original as UTF-8 and open it again.", "请把原件另存为 UTF-8 编码后再打开。");
    case "empty": return localize("Paste subtitles with timestamps first.", "请先粘贴带时间码的字幕。");
    case "time": return line + localize("Check the order and start/end times.", "请检查字幕顺序和起止时间。");
    case "payload": return line + localize("This cue has no display text.", "这条字幕没有可显示的文字。");
    case "format": return line + localize("Check the timestamp, file header and blank lines.", "请检查时间码、文件头和分隔空行。");
    case "one": return localize("Choose a single .srt or .vtt file.", "一次只能打开一个 .srt 或 .vtt 文件。");
    default: return localize("Could not read the file. Open it again or paste its text.", "无法读取文件，请重试或粘贴字幕。");
  }
}

function preview() {
  if (!data.groups.length) return;
  const group = data.groups[current];
  const selected = !kept.has(group.first);
  const original = byId("original");
  original.replaceChildren();
  original.scrollTop = 0;
  const range = (group.first + 1) + "–" + (group.last + 1);
  byId("range").textContent = localize("Cues " + range, "第 " + range + " 条");
  byId("position").textContent = (current + 1) + " / " + data.groups.length;
  byId("jump").hidden = data.groups.length < 9;
  byId("number").max = String(data.groups.length);
  byId("number").value = String(current + 1);
  byId("prev").disabled = current === 0;
  byId("next").disabled = current === data.groups.length - 1;
  // Long groups are unusual, but the review must still show the two boundaries.
  for (let i = group.first; i <= group.last; i++) {
    if (i === group.first + 48 && group.last - i > 1) {
      const more = document.createElement("p");
      more.className = "note";
      more.textContent = localize("… " + (group.last - i) + " more in this group …", "… 省略中间 " + (group.last - i) + " 条 …");
      original.append(more);
      i = group.last;
    }
    const { cue, text, mark } = data.frames[i];
    const row = document.createElement("div");
    row.className = "frame";
    const stamp = document.createElement("time");
    stamp.textContent = time(cue.start_ms);
    stamp.title = time(cue.start_ms) + " → " + time(cue.end_ms);
    if (cue.start_ms === cue.end_ms) {
      stamp.className = "zero";
      stamp.title += " (0 ms)";
    }
    const line = document.createElement("span");
    line.dir = "auto";
    line.translate = false;
    if (mark) {
      const word = document.createElement("u");
      word.textContent = text.slice(mark.left, mark.right);
      line.append(text.slice(0, mark.left), word, text.slice(mark.right));
    } else {
      line.textContent = text;
    }
    row.append(stamp, line);
    original.append(row);
  }
  original.tabIndex = original.scrollHeight > original.clientHeight ? 0 : -1;
  byId("timing").textContent = time(group.start_ms) + " → " + time(group.end_ms);
  const merged = byId("merged");
  merged.classList.toggle("reverted", !selected);
  merged.dir = "auto";
  merged.translate = false;
  const count = group.last - group.first + 1;
  merged.textContent = selected ? group.text : localize("Keeping " + label(count, "cue"), "保留原来的 " + count + " 条");
  byId("select").checked = selected;
  const zeros = data.frames.slice(group.first, group.last + 1).filter(f => f.cue.start_ms === f.cue.end_ms).length;
  byId("choice").textContent = (selected
    ? localize(count + " cues → 1. First start and last end kept.", count + " 条合为 1 条。保留首条开始和末条结束时间。")
    : localize("Original times and underlines kept in the timed copy.", "带时间码的副本会保留本组原有时间和下划线。")) +
    (zeros ? localize(" Source contains " + label(zeros, "zero-length cue") + ".", "原文含 " + zeros + " 条零时长字幕。") : "");
}

function showText() {
  byId("text").textContent = raw ? result.timed : result.transcript;
  byId("text").scrollTop = 0;
  byId("raw").setAttribute("aria-pressed", String(raw));
  byId("raw").textContent = raw
    ? localize("Show transcript", "查看文稿")
    : localize("Show " + data.format.toUpperCase(), "查看 " + data.format.toUpperCase());
  byId("heading").textContent = raw ? data.format.toUpperCase() : localize("Transcript", "完整文稿");
}

function refresh() {
  byId("copied").textContent = "";
  byId("status").textContent = problem ? describeError(problem) :
    loading ? localize("Reading file…", "正在读取文件…") : "";
  byId("name").textContent = demo ? localize("Example · ", "示例 · ") + sample : name;
  const waiting = !data || !byId("editor").hidden;
  byId("review").hidden = waiting;
  if (waiting) {
    byId("save").disabled = byId("txt").disabled = byId("copy").disabled = true;
    return;
  }
  result = restoreHighlights(data, kept);
  const found = data.groups.length;
  const before = data.frames.length;
  byId("compare").hidden = !found;
  byId("sample-note").hidden = !demo;
  byId("change").textContent = localize(label(before, "cue"), before + " 条") + " → ";
  const total = document.createElement("strong");
  total.textContent = localize(label(result.count, "cue"), result.count + " 条");
  byId("change").append(total);
  byId("stats").textContent = found
    ? localize(result.merged + " of " + label(found, "group") + " merged", "已合并 " + result.merged + " / " + found + " 组")
    : localize("No complete highlight passes. All cues kept.", "未找到完整的逐词高亮，保留全部字幕。");
  byId("keep").disabled = !result.merged;
  byId("all").disabled = result.merged === found;
  preview();
  showText();
  const status = [];
  if (result.zero) {
    status.push(localize(label(result.zero, "zero-length cue") + " left. Check source line " + result.zeroLine + ". Merge the relevant groups or fix the timestamps before saving subtitles. TXT is still available.",
      "还剩 " + result.zero + " 条零时长字幕，请从原文第 " + result.zeroLine + " 行开始检查。合并对应组或修正时间后可导出字幕。当前可下载 TXT。"));
  } else if (result.left) {
    status.push(localize("Underlines kept in " + label(result.left, "cue") + ". Review the timed copy before using it.",
      "带时间码的副本里还有 " + result.left + " 条保留下划线，请核对。"));
  }
  byId("warn").textContent = status.join(" ");
  byId("warn").hidden = !status.length;
  byId("save").disabled = Boolean(result.zero);
  byId("save").textContent = localize("Save ", "下载 ") + data.format.toUpperCase();
  byId("txt").disabled = byId("copy").disabled = false;
}

function edit(open) {
  byId("editor").hidden = !open;
  byId("paste").setAttribute("aria-expanded", String(open));
  if (open) byId("input").focus();
}

function reset() {
  sequence++;
  loading = false;
  data = result = problem = null;
  kept.clear();
  current = 0;
  raw = demo = false;
  name = "";
  byId("file").value = "";
  byId("input").value = "";
  byId("number").value = "";
  edit(false);
  for (const key of ["original", "merged", "text", "change", "stats", "choice", "timing", "range", "position", "warn"])
    byId(key).replaceChildren();
}

function read(text, source, example = false) {
  reset();
  name = source;
  demo = example;
  try {
    data = inspectHighlights(text);
  } catch (error) {
    problem = error;
    if (!source) {
      byId("input").value = text;
      edit(true);
    }
  }
  refresh();
}

async function openFiles(files) {
  const file = files[0];
  const length = files.length;
  reset();
  const ticket = sequence;
  if (!file || length !== 1 || !/\.(vtt|srt)$/i.test(file.name)) problem = { code: "one" };
  else if (file.size > HIGHLIGHT_BYTES) problem = { code: "size" };
  else {
    name = file.name;
    loading = true;
    refresh();
    try {
      const bytes = await file.arrayBuffer();
      if (ticket !== sequence) return;
      const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      read(text, file.name);
      return;
    } catch (error) {
      if (ticket !== sequence) return;
      problem = { code: error instanceof TypeError ? "encoding" : "read" };
    }
  }
  loading = false;
  refresh();
}

function save(timed) {
  if (!result || !byId("editor").hidden || (timed && result.zero)) return;
  const base = name.replace(/\.(srt|vtt)$/i, "").replace(/[^a-z0-9_\-\u3400-\u9fff]+/gi, "-").slice(0, 90) || "captions";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([timed ? result.timed : result.transcript], { type: "text/plain;charset=utf-8" }));
  link.download = base + ".plain." + (timed ? data.format : "txt");
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function lang() {
  const home = site + (isZh() ? "zh/" : "");
  byId("home").href = byId("check").href = home;
  byId("rolling").href = home + "youtube-subtitle-cleaner/";
  byId("guide").href = "https://github.com/jsksjosk199-lang/caption-pace/blob/main/docs/workflows/" +
    localize("whisper.md", "whisper.zh-CN.md");
  byId("offline").hidden = isLocal || !document.querySelector("style");
  document.title = localize("Whisper word highlights to plain SRT or VTT", "Whisper 逐词高亮转普通字幕") + " · Caption Pace";
}

byId("open").onclick = () => byId("file").click();
byId("file").onchange = event => openFiles(event.target.files);
byId("example").onclick = () => read(whisperExample, sample, true);
byId("clear").onclick = () => { reset(); refresh(); byId("open").focus(); };
byId("paste").onclick = () => {
  sequence++;
  problem = null;
  loading = false;
  edit(true);
  refresh();
};
byId("cancel").onclick = () => {
  problem = null;
  byId("input").value = "";
  edit(false);
  refresh();
  byId("paste").focus();
};
byId("analyze").onclick = () => read(byId("input").value, "");
byId("prev").onclick = () => { if (current > 0) { current--; preview(); } };
byId("next").onclick = () => { if (current + 1 < data.groups.length) { current++; preview(); } };
byId("go").onclick = () => {
  const number = byId("number");
  if (!number.reportValidity()) return;
  current = number.valueAsNumber - 1;
  preview();
};
byId("number").onkeydown = event => {
  if (event.key === "Enter") byId("go").click();
};
byId("select").onchange = event => {
  const { first } = data.groups[current];
  if (event.target.checked) kept.delete(first);
  else kept.add(first);
  refresh();
};
byId("keep").onclick = () => {
  for (const group of data.groups) kept.add(group.first);
  refresh();
};
byId("all").onclick = () => { kept.clear(); refresh(); };
byId("raw").onclick = () => { raw = !raw; showText(); };
byId("save").onclick = () => save(true);
byId("txt").onclick = () => save(false);
byId("copy").onclick = async () => {
  const selected = result;
  const ticket = sequence;
  if (!selected || !byId("editor").hidden) return;
  try {
    await navigator.clipboard.writeText(selected.transcript);
    if (sequence === ticket && selected === result)
      byId("copied").textContent = localize("Transcript copied.", "文稿已复制。");
  } catch {
    if (sequence !== ticket || selected !== result) return;
    raw = false;
    showText();
    const range = document.createRange();
    range.selectNodeContents(byId("text"));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    byId("copied").textContent = localize("Use Copy on the selection or save TXT.", "请手动复制选中文字，或下载 TXT。");
  }
};
byId("language").onclick = () => {
  browser.lang = isZh() ? "en" : "zh-CN";
  lang();
  refresh();
};
for (const event of ["dragover", "drop"]) window.addEventListener(event, e => {
  if (!Array.from(e.dataTransfer?.types ?? []).includes("Files")) return;
  e.preventDefault();
  byId("source").classList.toggle("drag", event === "dragover");
  if (event === "drop") openFiles(e.dataTransfer.files);
});
window.addEventListener("dragleave", event => {
  if (event.relatedTarget === null) byId("source").classList.remove("drag");
});
lang();
read(whisperExample, sample, true);

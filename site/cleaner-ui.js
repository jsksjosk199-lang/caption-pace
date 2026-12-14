import { inspectTrack, cleanTrack, renderTrack, clock, LIMIT } from "./cleaner.js";

const zh = document.documentElement.lang === "zh-CN";
const tr = (en, cn) => zh ? cn : en;
const el = id => document.getElementById(id);
const input = el("input");
const output = el("output");
const PAGE = 12;
let blocks = [], edits = [], cues = [], page = 0, revision = 0, timer;
let filename = "captions";
const keep = new Set();

const messages = {
  empty: tr("Open a file or paste your subtitles on the left.", "打开文件或粘贴字幕即可开始。"),
  size: tr("Choose a file up to 5 MiB.", "文件大小上限为 5 MiB。"),
  encoding: tr("Save the file as UTF-8, then open it again.", "请把字幕另存为 UTF-8 后重新打开。"),
  format: tr("Check the timestamps and blank lines near line ", "请检查时间码和段落间的空行，位置约在第 "),
  time: tr("Check the order and duration near line ", "请检查字幕顺序和持续时间，位置约在第 "),
  payload: tr("Check for missing or invalid text near line ", "请检查空白字幕或异常文字，位置约在第 "),
  read: tr("Could not read that file. Open one UTF-8 SRT or VTT file.", "读取失败。请打开一个 UTF-8 编码的 SRT 或 VTT 文件。"),
};

function stats() {
  const result = cleanTrack(blocks, keep);
  cues = result.cues;
  const n = result.removed;
  el("count").textContent = zh ? "去掉 " + n + " 行重复字幕" :
    n + (n === 1 ? " repeated line removed" : " repeated lines removed");
  const sourceLines = blocks.reduce((sum, block) => sum + block.lines.length, 0);
  const transcriptLines = sourceLines - n;
  el("total").textContent = zh
    ? `原文 ${sourceLines} 行 → 文稿 ${transcriptLines} 行`
    : `Source: ${sourceLines} → transcript: ${transcriptLines} lines`;
  output.value = renderTrack(cues, "txt").trimEnd();
  el("exports").disabled = false;
  el("all").textContent = keep.size === edits.length ?
    tr("Apply all cuts", "全部去重") : tr("Keep all lines", "全部保留");
}

function review() {
  const list = el("changes");
  list.replaceChildren();
  el("review").hidden = !edits.length;
  if (!edits.length) return;
  const start = page * PAGE;
  const end = Math.min(edits.length, start + PAGE);
  el("range").textContent = (start + 1) + "–" + end + " / " + edits.length;
  el("pagination").hidden = edits.length <= PAGE;
  el("prev").disabled = !page;
  el("next").disabled = end === edits.length;
  for (const b of edits.slice(start, end)) {
    const row = document.createElement("li");
    const stamp = document.createElement("span");
    stamp.textContent = clock(b.start_ms);
    const text = document.createElement("div");
    text.dir = "auto";
    text.textContent = b.lines.slice(0, b.cut).join("\n");
    const button = document.createElement("button");
    button.type = "button";
    function label() {
      const kept = keep.has(b.number);
      text.className = kept ? "kept" : "cut";
      button.textContent = kept ? tr("Remove", "去掉") : tr("Restore", "恢复");
      button.setAttribute("aria-label", button.textContent + " · " + stamp.textContent);
    }
    label();
    button.addEventListener("click", () => {
      if (keep.has(b.number)) keep.delete(b.number);
      else keep.add(b.number);
      label();
      stats();
      el("notice").textContent = "";
    });
    row.append(stamp, text, button);
    list.append(row);
  }
}
function reset() {
  clearTimeout(timer);
  revision++;
  page = 0;
  keep.clear();
  cues = blocks = edits = [];
  el("review").hidden = true;
  el("changes").replaceChildren();
  el("exports").disabled = true;
  el("count").textContent = "";
  el("total").textContent = "";
  el("notice").textContent = "";
  output.value = "";
}
function process() {
  reset();
  try {
    blocks = inspectTrack(input.value);
    edits = blocks.filter(b => b.cut);
    stats();
    review();
  } catch (error) {
    const line = ["format", "time", "payload"].includes(error.code) ?
      error.line + tr(".", " 行。") : "";
    el("notice").textContent = (messages[error.code] ?? messages.read) + line;
  }
}
function setSource(text, name) {
  filename = name;
  input.value = text;
  input.scrollTop = 0;
  process();
}
function sample() {
  const [a,b,c] = zh ? ["把相机放在窗边。","等云散开。","现在，按下快门。"] :
    ["Set the camera by the window.", "Wait for the clouds to part.", "Now take the shot."];
  setSource(["WEBVTT", "00:00.000 --> 00:02.000\n" + a,
    "00:02.000 --> 00:04.000\n" + a + "\n" + b,
    "00:04.000 --> 00:04.010\n" + b,
    "00:04.010 --> 00:06.500\n" + b + "\n" + c].join("\n\n"), "sample");
}
async function openFile(files) {
  reset();
  const id = revision;
  const file = files[0];
  if (files.length !== 1 || !/\.(vtt|srt)$/i.test(file.name)) {
    el("notice").textContent = messages.read;
    return;
  }
  if (file.size > LIMIT) {
    el("notice").textContent = messages.size;
    return;
  }
  try {
    const bytes = await file.arrayBuffer();
    if (id !== revision) return;
    setSource(new TextDecoder("utf-8",{fatal:true}).decode(bytes), file.name.slice(0,-4) || "captions");
  } catch (error) {
    if (id === revision) el("notice").textContent = error instanceof TypeError ? messages.encoding : messages.read;
  }
}
el("file").onchange = event => {
  if (event.target.files.length) openFile(event.target.files);
  event.target.value = "";
};
el("open").onclick = () => el("file").click();
el("example").onclick = sample;
el("clear").onclick = () => { setSource("", "captions"); input.focus(); };
el("all").onclick = () => {
  if (keep.size === edits.length) keep.clear();
  else for (const b of edits) keep.add(b.number);
  stats();
  review();
  el("notice").textContent = "";
};
el("prev").onclick = () => { page--; review(); };
el("next").onclick = () => { page++; review(); };
input.addEventListener("input", () => {
  reset();
  filename = "captions";
  timer = setTimeout(process, 180);
});
const panel = el("workspace");
for (const type of ["dragover","drop"]) {
  window.addEventListener(type, event => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    panel.classList.toggle("dragging", type === "dragover");
    if (type === "drop") openFile(event.dataTransfer.files);
  });
}
window.addEventListener("dragleave", event => {
  if (!event.relatedTarget) panel.classList.remove("dragging");
});
for (const format of ["txt","srt","vtt"]) {
  el(format).onclick = () => {
    if (!cues.length) return;
    const data = new Blob([renderTrack(cues, format)], {type: "text/plain;charset=utf-8"});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(data);
    link.download = filename + ".clean." + format;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    el("notice").textContent = tr("Download requested · ", "已请求下载 · ") + link.download;
  };
}
async function copyText(value, link) {
  try {
    await navigator.clipboard.writeText(value);
    el("notice").textContent = link ? tr("Demo link copied. It contains no subtitles.", "已复制演示链接，不含你的字幕。") :
      tr("Transcript copied.", "已复制文稿。");
  } catch {
    if (!link) { output.focus(); output.select(); }
    el("notice").textContent = link ? value : tr("Copy the selected text manually.", "请手动复制选中的文稿。");
  }
}
el("copy").onclick = () => copyText(output.value, false);
el("share").onclick = () => copyText(document.querySelector('link[rel="canonical"]').href, true);
sample();

// A first paste replaces the example, even if the cursor is in the middle.
input.addEventListener("paste", () => {
  if (filename === "sample" && input.value === initialSample) input.select();
});
const initialSample = input.value;

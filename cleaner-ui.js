import { inspectHighlights } from "./whisper-highlights.js";
import { inspectTrack, cleanTrack, renderTrack, checkExport, clock, LIMIT } from "./cleaner.js";
import { RULE_LABELS } from "./caption-engine.js";
import { findingLabels, findingMessage } from "./zh.js";
import { htmlReport } from "./report.js";
import { batchLimit, prepareFile, batchZip } from "./batch.js";
import { suggestSeparator } from "./separator.js";

const zh = document.documentElement.lang === "zh-CN";
const tr = (en, cn) => zh ? cn : en;
const el = id => document.getElementById(id);
const input = el("input");
const output = el("output");
const example = new URLSearchParams(location.search).get("example");
const padded = example === "padding";
const PAGE = 12;
let blocks = [], edits = [], cues = [], page = 0, revision = 0, timer;
let filename = "captions";
const keep = new Set();
let checked = null, issuePage = 0;
let previousReview = null;

const messages = {
  empty: tr("Open a file or paste your subtitles on the left.", "打开文件或粘贴字幕即可开始。"),
  size: tr("Choose a file up to 5 MiB.", "文件大小上限为 5 MiB。"),
  encoding: tr("Save the file as UTF-8, then open it again.", "请把字幕另存为 UTF-8 后重新打开。"),
  format: tr("Check the timestamps and blank lines near line ", "请检查时间码和段落间的空行，位置约在第 "),
  time: tr("Check the order and duration near line ", "请检查字幕顺序和持续时间，位置约在第 "),
  payload: tr("Check for missing or invalid text near line ", "请检查空白字幕或异常文字，位置约在第 "),
  read: tr("Could not read that file. Open one UTF-8 SRT or VTT file.", "读取失败。请打开一个 UTF-8 编码的 SRT 或 VTT 文件。"),
};

function selectSource(line) {
  // A textarea normalizes pasted CRLF to LF. Select the original timing line
  // even when cleanup removed whole cues or changed the export numbering.
  const source = input.value;
  let start = 0;
  for (let i = 1; i < line; i++) start = source.indexOf("\n", start) + 1;
  const end = source.indexOf("\n", start);
  input.focus();
  input.setSelectionRange(start, end < 0 ? source.length : end);
  input.scrollIntoView({block: "center"});
}

function showIssues() {
  const file = checked.files[0];
  const list = el("issues");
  const n = file.findings.length;
  const first = issuePage * PAGE;
  const end = Math.min(n, first + PAGE);
  list.replaceChildren();
  el("issue-pages").hidden = n <= PAGE;
  el("issue-range").textContent = n ? (first + 1) + "–" + end + " / " + n : "";
  el("earlier").disabled = !issuePage;
  el("later").disabled = end === n;
  for (const finding of file.findings.slice(first, end)) {
    const row = document.createElement("li");
    const cue = cues[finding.cue - 1];
    if (cue) {
      const button = document.createElement("button");
      const original = blocks[cue.number - 1];
      button.type = "button";
      button.textContent = clock(cue.start_ms);
      button.title = tr("Select original timestamp on line ", "定位到原字幕第 ") +
        original.line + tr("", " 行");
      button.setAttribute("aria-label", button.textContent + " · " + button.title);
      button.onclick = () => selectSource(original.line);
      row.append(button);
    }
    const detail = document.createElement("div");
    const label = document.createElement("strong");
    label.textContent = (zh ? findingLabels : RULE_LABELS)[finding.code] ?? finding.code;
    detail.append(label, zh ? findingMessage(finding) : finding.message);
    if (cue) {
      const preview = document.createElement("span");
      preview.dir = "auto";
      const excerpt = Array.from(cue.text.slice(0, 160)).slice(0, 72).join("");
      preview.textContent = excerpt + (cue.text.length > excerpt.length ? "…" : "");
      detail.append(preview);
    }
    row.append(detail);
    list.append(row);
  }
}

function refreshCheck() {
  checked = null;
  issuePage = 0;
  el("issues").replaceChildren();
  el("issue-pages").hidden = true;
  el("report").disabled = true;
  el("check-count").textContent = "";
  el("issue-range").textContent = "";
  el("limits").textContent = "";
  el("check").hidden = !cues.length;
  if (!cues.length || !el("check").open) return;
  checked = checkExport(cues, el("profile").value, filename);
  const {cue_count: count, findings} = checked.files[0];
  const n = findings.length;
  el("check-count").className = n ? "flagged" : "";
  el("check-count").textContent = zh
    ? count + " 条字幕 · " + (n ? n + " 项待复查" : "未发现问题")
    : count + (count === 1 ? " cue" : " cues") + " · " +
      (n ? n + (n === 1 ? " finding" : " findings") : "No findings");
  const {max_cps, max_line_chars, min_duration_ms, min_gap_ms} = checked.limits;
  el("limits").textContent = zh
    ? max_cps + " 字符/秒 · 每行最多 " + max_line_chars + " 字符 · 至少显示 " +
      min_duration_ms + " 毫秒 · 非零间隙至少 " + min_gap_ms + " 毫秒"
    : max_cps + " chars/s · " + max_line_chars + " chars/line · " +
      min_duration_ms + " ms minimum duration · " + min_gap_ms + " ms minimum nonzero gap";
  el("report").disabled = false;
  showIssues();
}

el("check").ontoggle = refreshCheck;
el("profile").onchange = refreshCheck;
el("earlier").onclick = () => { issuePage--; showIssues(); };
el("later").onclick = () => { issuePage++; showIssues(); };

function spacerNote(n) {
  if (!n) return "";
  return zh ? " · 另略过 " + n + " 个 10 毫秒空白画面" :
    " · " + n + " blank 10 ms " + (n === 1 ? "screen" : "screens") + " omitted";
}

function stats() {
  const result = cleanTrack(blocks, keep);
  cues = result.cues;
  const n = result.removed;
  el("count").textContent = zh ? "去掉 " + n + " 行重复字幕" :
    n + (n === 1 ? " repeated line removed" : " repeated lines removed");
  el("count").textContent += spacerNote(result.spacers);
  const sourceLines = blocks.reduce((sum, block) => sum + block.lines.length, 0);
  const transcriptLines = sourceLines - n;
  el("total").textContent = zh
    ? `原文 ${sourceLines} 行 → 文稿 ${transcriptLines} 行`
    : `Source: ${sourceLines} → transcript: ${transcriptLines} lines`;
  output.value = renderTrack(cues, "txt").trimEnd();
  el("exports").disabled = false;
  el("all").textContent = keep.size === edits.length ?
    tr("Apply all cuts", "全部去重") : tr("Keep all lines", "全部保留");
  refreshCheck();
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
// Each proposal belongs to exactly one file. A new file or edit drops the
// controls, including the old download and undo action.
function repairControls(change, stem, toggle) {
  const box = document.createElement("section");
  const title = document.createElement("strong");
  const excerpt = document.createElement("pre");
  const action = document.createElement("button");
  const download = document.createElement("button");
  const note = document.createElement("div");
  const line = zh ? "第 " + change.line + " 行" : "Line " + change.line;
  const add = change.insert;
  let applied = false;
  box.className = "repair";
  title.setAttribute("role", "status");
  action.type = download.type = "button";
  action.className = "toggle-fix";
  download.className = "save-fix";
  download.textContent = tr("Save repaired " + change.ext.toUpperCase(), "另存修正后的 " + change.ext.toUpperCase());
  download.onclick = () => saveBlob(new Blob([change.fixed], {type: "text/plain;charset=utf-8"}),
    stem + ".repaired." + change.ext);
  function render() {
    title.textContent = line + " · " + (applied ? tr("Copy repaired", "已修正副本") :
      add ? tr("Missing blank line?", "此处可能缺少空行") : tr("Extra blank line?", "此处可能多了空行"));
    const blank = tr("[blank line]", "〔空行〕");
    const middle = applied ? (add ? blank + "\n" : "") : (add ? "+ " : "− ") + blank + "\n";
    excerpt.textContent = change.before + "\n" + middle + change.after;
    action.textContent = applied ? tr("Undo repair", "撤销修正") :
      add ? tr("Insert a blank line", "插入一个空行") : tr("Remove one blank line", "删除一个空行");
    action.setAttribute("aria-label", action.textContent + " · " + line + " · " + stem);
    download.hidden = !applied;
    note.textContent = applied ?
      tr("The repaired file keeps styles and timings. Check timing and reading speed separately.",
        "另存的修正版保留样式和时间码，仍需检查时间轴和读速。") :
      tr("Check the two lines first. Your original stays on disk.", "先核对上下两行。不会改动磁盘上的原件。");
  }
  action.onclick = () => {
    applied = !applied;
    toggle(applied);
    render();
  };
  render();
  box.append(title, excerpt, action, download, note);
  return box;
}

function reset(keepRepair = false) {
  clearTimeout(timer);
  if (!keepRepair) el("repair").replaceChildren();
  el("thanks").hidden = true;
  revision++;
  page = 0;
  keep.clear();
  cues = blocks = edits = [];
  refreshCheck();
  el("review").hidden = true;
  el("changes").replaceChildren();
  el("exports").disabled = true;
  el("count").textContent = "";
  el("total").textContent = "";
  el("notice").textContent = "";
  output.value = "";
}
function highlightHint() {
  // A zero-length highlighted word can make this cleaner reject a complete
  // Whisper pass. Offer a separate review without putting the input in a URL.
  const source = input.value;
  if (source.length > LIMIT || source.indexOf("<u>") === source.lastIndexOf("<u>")) return;
  try {
    if (!inspectHighlights(source).groups.length) return;
  } catch {
    return; // Keep the cleaner's own error message for unsupported inputs.
  }
  const a = document.createElement("a");
  a.href = "https://jsksjosk199-lang.github.io/caption-pace/" + (zh ? "zh/" : "") + "whisper-highlights/";
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = tr("Review Whisper word highlights ↗", "合并 Whisper 逐词高亮 ↗");
  el("notice").append(" ", a, tr(". Open your file again there. No subtitles are sent.",
    "。请在新页面重新打开文件。此链接不携带字幕。"));
}

function process(original = input.value, keepRepair = false) {
  reset(keepRepair);
  try {
    blocks = inspectTrack(input.value);
    edits = blocks.filter(b => b.cut);
    // A timing edit may be temporarily invalid while the user is typing.
    // Restore decisions only if every cue still has the same text in order.
    if (previousReview && blocks.length === previousReview.texts.length &&
        blocks.every((block, index) => block.text === previousReview.texts[index])) {
      for (const block of edits) {
        if (previousReview.kept.has(block.number)) keep.add(block.number);
      }
    }
    previousReview = null;
    stats();
    review();
  } catch (error) {
    const line = ["format", "time", "payload"].includes(error.code) ?
      error.line + tr(".", " 行。") : "";
    el("notice").textContent = (messages[error.code] ?? messages.read) + line;
    if (error.code === "format" && !keepRepair) {
      const change = suggestSeparator(original);
      if (change) el("repair").append(repairControls(change, filename, applied => {
        const text = applied ? change.fixed : original;
        input.value = text.replace(/^\uFEFF/, "");
        process(text, true);
      }));
    }
  }
  highlightHint();
}
function setSource(text, name) {
  previousReview = null;
  filename = name;
  input.value = text.replace(/^\uFEFF/, "");
  input.scrollTop = 0;
  process(text);
}
function sampleText() {
  const [a,b,c] = zh ? ["把相机放在窗边。","等云散开。","现在，按下快门。"] :
    ["Set the camera by the window.", "Wait for the clouds to part.", "Now take the shot."];
  return ["WEBVTT", "00:00.000 --> 00:02.000\n" + a,
    "00:02.000 --> 00:04.000\n" + a + "\n" + b,
    "00:04.000 --> 00:04.010\n" + b,
    "00:04.010 --> 00:06.500\n" + b + "\n" + c].join("\n\n");
}
function paddedSample() {
  const call = tr("Stand by.", "准备。");
  return ["WEBVTT\nKind: captions",
    "00:00.000 --> 00:01.000 align:start position:0%\n \n42",
    "00:01.000 --> 00:01.010\n42\n ",
    "00:01.010 --> 00:02.000\n42\n" + call,
    "00:02.000 --> 00:02.010\n \n ",
    "00:02.010 --> 00:04.000\n \n" + call + "\n" + tr("Go!", "开始！")].join("\n\n");
}
function sample() { setSource(padded ? paddedSample() : sampleText(), "sample"); }
async function openFile(files) {
  if (files.length > 1) return openBatch(files);
  previousReview = null;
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
    setSource(new TextDecoder("utf-8",{fatal:true, ignoreBOM:true}).decode(bytes), file.name.slice(0,-4) || "captions");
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
  if (keep.size) previousReview = {texts: blocks.map(block => block.text), kept: new Set(keep)};
  if (!input.value.trim()) previousReview = null;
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
    if (type === "drop") {
      const files = event.dataTransfer.files;
      if (files.length && event.composedPath().includes(el("batch"))) openBatch(files);
      else if (files.length) openFile(files);
    }
  });
}
window.addEventListener("dragleave", event => {
  if (!event.relatedTarget) panel.classList.remove("dragging");
});
function saveBlob(data, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function download(contents, format, type = "text/plain") {
  const name = filename + ".clean." + format;
  saveBlob(new Blob([contents], {type: type + ";charset=utf-8"}), name);
  el("notice").textContent = tr("Download requested · ", "已请求下载 · ") + name;
  el("thanks").hidden = false;
}
for (const format of ["txt","srt","vtt"]) {
  el(format).onclick = () => { if (cues.length) download(renderTrack(cues, format), format); };
}
el("report").onclick = () => {
  if (checked) download(htmlReport(checked, zh ? "zh-CN" : "en"), "review.html", "text/html");
};
async function copyText(value, link) {
  const id = revision;
  try {
    await navigator.clipboard.writeText(value);
    if (id !== revision) return;
    if (!link) el("thanks").hidden = false;
    el("notice").textContent = link ? tr("Demo link copied. It contains no subtitles.", "已复制演示链接，不含你的字幕。") :
      tr("Transcript copied.", "已复制文稿。");
  } catch {
    if (id !== revision) return;
    if (!link) { output.focus(); output.select(); }
    el("notice").textContent = link ? value : tr("Copy the selected text manually.", "请手动复制选中的文稿。");
  }
}
el("copy").onclick = () => copyText(output.value, false);
function sampleQuery() {
  if (el("batch").open) return repairDemo ? "?example=repair" : "?example=batch";
  return padded ? "?example=padding" : "";
}
el("share").onclick = () => copyText(document.querySelector('link[rel="canonical"]').href + sampleQuery(), true);
if (padded) {
  document.querySelector(".intro p").textContent = tr(
    "The number 42 rolls across three displays. A blank 10 ms screen separates two calls of “Stand by”. Keep both calls.",
    "字幕里的 42 滚动出现了三次。两声“准备”之间有 10 毫秒的空白画面，导出时两声都要留下。");
}
if (["padding", "batch", "repair"].includes(example)) {
  const language = document.querySelector("nav a[lang]");
  if (language) language.href += "?example=" + example;
}
sample();

// A first paste replaces the example, even if the cursor is in the middle.
input.addEventListener("paste", () => {
  if (filename === "sample" && input.value === initialSample) input.select();
});
const initialSample = input.value;

// Batch processing is independent of the editor. A drop, cancellation or
// failed file must never clear a manual restore in the single-file view.
let batchRevision = 0, ready = [], repairDemo = false;
const batchStatus = el("batch-status");
const batchErrors = {
  ...messages,
  many: tr("Choose up to 20 files at a time.", "每批最多 20 份文件。"),
  total: tr("Choose up to 10 MiB in total.", "每批文件合计不能超过 10 MiB。"),
  extension: tr("Use SRT or VTT.", "仅支持 SRT 或 VTT。"),
};
function resetBatch() {
  batchRevision++;
  repairDemo = false;
  ready = [];
  el("batch-result").hidden = true;
  el("batch-thanks").hidden = true;
  el("batch-list").replaceChildren();
  el("batch-download").disabled = true;
  batchStatus.textContent = "";
  batchStatus.className = "";
}
function previewTranscript(result, open) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  const preview = document.createElement("p");
  summary.textContent = tr("Transcript preview", "预览文稿");
  preview.dir = "auto";
  const transcript = result.entries[0].bytes;
  const start = new TextDecoder().decode(transcript.subarray(0, 2048), {stream: true}).trimEnd();
  const snippet = start.split("\n").slice(0, 5).join("\n");
  preview.textContent = snippet + (snippet !== start || transcript.length > 2048 ? "…" : "");
  details.append(summary, preview);
  details.open = open;
  return details;
}
async function openBatch(selected, demo = false, repair = false) {
  const files = Array.from(selected);
  resetBatch();
  repairDemo = repair;
  const id = batchRevision;
  el("batch").open = true;
  el("batch-result").hidden = false;
  el("batch").scrollIntoView({block: "nearest"});
  const limit = batchLimit(files);
  if (limit) {
    batchStatus.textContent = batchErrors[limit];
    batchStatus.className = "skipped";
    return;
  }
  const rows = document.createDocumentFragment();
  const results = new Array(files.length);
  function refresh() {
    if (id !== batchRevision) return;
    // Never renumber a later entry when a skipped file joins or leaves the ZIP.
    ready = results.filter(Boolean);
    const removed = ready.reduce((sum, result) => sum + result.removed, 0);
    batchStatus.className = ready.length === files.length ? "" : "skipped";
    batchStatus.textContent = ready.length + " / " + files.length + (zh
      ? " 份已就绪 · 合计去掉 " + removed + " 行"
      : " ready · " + removed + (removed === 1 ? " line" : " lines") + " removed in total");
    el("batch-download").disabled = !ready.length;
    el("batch-thanks").hidden = true;
  }
  for (const [index, file] of files.entries()) {
    batchStatus.textContent = tr("Reading ", "正在读取 ") + (index + 1) + " / " + files.length;
    const row = document.createElement("li");
    const name = document.createElement("bdi");
    const status = document.createElement("span");
    name.textContent = String(index + 1).padStart(2, "0") + " · " + file.name;
    row.append(name, status);
    function show(result) {
      results[index] = result;
      const count = result.sourceLines - result.removed;
      status.textContent = result.sourceLines + " → " + count + (zh ? " 行" : count === 1 ? " line" : " lines");
      status.textContent += spacerNote(result.spacers);
      status.className = result.spacers ? "with-spacers" : "";
      status.after(previewTranscript(result, demo));
    }
    let bytes;
    try {
      if (file.size > LIMIT) throw new Error("size");
      bytes = await file.arrayBuffer();
      if (id !== batchRevision) return;
      show(prepareFile(file, index, bytes));
    } catch (error) {
      if (id !== batchRevision) return;
      const code = error.code ?? error.message;
      const line = ["format", "time", "payload"].includes(code) ? error.line + tr(".", " 行。") : "";
      const change = code === "format" && suggestSeparator(new TextDecoder("utf-8", {ignoreBOM:true}).decode(bytes));
      const reason = change ? tr("Skipped · Review one blank line below.", "已跳过 · 请核对下方的空行。") :
        tr("Skipped · ", "已跳过 · ") + (Object.hasOwn(batchErrors, code) ? batchErrors[code] : messages.read) + line;
      status.textContent = reason;
      status.className = "skipped";
      if (change) row.append(repairControls(change, file.name.slice(0,-4) || "captions", applied => {
        if (id !== batchRevision) return;
        if (applied) {
          show(prepareFile(file, index, new TextEncoder().encode(change.fixed)));
        } else {
          results[index] = null;
          row.querySelector("details").remove();
          status.className = "skipped";
          status.textContent = reason;
        }
        refresh();
      }));
    }
    rows.append(row);
  }
  el("batch-list").append(rows);
  refresh();
}
function sampleBatch(repair = false) {
  const phrase = tr("Wait!", "等等！");
  const two = "1\n00:00:00,000 --> 00:00:01,000\n" + (repair ? "\n" : "") + phrase +
    "\n\n2\n00:00:01,000 --> 00:00:02,000\n" + phrase + "\n";
  const samples = [new File([sampleText()], tr("rolling.vtt", "滚动字幕.vtt")),
    new File([two], tr("said-twice.srt", "连说两遍.srt"))];
  openBatch(repair ? samples.reverse() : samples, true, repair);
}
el("batch-choose").onclick = () => el("batch-input").click();
el("batch-input").onchange = event => {
  if (event.target.files.length) openBatch(event.target.files);
  event.target.value = "";
};
el("batch-clear").onclick = () => { resetBatch(); el("batch-choose").focus(); };
el("batch-example").onclick = () => sampleBatch();
el("batch-download").onclick = () => {
  if (ready.length && !el("batch-download").disabled) {
    saveBlob(batchZip(ready), "caption-pace.zip");
    el("batch-thanks").hidden = false;
  }
};
if (example === "batch" || example === "repair") sampleBatch(example === "repair");

import { DEFAULTS, audit } from "./caption-engine.js";
import { GUIDE_EXAMPLES, SAMPLE_TRACKS, guideExample } from "./samples.js";
import { DEMO_VIDEO_BASE64 } from "./demo-video.js";
import { displayTime, htmlReport } from "./report.js";
import { findingLabels as chineseLabels, findingMessage as chineseMessage, ui as chineseUI } from "./zh.js";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_BATCH_BYTES = 25 * 1024 * 1024;
const MAX_TRACKS = 16;
const PAGE_SIZE = 30;
const PROFILES = {
  general: DEFAULTS,
  "en-us": {...DEFAULTS, max_cps: 20},
  "zh-hans": {...DEFAULTS, max_cps: 9, max_line_chars: 16},
};
const RULE_LABELS = {
  "empty-cue": "Empty cue",
  "fast-reading": "Fast reading",
  "invalid-block": "Invalid WebVTT block",
  "invalid-header": "Invalid WebVTT header",
  "invalid-timing": "Invalid timing",
  "long-line": "Long line",
  "no-cues": "No cues",
  "nonpositive-duration": "Nonpositive duration",
  "out-of-order": "Out of order",
  overlap: "Overlap",
  "possible-missing-separator": "Possible missing blank line",
  "short-duration": "Short cue",
  "short-gap": "Short gap",
};
const englishUI = {
  thresholdError: "Check the threshold fields.",
  counts: (...totals) => totals.map((value, index) =>
    value + " " + ["track", "cue", "finding"][index] + (value === 1 ? "" : "s")).join(" · "),
  findingCount: (visible, total) => visible + " of " + total + (total === 1 ? " finding" : " findings"),
  line: (line) => `Line ${line}`,
  page: (page, total) => `Page ${page} of ${total}`,
  allTracks: "All tracks",
  allFindings: "All findings",
  noFindings: "No issues found at these thresholds.",
  sample: "Showing the synthetic English SRT and Chinese WebVTT samples.",
  tooMany: (max) => `Choose no more than ${max} files at a time.`,
  tooLarge: "Keep the combined input below 25 MiB.",
  unsupported: (name) => `Unsupported type: ${name}`,
  fileTooLarge: (name) => `This file exceeds 10 MiB: ${name}`,
  reading: (count) => `Reading ${count} ${count === 1 ? "file" : "files"} on your device…`,
  readError: (name) => `Could not open ${name}. Choose the file again.`,
  invalidVttEncoding: (name) => `Could not read ${name}. Save WebVTT as UTF-8 and try again.`,
  invalidBomEncoding: (name) => `Could not read ${name} in the encoding marked by its byte order mark. Save a UTF-8 copy and try again.`,
  unsupportedUtf32: (name) => `UTF-32 is not supported for ${name}. Save a UTF-8 copy and try again.`,
  invalidSrtEncoding: (name) => `Could not decode ${name}. Choose its encoding under SRT text encoding and open it again, or save a UTF-8 copy.`,
  previousResults: (error) => `${error} The results below are from the previous files.`,
  videoLoading: "Loading the local video…",
  videoReady: "Video ready. Choose a time in the findings to jump to that point.",
  demoVideoLoaded: "The example includes two subtitle tracks and a five-second video.",
  videoError: "This video could not be played. Try an MP4 or WebM that your browser can open.",
  videoRemoved: "Local video removed.",
  videoOutOfRange: (time) => `${time} is outside this video's duration.`,
  videoAt: (time) => `Video moved to ${time}.`,
  seekLabel: (time) => `Jump to ${time} in the local video`,
  local: "Files were read in this tab.",
  cleared: "Files cleared from the checker.",
  rechecked: "Rechecked using the current thresholds.",
  ready: "Thresholds ready for your next check.",
};
const locale = document.documentElement.lang === "zh-CN" ? "zh-CN" : "en";
const ui = locale === "zh-CN" ? chineseUI : englishUI;
const labels = locale === "zh-CN" ? chineseLabels : RULE_LABELS;
const findingMessage = locale === "zh-CN" ? chineseMessage : (finding) => finding.message;
const guideStatus = locale === "zh-CN" ? {
  overlap: "已加载指南中有时间重叠的示例。",
  fixed: "已加载指南中修正后的示例。",
  "hour-width": "已加载 WebVTT 小时只写一位的示例。",
  "hour-width-padded": "已加载 WebVTT 小时已补零的示例。",
} : {
  overlap: "Showing the overlapping subtitle examples from the guide.",
  fixed: "Showing the corrected subtitle examples from the guide.",
  "hour-width": "Showing the WebVTT example with one-digit hours.",
  "hour-width-padded": "Showing the WebVTT example with padded hours.",
};

const byId = (id) => document.getElementById(id);
const elements = Object.fromEntries([
  "files", "sample", "choose", "drop-zone", "limits", "status", "results", "summary-count", "download",
  "download-html", "track", "kind", "query", "row-count", "findings", "pages", "prev", "next", "page-indicator", "profile", "clear",
  "srt-encoding", "preview", "video-demo", "video-file", "video-choose", "video-remove", "review-video", "video-status",
].map((name) => [name, byId(name)]));
const video = elements["review-video"];

let inputTracks = [];
let current = [];
let effectiveLimits = {...DEFAULTS};
let page = 0;
let generation = 0;
let videoUrl = "";
let videoIsSample = false;

function videoReady() {
  return videoUrl !== "" && video.currentSrc === videoUrl && video.readyState >= 1 && Number.isFinite(video.duration);
}

function removeVideo() {
  if (videoUrl) {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(videoUrl);
    videoUrl = "";
  }
  video.hidden = true;
  elements["video-remove"].hidden = true;
  videoIsSample = false;
}

function loadVideo(file, sample = false) {
  removeVideo();
  videoUrl = URL.createObjectURL(file);
  videoIsSample = sample;
  video.src = videoUrl;
  video.hidden = false;
  elements["video-remove"].hidden = false;
  elements["video-status"].textContent = ui.videoLoading;
  render();
}

function resetDemoVideo() {
  if (!videoIsSample) return;
  removeVideo();
  elements.preview.open = false;
  elements["video-status"].textContent = "";
  render();
}

function seekVideo(start) {
  if (!videoReady()) return;
  elements.preview.open = true;
  const time = displayTime(start);
  if (start / 1000 >= video.duration) {
    elements["video-status"].textContent = ui.videoOutOfRange(time);
    video.focus();
    return;
  }
  video.pause();
  video.currentTime = start / 1000;
  elements["video-status"].textContent = ui.videoAt(time);
  video.focus();
}

function node(tag, text, className) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (className) item.className = className;
  return item;
}

function status(message, alert = false) {
  elements.status.textContent = message;
  elements.status.dataset.alert = String(alert);
}

function setLimits(limits) {
  for (const [key, value] of Object.entries(limits)) {
    elements.limits.elements.namedItem(key).value = String(value);
  }
}

function readLimits() {
  if (!elements.limits.checkValidity()) {
    elements.limits.reportValidity();
    throw new Error(ui.thresholdError);
  }
  return Object.fromEntries(Object.keys(DEFAULTS).map((key) => [
    key, elements.limits.elements.namedItem(key).valueAsNumber,
  ]));
}

function selectOptions(select, entries, empty) {
  select.replaceChildren(new Option(empty, ""), ...entries.map(([id, label]) => new Option(label, id)));
  select.selectedIndex = 0;
}

function focusReviewIfNeeded() {
  if (elements.findings.contains(document.activeElement)) {
    elements.query.focus({preventScroll: true});
  }
}

function render() {
  const kind = elements.kind.value;
  const track = elements.track.value;
  const query = elements.query.value.trim().toLocaleLowerCase();
  const rows = [];
  current.forEach((report, index) => {
    if (track !== "" && String(index) !== track) return;
    for (const row of report.rows) {
      if (kind && kind !== row.finding.code) continue;
      if (query && !row.search.includes(query)) continue;
      rows.push(row);
    }
  });
  const countPages = Math.ceil(rows.length / PAGE_SIZE);
  page = Math.max(0, Math.min(page, countPages - 1));
  const batch = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const total = current.reduce((sum, item) => sum + item.findings.length, 0);
  elements["row-count"].textContent = total === 0 ? ui.noFindings : ui.findingCount(rows.length, total);
  focusReviewIfNeeded();
  elements.findings.replaceChildren(...batch.map(({finding, cue, filename, detail}) => {
    const li = node("li", "");
    const line = ui.line(finding.line);
    const timing = cue ? displayTime(cue.start_ms) + "\n" + line : line;
    const details = node("div", "");
    const caption = cue && cue.text ? node("p", cue.text, "cue-text") : null;
    const title = labels[finding.code] ?? finding.code;
    details.append(node("div", title, "finding-title"), node("p", detail, "finding-detail"));
    if (caption) {
      caption.dir = "auto";
      details.append(caption);
    }
    if (current.length > 1) details.append(node("p", filename, "finding-detail"));
    const timestamp = node("span", timing, "timestamp");
    if (cue && videoReady()) {
      const time = displayTime(cue.start_ms);
      const jump = node("button", time, "seek");
      jump.type = "button";
      jump.setAttribute("aria-label", ui.seekLabel(time));
      jump.addEventListener("click", () => seekVideo(cue.start_ms));
      timestamp.replaceChildren(jump, node("span", line));
    }
    li.append(timestamp, details);
    return li;
  }));
  elements.pages.hidden = countPages < 2;
  elements.prev.disabled = page <= 0;
  elements.next.disabled = page + 1 >= countPages;
  elements["page-indicator"].textContent = countPages > 0 ? ui.page(page + 1, countPages) : "";
}

function check(subtitles) {
  const limits = readLimits();
  const reports = subtitles.map(({name, text}) => {
    const report = audit(name, text, limits);
    const cues = new Map(report.cues.map((item) => [item.number, item]));
    const rows = report.findings.map((finding) => {
      const cue = cues.get(finding.cue);
      const detail = findingMessage(finding);
      const search = [cue?.text || "", finding.line, ui.line(finding.line), detail].join("\n").toLocaleLowerCase();
      return {finding, cue, filename: name, detail, search};
    });
    return {...report, rows};
  });
  inputTracks = subtitles;
  current = reports;
  effectiveLimits = limits;
  page = 0;
  elements.query.value = "";
  const totals = [reports.length, reports.reduce((sum, item) => sum + item.cue_count, 0),
    reports.reduce((sum, item) => sum + item.findings.length, 0)];
  elements["summary-count"].textContent = ui.counts(...totals);
  selectOptions(elements.track, reports.map(({file}, index) => [String(index), file]), ui.allTracks);
  const codes = new Set(reports.flatMap((item) => Object.keys(item.finding_counts)));
  selectOptions(elements.kind, [...codes].sort().map((code) => [code, labels[code] ?? code]), ui.allFindings);
  elements.results.hidden = false;
  elements.clear.hidden = false;
  render();
}

function showSample(tracks, message) {
  ++generation;
  try {
    check(tracks);
    resetDemoVideo();
    status(message);
    return true;
  } catch (error) {
    status(error.message, true);
    return false;
  }
}

function showVideoDemo() {
  if (!showSample(GUIDE_EXAMPLES.overlap, ui.demoVideoLoaded)) return;
  const bytes = Uint8Array.from(atob(DEMO_VIDEO_BASE64), (character) => character.charCodeAt(0));
  elements.preview.open = true;
  loadVideo(new Blob([bytes], {type: "video/mp4"}), true);
}

function decodeSubtitle(name, bytes, fallback) {
  const srt = /\.srt$/i.test(name);
  const [first, second, third, fourth] = bytes.subarray(0, 4);
  const utf8Bom = first === 0xef && second === 0xbb && third === 0xbf;
  const utf16le = first === 0xff && second === 0xfe;
  const utf16be = first === 0xfe && second === 0xff;
  const utf32Bom = (utf16le && third === 0 && fourth === 0)
    || (first === 0 && second === 0 && third === 0xfe && fourth === 0xff);
  if (srt && utf32Bom) throw new Error(ui.unsupportedUtf32(name));

  let encoding = "utf-8";
  if (srt && utf16le) encoding = "utf-16le";
  if (srt && utf16be) encoding = "utf-16be";
  try {
    return new TextDecoder(encoding, {fatal: true}).decode(bytes);
  } catch {
    if (!srt) throw new Error(ui.invalidVttEncoding(name));
    if (utf8Bom || utf16le || utf16be) throw new Error(ui.invalidBomEncoding(name));
    if (fallback !== "utf-8") {
      try {
        return new TextDecoder(fallback, {fatal: true}).decode(bytes);
      } catch {
        // Retain the actionable SRT error when the manually chosen decoder also rejects the file.
      }
    }
    throw new Error(ui.invalidSrtEncoding(name));
  }
}

async function fromFiles(fileList) {
  if (!fileList.length) return;
  const thisGeneration = ++generation;
  const fallback = elements["srt-encoding"].value;
  try {
    const files = Array.from(fileList);
    if (files.length > MAX_TRACKS) throw new Error(ui.tooMany(MAX_TRACKS));
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_BATCH_BYTES) {
      throw new Error(ui.tooLarge);
    }
    for (const file of files) {
      if (!/\.(?:srt|vtt)$/i.test(file.name)) throw new Error(ui.unsupported(file.name));
      if (file.size > MAX_FILE_BYTES) throw new Error(ui.fileTooLarge(file.name));
    }
    status(ui.reading(files.length));
    const subtitles = [];
    for (const file of files) {
      let bytes;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        throw new Error(ui.readError(file.name));
      }
      if (generation !== thisGeneration) return;
      subtitles.push({name: file.name, text: decodeSubtitle(file.name, bytes, fallback)});
    }
    if (generation !== thisGeneration) return;
    check(subtitles);
    resetDemoVideo();
    status(ui.local);
  } catch (error) {
    if (generation === thisGeneration) {
      status(elements.results.hidden ? error.message : ui.previousResults(error.message), true);
    }
  }
}

function clear() {
  ++generation;
  removeVideo();
  elements["video-status"].textContent = "";
  inputTracks = [];
  current = [];
  page = 0;
  elements.results.hidden = true;
  elements.clear.hidden = true;
  elements.findings.replaceChildren();
  elements.files.value = "";
  elements.query.value = "";
  elements.choose.focus({preventScroll: true});
  status(ui.cleared);
}

function download(format) {
  const report = {
    schema_version: 1,
    limits: effectiveLimits,
    files: current.map(({rows, ...file}) => file),
  };
  const asHtml = format === "html";
  const contents = asHtml ? htmlReport(report, locale) : JSON.stringify(report, null, 2) + "\n";
  const type = asHtml ? "text/html;charset=utf-8" : "application/json";
  const url = URL.createObjectURL(new Blob([contents], {type}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "caption-pace-report." + format;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

setLimits(PROFILES[elements.profile.value]);
elements["video-choose"].addEventListener("click", () => elements["video-file"].click());
elements["video-file"].addEventListener("change", () => {
  const [file] = elements["video-file"].files;
  elements["video-file"].value = "";
  if (!file) return;
  loadVideo(file);
});
elements["video-remove"].addEventListener("click", () => {
  removeVideo();
  elements["video-status"].textContent = ui.videoRemoved;
  elements["video-choose"].focus();
  render();
});
video.addEventListener("loadedmetadata", () => {
  if (!videoReady()) return;
  elements["video-status"].textContent = ui.videoReady;
  render();
});
video.addEventListener("error", () => {
  if (!videoUrl || video.currentSrc !== videoUrl) return;
  removeVideo();
  elements["video-status"].textContent = ui.videoError;
  render();
});
elements.sample.addEventListener("click", () => showSample(SAMPLE_TRACKS, ui.sample));
elements["video-demo"].addEventListener("click", showVideoDemo);
elements.choose.addEventListener("click", () => elements.files.click());
elements.clear.addEventListener("click", clear);
elements.files.addEventListener("change", () => {
  const files = [...elements.files.files];
  elements.files.value = "";
  fromFiles(files);
});
const drop = elements["drop-zone"];
for (const name of ["dragover", "dragleave", "drop"]) {
  drop.addEventListener(name, (event) => {
    event.preventDefault();
    drop.classList.toggle("active", name === "dragover");
    if (name === "drop") fromFiles(event.dataTransfer.files);
  });
}
elements.profile.addEventListener("change", () => setLimits(PROFILES[elements.profile.value]));
elements.limits.addEventListener("submit", (event) => {
  event.preventDefault();
  ++generation;
  try {
    if (inputTracks.length) check(inputTracks);
    else readLimits();
    status(inputTracks.length ? ui.rechecked : ui.ready);
  } catch (error) {
    status(error.message, true);
  }
});
for (const [element, event] of [[elements.kind, "change"], [elements.track, "change"], [elements.query, "input"]]) {
  element.addEventListener(event, () => {
    page = 0;
    render();
  });
}
elements.prev.addEventListener("click", () => { page -= 1; render(); });
elements.next.addEventListener("click", () => { page += 1; render(); });
elements.download.addEventListener("click", () => download("json"));
elements["download-html"].addEventListener("click", () => download("html"));

const example = guideExample(window.location.search);
if (new URLSearchParams(window.location.search).get("example") === "video") {
  showVideoDemo();
} else if (example) {
  showSample(example.tracks, guideStatus[example.kind]);
}

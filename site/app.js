import { DEFAULTS, audit } from "./caption-engine.js";
import { SAMPLE_TRACKS } from "./samples.js";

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

const byId = (id) => document.getElementById(id);
const elements = Object.fromEntries([
  "files", "sample", "choose", "drop-zone", "limits", "status", "results", "summary-count", "download",
  "track", "kind", "query", "row-count", "findings", "pages", "prev", "next", "page-indicator", "profile", "clear",
].map((name) => [name, byId(name)]));

let inputTracks = [];
let current = [];
let effectiveLimits = {...DEFAULTS};
let page = 0;
let generation = 0;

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
    throw new Error("Check the threshold fields.");
  }
  return Object.fromEntries(Object.keys(DEFAULTS).map((key) => [
    key, elements.limits.elements.namedItem(key).valueAsNumber,
  ]));
}

function displayTime(ms) {
  let seconds = Math.floor(ms / 1000);
  const milliseconds = ms % 1000;
  const minutes = Math.floor(seconds / 60) % 60;
  const hours = Math.floor(seconds / 3600);
  seconds %= 60;
  return [hours, minutes, seconds].map((field) => String(field).padStart(2, "0")).join(":") +
    "." + String(milliseconds).padStart(3, "0");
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
  elements["row-count"].textContent = total === 0 ? "No issues found at these thresholds." :
    rows.length + " of " + total + (total === 1 ? " finding" : " findings");
  focusReviewIfNeeded();
  elements.findings.replaceChildren(...batch.map(({finding, cue, filename}) => {
    const li = node("li", "");
    const timing = cue ? displayTime(cue.start_ms) + "\nLine " + finding.line : "Line " + finding.line;
    const details = node("div", "");
    const caption = cue && cue.text ? node("p", cue.text, "cue-text") : null;
    const title = RULE_LABELS[finding.code] || finding.code;
    details.append(node("div", title, "finding-title"), node("p", finding.message, "finding-detail"));
    if (caption) {
      caption.dir = "auto";
      details.append(caption);
    }
    if (current.length > 1) details.append(node("p", filename, "finding-detail"));
    li.append(node("span", timing, "timestamp"), details);
    return li;
  }));
  elements.pages.hidden = countPages < 2;
  elements.prev.disabled = page <= 0;
  elements.next.disabled = page + 1 >= countPages;
  elements["page-indicator"].textContent = countPages > 0 ? "Page " + (page + 1) + " of " + countPages : "";
}

function check(subtitles) {
  const limits = readLimits();
  const reports = subtitles.map(({name, text}) => {
    const report = audit(name, text, limits);
    const cues = new Map(report.cues.map((item) => [item.number, item]));
    const rows = report.findings.map((finding) => {
      const cue = cues.get(finding.cue);
      const search = [cue?.text || "", finding.line, "line " + finding.line, finding.message].join("\n").toLocaleLowerCase();
      return {finding, cue, filename: name, search};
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
  elements["summary-count"].textContent = totals
    .map((value, index) => value + " " + ["track", "cue", "finding"][index] + (value === 1 ? "" : "s")).join(" · ");
  selectOptions(elements.track, reports.map(({file}, index) => [String(index), file]), "All tracks");
  const codes = new Set(reports.flatMap((item) => Object.keys(item.finding_counts)));
  selectOptions(elements.kind, [...codes].sort().map((code) => [code, RULE_LABELS[code] || code]), "All findings");
  elements.results.hidden = false;
  elements.clear.hidden = false;
  render();
}

function showSample() {
  ++generation;
  try {
    check(SAMPLE_TRACKS);
    status("Showing the synthetic English SRT and Chinese WebVTT samples.");
  } catch (error) {
    status(error.message, true);
  }
}

async function fromFiles(fileList) {
  if (!fileList.length) return;
  const thisGeneration = ++generation;
  try {
    const files = Array.from(fileList);
    if (files.length > MAX_TRACKS) throw new Error("Choose no more than " + MAX_TRACKS + " files at a time.");
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_BATCH_BYTES) {
      throw new Error("Keep the combined input below 25 MiB.");
    }
    for (const file of files) {
      if (!/\.(?:srt|vtt)$/i.test(file.name)) throw new Error("Unsupported type: " + file.name);
      if (file.size > MAX_FILE_BYTES) throw new Error("This file exceeds 10 MiB: " + file.name);
    }
    status("Reading " + files.length + " " + (files.length === 1 ? "file" : "files") + " on your device…");
    const subtitles = [];
    for (const file of files) {
      let text;
      try {
        text = new TextDecoder("utf-8", {fatal: true}).decode(await file.arrayBuffer());
      } catch {
        throw new Error("Could not read this file as UTF-8: " + file.name);
      }
      subtitles.push({name: file.name, text});
    }
    if (generation !== thisGeneration) return;
    check(subtitles);
    status("Files were read in this tab.");
  } catch (error) {
    if (generation === thisGeneration) status(error.message, true);
  }
}

function clear() {
  ++generation;
  inputTracks = [];
  current = [];
  page = 0;
  elements.results.hidden = true;
  elements.clear.hidden = true;
  elements.findings.replaceChildren();
  elements.files.value = "";
  elements.query.value = "";
  elements.choose.focus({preventScroll: true});
  status("Files cleared from the checker.");
}

function download() {
  const report = {
    schema_version: 1,
    limits: effectiveLimits,
    files: current.map(({rows, ...file}) => file),
  };
  const blob = new Blob([JSON.stringify(report, null, 2) + "\n"], {type: "application/json"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "caption-pace-report.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

setLimits(DEFAULTS);
elements.sample.addEventListener("click", showSample);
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
    status(inputTracks.length ? "Rechecked using the current thresholds." : "Thresholds ready for your next check.");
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
elements.download.addEventListener("click", download);

import { formatPace } from "./caption-engine.js";
import { REPORT_TEMPLATE } from "./report-template.js";

const ENTITIES = {"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#x27;"};

function escape(value) {
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

export function displayTime(ms) {
  const seconds = Math.floor(ms / 1000);
  const fields = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return fields.map((field) => String(field).padStart(2, "0")).join(":") +
    "." + String(ms % 1000).padStart(3, "0");
}

function issueList(issues) {
  if (issues.length === 0) return "";
  const items = issues.map(({code, message}) =>
    `<li><span class="tag">${escape(code)}</span> ${escape(message)}</li>`);
  return `<ul>${items.join("")}</ul>`;
}

function timeBands(cues, byCue) {
  if (cues.length === 0) return "";
  const maximumStart = cues.reduce((maximum, cue) => Math.max(maximum, cue.start_ms), 0);
  const step = Math.max(1000, Math.ceil(Math.floor(maximumStart / 16) / 1000) * 1000);
  const buckets = new Map();
  for (const cue of cues) {
    const bucket = Math.floor(cue.start_ms / step);
    const count = byCue.get(cue.number)?.length ?? 0;
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + count);
  }
  const buttons = [...buckets.entries()].sort(([left], [right]) => left - right).map(([number, count]) => {
    const start = number * step;
    return `<button type="button" data-first="${start}" data-last="${start + step}" aria-pressed="false">` +
      `<span>${displayTime(start).split(".")[0]}</span><strong>${count}</strong></button>`;
  });
  return '<h3>Findings by cue start time</h3><div class="timeline" aria-label="Filter by cue start time">' +
    buttons.join("") + "</div>";
}

function cueRow(cue, findings) {
  const codes = escape(findings.map((issue) => issue.code).join(" "));
  const identifier = cue.identifier && cue.identifier !== String(cue.number)
    ? `<span class="identifier">ID ${escape(cue.identifier)}</span>` : "";
  const pace = cue.cps === null ? "—" : formatPace(cue.cps, 2);
  return `<li class="cue" data-cue data-start="${escape(cue.start_ms)}" data-codes="${codes}">` +
    `<div class="timing"><strong>${displayTime(cue.start_ms)}</strong><span>to ${displayTime(cue.end_ms)}</span>` +
    `<span>Cue ${escape(cue.number)} · line ${escape(cue.line)}</span>${identifier}</div>` +
    `<div><div class="cue-copy" dir="auto">${escape(cue.text) || "(empty)"}</div>${issueList(findings)}</div>` +
    `<div class="pace">${pace} <span>CPS</span></div></li>`;
}

function filters(findingCounts) {
  const options = Object.keys(findingCounts).sort().map((code) => `<option>${escape(code)}</option>`);
  return '<div class="filters" hidden><label>Search cue text<input data-search type="search"></label>' +
    '<label>Finding<select data-kind><option value="">All cues</option><option value="*">Any finding</option>' +
    `${options.join("")}</select></label><button type="button" data-reset>Clear filters</button>` +
    '<output data-results aria-live="polite"></output></div>';
}

function trackSection(file) {
  const byCue = new Map();
  for (const issue of file.findings) {
    if (!byCue.has(issue.cue)) byCue.set(issue.cue, []);
    byCue.get(issue.cue).push(issue);
  }
  const warnings = (byCue.get(null) ?? []).map((issue) =>
    `<div class="parse-issue"><strong>Line ${escape(issue.line)}</strong>${issueList([issue])}</div>`);
  const rows = file.cues.map((cue) => cueRow(cue, byCue.get(cue.number) ?? []));
  const content = rows.length
    ? `${filters(file.finding_counts)}<ol class="cue-list">${rows.join("")}</ol>` : "<p>No readable cues.</p>";
  return `<section class="track" data-track><header><h2>${escape(file.file)}</h2>` +
    `<p>${file.cues.length} cues · ${file.findings.length} findings</p></header>` +
    `${warnings.join("")}${timeBands(file.cues, byCue)}${content}</section>`;
}

export function htmlReport(report) {
  const {max_cps, min_duration_ms, min_gap_ms, max_line_chars} = report.limits;
  const defaults = `${max_cps} CPS maximum · ${min_duration_ms} ms minimum duration · ` +
    `${min_gap_ms} ms minimum nonzero gap · ${max_line_chars} characters per line`;
  const fields = {defaults: escape(defaults), tracks: report.files.map(trackSection).join("")};
  return REPORT_TEMPLATE.replace(/\$(defaults|tracks)\b/g, (_, field) => fields[field]);
}

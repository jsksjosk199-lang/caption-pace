import { formatPace } from "./caption-engine.js";
import { REPORT_TEMPLATE } from "./report-template.js";
import { findingLabels, findingMessage } from "./zh.js";

const ENTITIES = {"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#x27;"};
const ZH_SHELL = new Map([
  ['<html lang="en">', '<html lang="zh-CN">'],
  ["Caption Pace · Subtitle review", "Caption Pace · 字幕检查报告"],
  ["<p>Subtitle review</p>", "<p>字幕检查报告</p>"],
  ['"Showing " + visible + " of " + rows.length + (rows.length === 1 ? " cue" : " cues")',
    '"显示 " + visible + " 条字幕，共 " + rows.length + " 条"'],
]);

function escape(value) {
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

export function displayTime(ms) {
  const seconds = Math.floor(ms / 1000);
  const fields = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return fields.map((field) => String(field).padStart(2, "0")).join(":") +
    "." + String(ms % 1000).padStart(3, "0");
}

function issueList(issues, zh) {
  if (issues.length === 0) return "";
  const items = issues.map((issue) =>
    `<li><span class="tag">${escape(zh ? findingLabels[issue.code] ?? issue.code : issue.code)}</span> ` +
    `${escape(zh ? findingMessage(issue) : issue.message)}</li>`);
  return `<ul>${items.join("")}</ul>`;
}

function timeBands(cues, byCue, zh) {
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
  const heading = zh ? "按字幕开始时间查看问题" : "Findings by cue start time";
  const label = zh ? "按字幕开始时间筛选" : "Filter by cue start time";
  return `<h3>${heading}</h3><div class="timeline" aria-label="${label}">${buttons.join("")}</div>`;
}

function cueRow(cue, findings, zh) {
  const codes = escape(findings.map((issue) => issue.code).join(" "));
  const identifier = cue.identifier && cue.identifier !== String(cue.number)
    ? `<span class="identifier">${zh ? "标识" : "ID"} ${escape(cue.identifier)}</span>` : "";
  const pace = cue.cps === null ? "—" : formatPace(cue.cps, 2);
  const end = zh ? "至" : "to";
  const line = zh ? `第 ${escape(cue.number)} 条 · 第 ${escape(cue.line)} 行` :
    `Cue ${escape(cue.number)} · line ${escape(cue.line)}`;
  return `<li class="cue" data-cue data-start="${escape(cue.start_ms)}" data-codes="${codes}">` +
    `<div class="timing"><strong>${displayTime(cue.start_ms)}</strong><span>${end} ${displayTime(cue.end_ms)}</span>` +
    `<span>${line}</span>${identifier}</div>` +
    `<div><div class="cue-copy" dir="auto">${escape(cue.text) || (zh ? "（空）" : "(empty)")}</div>${issueList(findings, zh)}</div>` +
    `<div class="pace">${pace} <span>${zh ? "字符/秒" : "CPS"}</span></div></li>`;
}

function filters(findingCounts, zh) {
  const options = Object.keys(findingCounts).sort().map((code) =>
    zh ? `<option value="${escape(code)}">${escape(findingLabels[code] ?? code)}</option>` :
      `<option>${escape(code)}</option>`);
  if (zh) {
    return '<div class="filters" hidden><label>搜索字幕文字<input data-search type="search"></label>' +
      '<label>问题类型<select data-kind><option value="">全部字幕</option><option value="*">有问题的字幕</option>' +
      `${options.join("")}</select></label><button type="button" data-reset>清除筛选</button>` +
      '<output data-results aria-live="polite"></output></div>';
  }
  return '<div class="filters" hidden><label>Search cue text<input data-search type="search"></label>' +
    '<label>Finding<select data-kind><option value="">All cues</option><option value="*">Any finding</option>' +
    `${options.join("")}</select></label><button type="button" data-reset>Clear filters</button>` +
    '<output data-results aria-live="polite"></output></div>';
}

function counted(number, noun) {
  return number + " " + noun + (number === 1 ? "" : "s");
}

function trackSection(file, zh) {
  const byCue = new Map();
  for (const issue of file.findings) {
    if (!byCue.has(issue.cue)) byCue.set(issue.cue, []);
    byCue.get(issue.cue).push(issue);
  }
  const warnings = (byCue.get(null) ?? []).map((issue) => {
    const line = zh ? `第 ${escape(issue.line)} 行` : `Line ${escape(issue.line)}`;
    return `<div class="parse-issue"><strong>${line}</strong>${issueList([issue], zh)}</div>`;
  });
  const rows = file.cues.map((cue) => cueRow(cue, byCue.get(cue.number) ?? [], zh));
  const content = rows.length
    ? `${filters(file.finding_counts, zh)}<ol class="cue-list">${rows.join("")}</ol>`
    : (zh ? "<p>没有可读取的字幕。</p>" : "<p>No readable cues.</p>");
  const summary = zh ? `${file.cues.length} 条字幕 · ${file.findings.length} 项问题` :
    `${counted(file.cues.length, "cue")} · ${counted(file.findings.length, "finding")}`;
  return `<section class="track" data-track><header><h2>${escape(file.file)}</h2>` +
    `<p>${summary}</p></header>` +
    `${warnings.join("")}${timeBands(file.cues, byCue, zh)}${content}</section>`;
}

export function htmlReport(report, locale = "en") {
  const zh = locale === "zh-CN";
  const {max_cps, min_duration_ms, min_gap_ms, max_line_chars} = report.limits;
  const defaults = zh
    ? `读速上限 ${max_cps} 字符/秒 · 最短显示 ${min_duration_ms} 毫秒 · 最短非零间隙 ${min_gap_ms} 毫秒 · 每行最多 ${max_line_chars} 个字符`
    : `${max_cps} CPS maximum · ${min_duration_ms} ms minimum duration · ${min_gap_ms} ms minimum nonzero gap · ${max_line_chars} characters per line`;
  let shell = REPORT_TEMPLATE;
  if (zh) for (const [from, to] of ZH_SHELL) shell = shell.replace(from, to);
  const fields = {defaults: escape(defaults), tracks: report.files.map((file) => trackSection(file, zh)).join("")};
  return shell.replace(/\$(defaults|tracks)\b/g, (_, field) => fields[field]);
}

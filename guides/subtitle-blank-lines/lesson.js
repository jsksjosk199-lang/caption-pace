import { audit } from "../../caption-engine.js";
import { prepareFile, batchZip } from "../../batch.js";

const zh = document.documentElement.lang === "zh-CN";
const tr = (en, cn) => zh ? cn : en;
const q = id => document.getElementById(id);
const make = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const utf8 = new TextEncoder();
const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const a = tr("Open the window.", "把窗户打开。");
const b = tr("Hear the rain?", "听到雨声了吗？");
const blank = tr("blank line", "空行");
const broken = [
  ["1", "00:00:00,000 --> 00:00:02,000", "", a, "", "2", "00:00:02,000 --> 00:00:04,000", b],
  ["WEBVTT", "", "00:00.000 --> 00:02.000", a, "00:02.000 --> 00:04.000", b]
];
const sampleName = ["extra-line.srt", "missing-line.vtt"];
let selected = 0, fixed = false, localFile;

function show() {
  const lines = broken[selected].slice();
  if (fixed && selected === 0) lines.splice(2, 1);
  if (fixed && selected === 1) lines.splice(4, 0, "");
  const focus = selected === 0 ? 2 : 4;
  const group = q("lines");
  group.replaceChildren();
  lines.forEach((line, i) => {
    const item = make("li", "");
    item.append(make("span", String(i + 1)), make("code", line || "↵  " + blank));
    if (!line) item.classList.add("space");
    if (i === focus) {
      item.classList.add(fixed ? "good" : "mark");
      item.append(make("small", fixed ? tr("After", "调整后") :
        selected ? tr("Separate here", "此处需分段") : tr("Extra line", "多余的空行")));
    }
    group.append(item);
  });
  const original = lines.join("\n") + "\n";
  const checked = audit(sampleName[selected], original);
  let count;
  try {
    count = prepareFile({ name: sampleName[selected] }, 0, utf8.encode(original)).entries.length;
  } catch (err) {
    if (!["format", "payload", "time"].includes(err.code)) throw err;
    count = 0;
  }
  const issue = checked.finding_counts;
  const total = Object.values(issue).reduce((sum, num) => sum + num, 0);
  q("diagnosis").textContent = count === 3 ?
    tr("Ready to export. Both cues are readable.", "可以导出。工具已读到两条完整字幕。") :
    selected ? tr("The next timecode is being read as dialogue.", "下一条时间码混进了上一条的台词。") :
      tr("The first cue ends before its dialogue.", "第一段提前结束，台词和时间码分开了。");
  q("stats").textContent = tr(total + " review findings · " + count + " export files",
    total + " 条检查提示 · 可导出 " + count + " 个文件");
  q("diagnosis").classList.toggle("valid", count === 3);
  q("fix").textContent = fixed ? tr("Undo the change", "撤销这一步") :
    selected ? tr("Add the missing line", "插入缺少的空行") : tr("Remove the extra line", "删除多余的空行");
  q("fix").setAttribute("aria-controls", "sample");
  q("explain").textContent = selected ?
    tr("Separate two caption blocks. The second timestamp starts a new cue.", "两段字幕之间需要空行，第二条时间码要另起一段。") :
    tr("Keep the dialogue right below the timestamp.", "台词紧跟时间码，空行留在两段之间。");
  for (const [i, id] of ["srt", "vtt"].entries()) q(id).setAttribute("aria-pressed", String(i === selected));
  if (localFile) URL.revokeObjectURL(localFile);
  localFile = URL.createObjectURL(new Blob([original], { type: "text/plain;charset=utf-8" }));
  q("save").href = localFile;
  q("save").download = (fixed ? "after-" : "before-") + sampleName[selected];
  q("save").textContent = tr("Download " + (fixed ? "repaired" : "original") + " example",
                           "下载" + (fixed ? "修正后的" : "原始") + "样例") + (selected ? " (VTT)" : " (SRT)");
}

q("fix").onclick = () => { fixed = !fixed; show(); };
for (const [i, id] of ["srt","vtt"].entries()) {
  q(id).onclick = () => { if (selected !== i) { selected = i; fixed = false; show(); } };
}
show();
q("sample").hidden = false;
q("no-script").hidden = true;

// The optional replay is a fixed corpus, separate from the main editor.
// It never accepts paths, links or uploaded files from visitors.
const prefixes = [
  "https://raw.githubusercontent.com/w3c/wai-website/5832e3e36066f3113916b26747d4b63f0561eb4b/wai-videos/perspectives/en/",
  "https://raw.githubusercontent.com/inrialearninglab/ai4t/5090a38bd4fbadc6855150b74c3a0daee12638fb/sources-to-download/Subtitles/"
];
async function digest(buf) {
  const sum = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(sum), b => b.toString(16).padStart(2,"0")).join("");
}
function verify(ok) {
  if (!ok) throw new Error("unexpected sample or result");
}
async function readBytes(url, signal, limit) {
  const ac = new AbortController();
  function cancel() { ac.abort(); }
  if (signal.aborted) throw new Error("cancelled");
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 25000);
  try {
    const r = await fetch(url, { signal: ac.signal, credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    verify(r.ok && Number(r.headers.get("content-length") || 0) <= limit);
    const raw = new Uint8Array(await r.arrayBuffer());
    verify(raw.length <= limit);
    return raw;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
async function replay(signal) {
  const data = JSON.parse(text.decode(await readBytes(new URL("sources.json", import.meta.url), signal, 64000)));
  verify(data.inputs.length === 20 && crypto.subtle);
  let next = 0, loaded = 0;
  const before = new Array(20), after = new Array(20);
  const details = new Array(20);
  async function worker() {
    while (next < 20 && !signal.aborted) {
      const i = next++, item = data.inputs[i];
      const href = new URL(item.url).href;
      verify(href.startsWith(prefixes[i < 10 ? 0 : 1]));
      verify(item.size > 0 && item.size <= 15000 && href.endsWith("/" + item.name));
      const raw = await readBytes(href, signal, 15000);
      verify(raw.length === item.size && await digest(raw) === item.sha256);
      const source = text.decode(raw);
      let copy = raw;
      if (item.sha256 === data.edit.original) {
        // Replace one known CRLF gap only in this pinned file. No general-purpose auto repair.
        const lines = source.split("\r\n");
        verify(lines[253].trim() === "57" && lines[254].includes("-->") && lines[255] === "" && lines[256].trim() !== "");
        let issue;
        try { prepareFile(item, i, raw); } catch (err) { issue = err; }
        verify(issue?.code === "format" && issue.line === 257);
        const beforeCheck = audit(item.name, source).finding_counts;
        verify(beforeCheck["empty-cue"] === 1 && beforeCheck["invalid-timing"] === 1);
        lines.splice(255, 1);
        copy = utf8.encode(lines.join("\r\n"));
        verify(await digest(copy) === data.edit.changed);
      } else {
        before[i] = prepareFile(item, i, raw);
      }
      const report = audit(item.name, text.decode(copy));
      const entry = prepareFile(item, i, copy);
      after[i] = entry;
      verify(entry.removed === 0 && report.cue_count === item.cues);
      if (copy !== raw) {
        verify(report.finding_counts["fast-reading"] === 5 && report.finding_counts["short-gap"] === 38);
        verify(!report.finding_counts["empty-cue"] && !report.finding_counts["invalid-timing"]);
      }
      for (const file of entry.entries) {
        const ext = file.name.split(".").pop();
        verify(await digest(file.bytes) === item.outputs[ext]);
      }
      details[i] = { name:item.name, cues:report.cue_count, changed:copy !== raw };
      if (!signal.aborted) {
        q("progress").value = ++loaded;
        q("log").textContent = tr("Checked " + loaded + " of 20 files.", "已核对 " + loaded + " / 20 份。");
      }
    }
  }
  await Promise.all([worker(), worker()]);
  if (signal.aborted) return;
  const asIs = before.filter(Boolean);
  const n = details.reduce((sum, row) => sum + row.cues, 0);
  verify(asIs.length === 19 && n === 802 && loaded === 20);
  verify(await digest(await batchZip(asIs).arrayBuffer()) === data.before);
  verify(await digest(await batchZip(after).arrayBuffer()) === data.after);
  if (signal.aborted) return;
  const list = q("results");
  list.replaceChildren();
  for (const row of details) {
    const li = make("li", row.name + " · " + row.cues + tr(" cues", " 条字幕"));
    if (row.changed) li.append(make("strong", tr(" · gap removed in memory", " · 已在内存副本中去掉空行")));
    list.append(li);
  }
  q("evidence").hidden = false;
  q("log").textContent = tr("Verified 19 → 20 tracks, " + n + " cues and all 60 outputs. Both ZIPs match.",
    "本次核对通过。19 → 20 份，共 " + n + " 条字幕，60 个输出文件和两次 ZIP 都一致。");
}
let controller;
q("stop").onclick = () => controller?.abort();
q("run").onclick = async () => {
  if (controller) return;
  const current = controller = new AbortController();
  q("log").textContent = tr("Checking the source list…", "正在核对文件清单…");
  q("progress").value = 0;
  q("progress").hidden = false;
  q("evidence").hidden = true;
  q("run").disabled = true;
  q("stop").hidden = false;
  let failed = false;
  try {
    await replay(current.signal);
  } catch (err) {
    if (!current.signal.aborted) {
      failed = true;
      current.abort();
      q("log").textContent = tr("Could not verify the whole run. Check GitHub access or the reference files and try again.",
        "本次未完成核对。请检查 GitHub 连接或参考文件后重试。");
    }
  } finally {
    if (current.signal.aborted && !failed) q("log").textContent = tr("Stopped. No completed result.", "已停止，本次没有完整结果。");
    q("progress").hidden = true;
    q("run").disabled = false;
    q("stop").hidden = true;
    controller = null;
  }
};
q("run").disabled = false;

export const findingLabels = {
  "empty-cue": "字幕无可见文字",
  "fast-reading": "读速过快",
  "invalid-block": "WebVTT 区块位置有误",
  "invalid-header": "WebVTT 文件头有误",
  "invalid-timing": "时间码有误",
  "long-line": "单行文字过长",
  "no-cues": "没有带时间码的字幕",
  "nonpositive-duration": "结束时间未晚于开始时间",
  "out-of-order": "字幕顺序有误",
  overlap: "时间重叠",
  "possible-missing-separator": "可能缺少空行",
  "short-duration": "显示时间过短",
  "short-gap": "字幕间隙过短",
};

const timingMessages = {
  "This cue has no timing line.": "这条字幕缺少时间码行。",
  "Expected a start time, -->, and an end time.": "时间码行应包含开始时间、--> 和结束时间。",
  "Expected HH:MM:SS,mmm timestamps.": "SRT 时间码应使用 HH:MM:SS,mmm 格式。",
  "Expected [HH:]MM:SS.mmm timestamps.": "WebVTT 时间码应使用 [HH:]MM:SS.mmm 格式。",
  "WebVTT hours need at least two digits. Add a leading zero.": "WebVTT 时间码的小时至少需要两位数字。请在前面补一个 0。",
};

export function findingMessage(finding) {
  const {code, evidence, cue, message} = finding;
  switch (code) {
    case "empty-cue": return "这条字幕没有可见字符。";
    case "fast-reading": {
      const extra = /Add ([0-9]+) ms/.exec(message)?.[1];
      const pace = /^([0-9.]+) chars\/s/.exec(message)?.[1] ?? evidence.cps;
      const hint = extra ? `建议增加 ${extra} 毫秒，或缩短文字。` : "建议缩短文字，或延长显示时间。";
      return `每秒 ${pace} 个字符。${hint}`;
    }
    case "invalid-block": {
      const type = /\b(STYLE|REGION)\b/.exec(message)?.[1] ?? "WebVTT";
      return `请将这个 ${type} 区块移到第一条字幕之前。`;
    }
    case "invalid-header": return finding.line === 1 ? "第一行应以 WEBVTT 开头。" : "请在第一条字幕前留一空行。";
    case "invalid-timing": return timingMessages[message] ?? findingLabels[code];
    case "long-line": return `这条字幕的第 ${evidence.display_line} 行有 ${evidence.characters} 个计入的字符。`;
    case "no-cues": return "没有找到带时间码的字幕。";
    case "nonpositive-duration": return "结束时间必须晚于开始时间。";
    case "out-of-order": return `这条字幕的开始时间早于第 ${evidence.other_cue} 条字幕。`;
    case "overlap": return `第 ${evidence.other_cue} 条和第 ${cue} 条字幕重叠 ${evidence.overlap_ms} 毫秒。`;
    case "possible-missing-separator": return "字幕文字包含 -->，请检查两条字幕之间是否缺少空行。";
    case "short-duration": return `这条字幕只显示 ${evidence.duration_ms} 毫秒。`;
    case "short-gap": return `第 ${evidence.other_cue} 条字幕之后只留了 ${evidence.gap_ms} 毫秒的空隙。`;
    default: return message;
  }
}

export const ui = {
  thresholdError: "请检查阈值输入框。",
  counts: (tracks, cues, findings) => `${tracks} 个文件 · ${cues} 条字幕 · ${findings} 项发现`,
  findingCount: (visible, total) => `显示 ${visible} 项，共 ${total} 项`,
  line: (line) => `第 ${line} 行`,
  page: (page, total) => `第 ${page} 页，共 ${total} 页`,
  allTracks: "全部文件",
  allFindings: "全部类型",
  noFindings: "当前阈值下未发现问题。",
  sample: "正在显示英文 SRT 和中文 WebVTT 合成示例。",
  tooMany: (max) => `每次最多选择 ${max} 个文件。`,
  tooLarge: "文件合计不能超过 25 MiB。",
  unsupported: (name) => `只支持 SRT 和 VTT 文件。无法打开 ${name}。`,
  fileTooLarge: (name) => `文件超过 10 MiB。无法打开 ${name}。`,
  reading: (count) => `正在从此设备读取 ${count} 个文件…`,
  readError: (name) => `无法打开 ${name}。请重新选择该文件。`,
  invalidVttEncoding: (name) => `无法读取 ${name}。请将 WebVTT 文件另存为 UTF-8 后重试。`,
  invalidBomEncoding: (name) => `无法按文件头标记的编码读取 ${name}。请另存为 UTF-8 后重试。`,
  unsupportedUtf32: (name) => `暂不支持 UTF-32 编码的 ${name}。请另存为 UTF-8 后重试。`,
  invalidSrtEncoding: (name) => `无法读取 ${name}。请在「SRT 文件编码」中选择它的编码后重新打开，或另存为 UTF-8。`,
  previousResults: (error) => `${error} 下方仍显示上一次检查的结果。`,
  videoLoading: "正在读取本地视频…",
  videoReady: "视频已就绪。点击检查结果里的时间码即可跳转。",
  demoVideoLoaded: "已加载两份字幕和一段 5 秒演示视频。",
  videoError: "无法播放这个视频。请换用当前浏览器能打开的 MP4 或 WebM。",
  videoRemoved: "已移除本地视频。",
  videoOutOfRange: (time) => `${time} 超出本地视频时长。`,
  videoAt: (time) => `视频已跳到 ${time}。`,
  seekLabel: (time) => `跳到视频的 ${time}`,
  local: "文件已在当前标签页读取。",
  cleared: "已清空检查器中的文件。",
  rechecked: "已按当前阈值重新检查。",
  ready: "下次检查将使用当前阈值。",
};

import { inspectTrack, cleanTrack, renderTrack, LIMIT } from "./cleaner.js";

export const MAX_FILES = 20;
export const MAX_TOTAL = 2 * LIMIT;
const encoder = new TextEncoder();

// One flat directory. Stable numeric prefixes keep names distinct even on
// case-insensitive file systems, and keep device names away from the start.
function basename(name, index) {
  const stem = name.replace(/\.(srt|vtt)$/i, "").normalize("NFKC")
    .replace(/[^\p{L}\p{N}\p{M} _-]+/gu, "-").replace(/^[ _-]+|[ _-]+$/gu, "");
  return String(index + 1).padStart(2, "0") + "-" + (Array.from(stem).slice(0, 54).join("") || "captions");
}

export function batchLimit(files) {
  if (files.length > MAX_FILES) return "many";
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL) return "total";
  return null;
}

export function prepareFile(file, index, bytes) {
  if (!/\.(vtt|srt)$/i.test(file.name)) throw new Error("extension");
  if (bytes.byteLength > LIMIT) throw new Error("size");
  let text;
  try {
    text = new TextDecoder("utf-8", {fatal: true}).decode(bytes);
  } catch {
    throw new Error("encoding");
  }
  const blocks = inspectTrack(text);
  const {cues, removed, spacers} = cleanTrack(blocks);
  const stem = basename(file.name, index);
  const entries = ["txt", "srt", "vtt"].map(fmt => ({
    name: stem + ".clean." + fmt, bytes: encoder.encode(renderTrack(cues, fmt)),
  }));
  const sourceLines = blocks.reduce((sum, block) => sum + block.lines.length, 0);
  return {stem, sourceLines, removed, spacers, entries};
}

// ZIP "store" method: no compression library, server or CDN. Input limits
// keep both sizes and offsets well within the classic ZIP format.
const crcTable = Uint32Array.from({length: 256}, (_, number) => {
  for (let i = 0; i < 8; i++) number = (number >>> 1) ^ (number & 1 ? 0xedb88320 : 0);
  return number;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const value of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ value) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

function header(length, signature) {
  const data = new DataView(new ArrayBuffer(length));
  data.setUint32(0, signature, true);
  return data;
}

export function batchZip(results) {
  if (!results.length || results.length > MAX_FILES) throw new RangeError("batch size");
  const local = [], central = [];
  let offset = 0, directorySize = 0, count = 0;
  for (const {entries} of results) {
    for (const {name, bytes} of entries) {
      const filename = encoder.encode(name);
      const file = header(30, 0x04034b50);
      file.setUint16(4, 20, true);
      file.setUint16(6, 0x0800, true); // UTF-8
      file.setUint16(12, 33, true); // 1980-01-01, no original timestamps
      file.setUint32(14, crc32(bytes), true);
      file.setUint32(18, bytes.length, true);
      file.setUint32(22, bytes.length, true);
      file.setUint16(26, filename.length, true);
      const directory = header(46, 0x02014b50);
      directory.setUint16(4, 20, true);
      new Uint8Array(directory.buffer, 6, 26).set(new Uint8Array(file.buffer, 4));
      directory.setUint32(42, offset, true);
      local.push(file, filename, bytes);
      central.push(directory, filename);
      offset += 30 + filename.length + bytes.length;
      directorySize += 46 + filename.length;
      count++;
    }
  }
  const end = header(22, 0x06054b50);
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...local, ...central, end], {type: "application/zip"});
}

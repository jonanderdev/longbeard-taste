// A picture's width and height from its first bytes (PNG, JPEG, WebP, GIF), or null.
import { closeSync, openSync, readSync, statSync } from "node:fs";

export function imageSize(file) {
  let fd;
  try {
    fd = openSync(file, "r");
    const b = Buffer.alloc(96 * 1024);
    const n = readSync(fd, b, 0, b.length, 0);
    return sizeOf(b.subarray(0, n));
  } catch { return null; } finally { if (fd !== undefined) closeSync(fd); }
}

export function sizeOf(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 10 && b.toString("latin1", 0, 3) === "GIF") return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  if (b.length > 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const kind = b.toString("latin1", 12, 16);
    if (kind === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    if (kind === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const v = b.readUInt32LE(21); return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff) }; }
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { i += m === 0xff ? 1 : 2; continue; }
      const len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + len;
    }
  }
  return null;
}

// Height over width, to four places: the shape a picture holds before it loads.
// Kept per file and its time, so a served library reads each picture's head once.
const known = new Map();
export function shapeOfFile(file) {
  let t;
  try { t = statSync(file).mtimeMs; } catch { return null; }
  const k = known.get(file);
  if (k && k.t === t) return k.q;
  const s = imageSize(file);
  const q = s && s.w && s.h ? Math.round((s.h / s.w) * 1e4) / 1e4 : null;
  known.set(file, { t, q });
  return q;
}

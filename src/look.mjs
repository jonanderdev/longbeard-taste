// A card's picture as an agent should look at it: whole, at full size, one card at a time. A long
// page (a live site's capture, a full-page pin) is cut top to bottom into slices of a screen or so
// each, so its small parts (a footer, a form, the nav) are seen at a size they can be read.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { cacheAt } from "./util.mjs";
import { dimensions, typeOf } from "./images.mjs";

const WIDTH = 1200; // wide enough to read a nav, small enough to send
const RATIO = 1.25; // each slice about a screen tall
const MAX = 8;
const hasFfmpeg = () => spawnSync("ffmpeg", ["-version"]).status === 0;

// buf: the picture. Returns [{ path, part: "1 of 3" }]; without ffmpeg, the picture as it is.
export function slicesOf(id, buf, { dir = cacheAt("look") } = {}) {
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) if (f.startsWith(`${id}-`)) rmSync(join(dir, f));
  const src = join(dir, `${id}-src`);
  writeFileSync(src, buf);
  const d = dimensions(buf) || {};
  if (!hasFfmpeg() || !d.width) return [{ path: src, part: "1 of 1", whole: true }];
  // Even sizes, set here, so the crop below always fits inside the scaled picture.
  const w = Math.min(WIDTH, d.width) & ~1;
  const h = Math.max(2, Math.round((d.height * w) / d.width / 2) * 2);
  const step = Math.round(w * RATIO);
  // A page up to 1.6 screens is one picture; longer, slices with a small overlap, at most MAX
  // (a very long page gets taller slices rather than losing its bottom).
  const n = h <= w * 1.6 ? 1 : Math.min(MAX, Math.ceil((h - step * 0.1) / (step * 0.9)));
  const sliceH = n === 1 ? h : Math.max(step, Math.ceil(h / n / 0.9));
  const out = [];
  for (let i = 0; i < n; i++) {
    const y = n === 1 ? 0 : Math.min(h - sliceH, Math.round(i * (h - sliceH) / (n - 1)));
    const file = join(dir, `${id}-${i + 1}.jpg`);
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-frames:v", "1", "-vf", `scale=${w}:${h},crop=${w}:${Math.min(sliceH, h)}:0:${Math.max(0, y)}`, "-q:v", "4", file]);
    if (r.status !== 0 || !existsSync(file)) return [{ path: src, part: "1 of 1", whole: true }];
    out.push({ path: file, part: `${i + 1} of ${n}`, top: Math.round((Math.max(0, y) / h) * 100) });
  }
  return out;
}

export const asImage = (s) => { const buf = readFileSync(s.path); return { mime: typeOf(buf)?.[1] || "image/jpeg", data: buf.toString("base64") }; };

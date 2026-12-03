#!/usr/bin/env node
// A made-up library for the browser tests and for trying the dashboard: made-up names, example
// addresses, small generated pictures of every shape (portrait, landscape, square, very tall
// pages, one with crops of its hero, gallery and footer and its phone view), clips, some To review, some Agent picked, some new, some starred.
//
//   node test/fixtures/library.mjs [dir]     default: the test config's library (cache/test/library)
//
// Pictures are drawn here (plain PNGs, no dependency); clips need ffmpeg, and are left out without it.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { derive } from "../../src/cards.mjs";
import { saveLibrary } from "../../src/library.mjs";

// ------------------------------------------------------------------ a PNG, drawn in blocks
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
// A ground, a band and a block: enough to tell pictures apart and see their shape.
export function png(w, h, [ground, band, block]) {
  const [g, b, k] = [ground, band, block].map(hex);
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < w; x++) {
      let c = g;
      if (y > h * 0.12 && y < h * 0.12 + Math.max(8, h * 0.04)) c = b;
      if (x > w * 0.1 && x < w * 0.55 && y > h * 0.3 && y < h * 0.3 + Math.min(w, h) * 0.4) c = k;
      raw.set(c, row + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// ------------------------------------------------------------------ the cards
const SHAPES = { portrait: [400, 500], landscape: [600, 400], square: [450, 450], tall: [360, 1800], wide: [640, 360], phone: [300, 600] };
const COLOURS = [["#e9e2d4", "#1f3b73", "#c8553d"], ["#1d1d1f", "#f2c14e", "#e9e9e9"], ["#2f6f4f", "#f4f1ea", "#0f0f0f"], ["#f4e9e1", "#d1495b", "#00798c"], ["#0e2a47", "#f6f6f2", "#e4572e"], ["#d9e4dd", "#264653", "#e9c46a"], ["#faf3dd", "#2a9d8f", "#e76f51"], ["#30343f", "#fafaff", "#89023e"]];
// [why, tags, shape, extra]
const LIBRARY = [
  ["calm serif hero over a warm photo", ["web-hero", "serif-display"], "landscape", { star: true, parts: ["hero", "nav"], site: "https://studio-one.example.com" }],
  ["poster with one huge numeral", ["poster", "big-type"], "portrait", { status: "inbox" }],
  ["square brand mark on a flat ground", ["logo-mark"], "square", {}],
  ["a long landing page, every section in one column", ["web-page"], "tall", { parts: ["hero", "nav", "footer", "gallery"], site: "https://long-page.example.org" }],
  ["looping type that slides in from the left", ["kinetic"], "portrait", { clip: true, star: true }],
  ["product turning slowly on a grey table", ["ui-motion"], "wide", { clip: true, status: "inbox" }],
  ["banking app screens, dark with lime numbers", ["app-screen"], "phone", { star: true }],
  ["print spread with a narrow column of text", ["print"], "landscape", {}],
  ["menu that fills the screen with big links", ["web-page"], "landscape", { parts: ["menu", "nav"], site: "https://menu-shop.example.net" }],
  ["poster in two colours, cut paper shapes", ["poster"], "portrait", { status: "inbox" }],
  ["footer with a giant wordmark", ["web-page"], "wide", { parts: ["footer"], site: "https://foot.example.com" }],
  ["gallery grid of shoes on white", ["web-page"], "square", { parts: ["gallery", "index"] }],
  ["packaging with a stamped label", ["packaging"], "portrait", {}],
  ["editorial article with a drop cap", ["web-page"], "tall", { parts: ["article"] }],
  ["three phones side by side, light ui", ["app-screen"], "landscape", {}],
  ["type specimen in four weights", ["type-specimen"], "square", { star: true }],
  ["illustrated map of a small town", ["illustration"], "landscape", {}],
  ["dashboard with soft cards and one chart", ["dashboard"], "wide", { parts: ["index"] }],
];
// Agent picked: live sites an agent found and put in, marked, each one click to keep or remove.
const PICKED = [
  ["a studio site with a slow scroll of cases", "landscape", { motion: true }],
  ["portfolio with one image per screen", "portrait", {}],
  ["shop front with a split hero", "wide", {}],
];
// To review: finds from a search, waiting to be liked.
const REVIEW = [
  ["a bakery site with hand-drawn type", "portrait"],
  ["a museum page with a black grid", "landscape"],
  ["a festival poster in neon", "portrait"],
  // Its thumbnail is someone else's: no local picture, its shape measured when it came in.
  ["a quiet hotel site in beige", "landscape", { remote: true }],
];
// Where the fixture's remote thumbnails live; the UI harness serves them.
export const REMOTE = "https://thumbs.example.org/";
export const remoteThumb = () => png(...SHAPES.landscape, COLOURS[3]);

const pad = (n) => String(n).padStart(4, "0");
const day = (i) => `2026-11-${String(28 - (i % 27)).padStart(2, "0")}`;

export function makeLibrary(dir, { clips = true } = {}) {
  rmSync(dir, { recursive: true, force: true });
  for (const d of ["cards", "pictures", "motion"]) mkdirSync(join(dir, d), { recursive: true });
  const cards = new Map();
  let n = 0;
  const picture = (id, shape, colours) => { const [w, h] = SHAPES[shape]; writeFileSync(join(dir, "pictures", `${id}.png`), png(w, h, colours)); return { w, h }; };
  const ffmpeg = clips && spawnSync("ffmpeg", ["-version"]).status === 0;
  const clip = (id, shape) => {
    if (!ffmpeg) return null;
    const [w, h] = SHAPES[shape].map((x) => Math.round(x / 4) * 2);
    const out = join(dir, "motion", `${id}.mp4`);
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `testsrc2=size=${w}x${h}:rate=12`, "-t", "2", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-an", out]);
    return r.status === 0 ? `${id}.mp4` : null;
  };
  const shapes = {};
  for (const [why, tags, shape, x] of LIBRARY) {
    const id = pad(++n);
    picture(id, shape, COLOURS[n % COLOURS.length]);
    shapes[id] = shape;
    const motion = x.clip ? clip(id, shape) : null;
    const c = {
      id, key: `fx${id}`.padEnd(12, "0"), status: x.status || "active",
      mine: { why, tags, categories: [], star: !!x.star, meta: "", ...(x.parts ? { parts: x.parts } : {}) },
      source: { pins: [], link: "", ...(x.site ? { site: x.site } : {}), ...(motion ? { motion } : {}) },
      dates: { added: day(n) },
    };
    cards.set(id, derive(c));
  }
  for (const [why, shape, x] of PICKED) {
    const id = pad(++n);
    picture(id, shape, COLOURS[n % COLOURS.length]);
    shapes[id] = shape;
    const motion = x.motion ? clip(id, shape) : null;
    const c = {
      id, key: `fx${id}`.padEnd(12, "0"), status: "active", mine: null,
      proposed: { board: { why, tags: ["web-page"], categories: [], by: "eye" } },
      source: { pins: [], link: "", site: `https://picked-${id}.example.com`, ...(motion ? { motion } : {}), picked: { from: "Example Gallery", link: `https://gallery.example.com/${id}`, signal: { type: "award" }, why: "matches the starred cards", run: "2026-11-30", date: "2026-11-30" } },
      dates: { added: day(n) },
    };
    cards.set(id, derive(c));
  }
  for (const [why, shape, x = {}] of REVIEW) {
    const id = pad(++n);
    const [w, h] = SHAPES[shape];
    const remote = x.remote ? { thumb: `${REMOTE}${id}.png`, q: Math.round((h / w) * 1e4) / 1e4 } : {};
    if (!x.remote) picture(id, shape, COLOURS[n % COLOURS.length]);
    shapes[id] = shape;
    const c = {
      id, key: `fx${id}`.padEnd(12, "0"), status: "review", mine: null,
      proposed: { board: { why, tags: [], categories: [], by: "search" } },
      source: { pins: [], link: `https://finds.example.org/${id}`, candidate: { title: why, from: "Example Finds", link: `https://finds.example.org/${id}`, site: `https://review-${id}.example.org`, why: "close to the starred heroes", kind: "site", project: "Sample project", ...remote } },
      dates: { added: day(n) },
    };
    cards.set(id, derive(c));
  }
  // A long page with a crop of its hero: the wall leads with the crop, at the crop's own shape.
  {
    const id = pad(++n);
    picture(id, "tall", COLOURS[n % COLOURS.length]);
    shapes[id] = "tall";
    writeFileSync(join(dir, "pictures", `${id}-hero.png`), png(...SHAPES.wide, COLOURS[(n + 3) % COLOURS.length]));
    // Its other parts, cropped too, and the page on a phone: the card page switches between them.
    writeFileSync(join(dir, "pictures", `${id}-gallery.png`), png(...SHAPES.square, COLOURS[(n + 4) % COLOURS.length]));
    writeFileSync(join(dir, "pictures", `${id}-footer.png`), png(640, 240, COLOURS[(n + 5) % COLOURS.length]));
    writeFileSync(join(dir, "pictures", `${id}-phone.png`), png(...SHAPES.phone, COLOURS[(n + 6) % COLOURS.length]));
    const c = {
      id, key: `fx${id}`.padEnd(12, "0"), status: "active",
      mine: { why: "a long page whose hero is cropped out", tags: ["web-page"], categories: [], star: false, meta: "", parts: ["hero", "footer", "gallery"] },
      source: { pins: [], link: "", site: "https://cropped.example.com", states: { hero: `${id}-hero.png`, gallery: `${id}-gallery.png`, footer: `${id}-footer.png`, phone: `${id}-phone.png` } },
      dates: { added: day(n) },
    };
    cards.set(id, derive(c));
  }
  saveLibrary({ dir, cards, state: { schema: 1, next: n + 1 } });
  return { dir, shapes, clips: !!ffmpeg, counts: { library: LIBRARY.length + PICKED.length + 1, review: REVIEW.length, picked: PICKED.length, new: LIBRARY.filter((x) => x[3].status === "inbox").length, starred: LIBRARY.filter((x) => x[3].star).length } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] || fileURLToPath(new URL("../../cache/test/library", import.meta.url)));
  const r = makeLibrary(dir);
  console.log(`wrote ${r.dir}: ${r.counts.library} in the library (${r.counts.picked} Agent picked), ${r.counts.review} to review${r.clips ? "" : " (no ffmpeg: no clips)"}`);
}

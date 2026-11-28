// What a card looks like, in words a filter can use, read from its measured profile (measure.mjs)
// and its picture's size: no AI, no guessing. The same words in the dashboard, find and export.
//   tone     light | dark
//   ground   the colour name of its background; accents: its loud colours, named the same way
//   shape    portrait | landscape | square | long (a full page)
//   density  airy | balanced | dense, from how much of it is empty
//   lead     pictures | type | mixed, from how much of it is picture
import { imageInfo } from "./images.mjs";

export const COLOURS = ["white", "cream", "grey", "black", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink", "brown"];
export const SWATCH = { white: "#ffffff", cream: "#f3ead6", grey: "#9a9a9a", black: "#111111", red: "#e0352b", orange: "#f08a24", yellow: "#f2cf2b", green: "#3a9a4a", teal: "#1f9e9a", blue: "#2f6fe0", purple: "#7d4ad6", pink: "#e66aa8", brown: "#7a5232" };
export const LOOKS = {
  tone: ["light", "dark"],
  shape: ["portrait", "landscape", "square", "long"],
  density: ["airy", "balanced", "dense"],
  lead: ["pictures", "type", "mixed"],
};

function hsl(hex) {
  const m = String(hex || "").match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

// A colour's name, the way a person would say it: neutrals by lightness, the rest by hue.
export function colourName(hex) {
  const c = hsl(hex);
  if (!c) return null;
  const { h, s, l } = c;
  if (l >= 0.93 && s < 0.5) return "white";
  if (l <= 0.12) return "black";
  if (s < 0.12) return l > 0.8 ? "white" : "grey";
  if (l > 0.82 && h >= 25 && h < 65) return "cream";
  if (h >= 15 && h < 45 && l < 0.45 && s < 0.75) return "brown";
  if (h < 15 || h >= 345) return "red";
  if (h < 42) return "orange";
  if (h < 68) return "yellow";
  if (h < 160) return "green";
  if (h < 195) return "teal";
  if (h < 255) return "blue";
  if (h < 290) return "purple";
  return "pink";
}

export function looksOf(c, { width = null, height = null } = {}) {
  const t = c.profile?.image?.traits;
  if (!t) return null;
  const out = {};
  if (t.tone) out.tone = t.tone === "dark" ? "dark" : "light";
  const ground = colourName(t.ground);
  if (ground) out.ground = ground;
  const accents = [...new Set((c.profile.image.loud || []).filter((x) => x.share >= 1).map((x) => colourName(x.colour)).filter((n) => n && n !== ground))];
  if (accents.length) out.accents = accents;
  if (width && height) {
    const r = height / width;
    out.shape = r > 2.2 ? "long" : r > 1.15 ? "portrait" : r < 0.87 ? "landscape" : "square";
  }
  const empty = Number(t.empty);
  if (Number.isFinite(empty)) out.density = empty >= 62 ? "airy" : empty < 35 ? "dense" : "balanced";
  const pics = Number(t.pictures);
  if (Number.isFinite(pics)) out.lead = pics >= 40 ? "pictures" : pics < 12 ? "type" : "mixed";
  return out;
}

// A card's picture size: its pin's, else its own picture's (dims, from images.mjs, when given).
export const sizeOf = (c, dims) => {
  const p = c.source?.pins?.find((x) => x.width && x.height);
  return p ? { width: p.width, height: p.height } : dims || {};
};

// Does it match a looks filter? Each key a word or a list (OR); keys together AND.
export function looksMatch(looks, f = {}) {
  const want = (k) => (Array.isArray(f[k]) ? f[k] : String(f[k] || "").split(",")).map((w) => w.trim()).filter(Boolean);
  for (const k of ["tone", "shape", "density", "lead", "ground"]) {
    const ws = want(k);
    if (ws.length && !ws.includes(looks?.[k])) return false;
  }
  const acc = want("accent");
  if (acc.length && !acc.some((w) => (looks?.accents || []).includes(w))) return false;
  const col = want("colour");
  if (col.length && !col.some((w) => looks?.ground === w || (looks?.accents || []).includes(w))) return false;
  return true;
}

// looksOf with the picture's size found: the pin's, else the card's own picture's header.
const seen = new WeakMap();
export function looksFor(c) {
  if (!c.profile) return null;
  if (!seen.has(c)) {
    let size = sizeOf(c);
    if (!size.width) {
      try { const i = imageInfo(c); size = { width: i.width, height: i.height }; } catch { size = {}; }
    }
    seen.set(c, looksOf(c, size));
  }
  return seen.get(c);
}

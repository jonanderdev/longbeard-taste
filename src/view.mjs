// What the dashboard reads: one light row per card, the vocabulary and the parts. The same
// shape is served by the local server and written into a published bundle.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { shapeOfFile } from "./imagesize.mjs";
import { fieldOf, partsOf, tagsOf, unsureOf } from "./cards.mjs";
import { looksFor, SWATCH } from "./looks.mjs";
import { isPick } from "./picks.mjs";
import { vocabulary } from "./tagline.mjs";
import { CATEGORIES, LAYOUTS, PARTS, TYPES } from "./vocab.mjs";

// Pinterest keeps a 236 px wide JPEG of every pin beside its original, whatever the original's type.
export const thumbOf = (url, size = "236x") => {
  const m = String(url || "").match(/^https:\/\/i\.pinimg\.com\/originals\/(.+)\.\w+$/);
  return m ? `https://i.pinimg.com/${size}/${m[1]}.jpg` : null;
};

// A source's signal in a few words: "award", "score 7.9 (design 8.1)", "214 likes".
export function signalText(s) {
  if (!s) return null;
  if (s.type === "award") return "award";
  if (s.type === "score") return s.score != null ? `score ${s.score}${s.design != null ? ` (design ${s.design})` : ""}` : "scored";
  if (s.type === "likes") return `${s.likes || 0} likes`;
  return s.type || null;
}

export function rowOf(c) {
  const pin = c.source?.pins?.find((p) => p.image_url) || null;
  const yours = !!c.mine?.tags?.length;
  // A candidate not brought in yet shows the thumbnail it was found with.
  const cand = c.source?.candidate && !c.source.candidate.in ? c.source.candidate : null;
  return {
    id: c.id,
    status: c.status,
    kind: c.kind?.value || null,
    format: c.about?.format || [],
    tags: tagsOf(c),
    parts: partsOf(c),
    parts_yours: !!c.mine?.parts,
    yours,
    why: c.mine?.why || c.proposed?.board?.why || "",
    cats: c.mine?.categories?.length ? c.mine.categories : c.proposed?.board?.categories || [],
    star: !!c.mine?.star,
    added: c.dates?.added || null,
    edited: c.dates?.edited || null,
    motion: !!c.motion,
    thumb: thumbOf(pin?.image_url) || cand?.thumb || cand?.image || null,
    big: thumbOf(pin?.image_url, "736x") || cand?.image || cand?.thumb || null,
    // A clip of the card's own, in the library's motion/ folder, plays in the grid and the detail;
    // else a GIF: its original (the sized copies are stills).
    anim: c.source?.motion ? `motion/${c.source.motion}` : [c.mine?.gif_url, pin?.image_url].find((u) => /\.gif($|\?)/i.test(u || "")) || null,
    link: pin?.url || c.source?.link || cand?.link || null,
    site: c.source?.site || cand?.site || null,
    projects: c.mine?.projects || [],
    looks: looksFor(c),
    layout: fieldOf(c, "layout"),
    face: fieldOf(c, "type"),
    fields_yours: !!(c.mine?.layout || c.mine?.type || c.mine?.move),
    move: fieldOf(c, "move"),
    unsure: unsureOf(c),
    // Agent picked, not yet looked at by the owner: where it came from, its signal, the agent's why.
    ...(isPick(c) ? { picked: { from: c.source.picked.from || null, signal: signalText(c.source.picked.signal), why: c.source.picked.why || null, link: c.source.picked.link || null } } : {}),
    // Part crops first (hero, gallery, footer…, in page order), then phone, menu open, scroll.
    // (Saved keys are sorted, so the order comes from crop_tops.)
    ...(c.source?.states ? { states: stateList(c.source) } : {}),
    ...(cand ? { found: { title: cand.title || null, from: cand.from || null, project: cand.project || null, why: cand.why || null } } : {}),
    w: pin?.width || null,
    h: pin?.height || null,
    // A find's thumbnail is someone else's: its shape, measured when it came in, holds its place.
    ...(!pin && cand?.q ? { q: cand.q } : {}),
  };
}

export function viewOf(library, { name = "library" } = {}) {
  const cards = [...library.cards.values()].filter((c) => c.status !== "removed" && !c.duplicate_of).sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true })).map(rowOf);
  if (library.dir) shapesOf(cards, join(library.dir, "pictures"));
  return { format: "taste-library", version: 1, name, made: new Date().toISOString(), cards, vocabulary: vocabulary(), parts: PARTS, categories: CATEGORIES, swatches: SWATCH, layouts: LAYOUTS, types: TYPES };
}

// The shape (height over width) of a card's own picture and of its states, from the files, so the
// page holds each picture's place before it loads. A pin's shape comes with the pin (w, h).
function shapesOf(cards, dir) {
  if (!existsSync(dir)) return;
  const files = new Map(readdirSync(dir).map((f) => [f.replace(/\.\w+$/, ""), f]));
  for (const r of cards) {
    if (!(r.w && r.h) && files.has(r.id)) { const q = shapeOfFile(join(dir, files.get(r.id))); if (q) r.q = q; }
    for (const st of r.states || []) if (!/\.mp4$/i.test(st.file)) { const q = shapeOfFile(join(dir, st.file)); if (q) st.q = q; }
  }
}

const LAST = ["phone", "menu", "entry", "scroll"];
// A card's states to show, in order: part crops top to bottom, then phone, menu open, entry, scroll.
export function stateList(src) {
  const st = src?.states || {}, tops = src?.crop_tops || {};
  const rank = (k) => (LAST.includes(k) ? 1000 + LAST.indexOf(k) : tops[k] ?? 500);
  return Object.keys(st).filter((k) => typeof st[k] === "string" && st[k]).sort((a, b) => rank(a) - rank(b)).map((k) => ({ k, file: st[k] }));
}

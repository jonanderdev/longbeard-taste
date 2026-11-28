#!/usr/bin/env node
// npm run export: a slice of the library as a folder a Long Beard project can use as it is, with no
// conversion and no re-measuring. Drop the folder in the project (e.g. .longbeard/design/moodboard).
//   npm run export -- --out ~/work/acme/.longbeard/design/moodboard [--kind site,app] [--part hero,nav]
//                     [--tag serif-display,split-screen] [--star] [--archived] [--root ~/work/acme] [--urls]
// Writes, into <out>:
//   profiles.json  { refs: { <id>: { shot, link, image, page, tags, about, note, taste } } }: each card's
//                  measured profile as measure.mjs wrote it, its tags in tag.mjs's vocabulary, the why
//                  as its note, and under `taste` its id, kind, parts, star, tags, categories and, for a
//                  live website, its address. Long Beard's tag.mjs and contact-sheet.mjs read it as their own.
//   board.md       one card per reference, grouped by kind (topic `site`, `poster`…), your why as
//                  `like`, its tags and measures as `measured`, its parts as `parts`:
//                  `moodboard.mjs board.md --out moodboard.html` makes the moodboard of it.
//   refs/<id>.<ext> the pictures, unless --urls.
// Shots are written relative to --root (the project's folder, where Long Beard runs) when given,
// else as absolute paths.
// --urls: a card measured from its pin's original gets that original's i.pinimg.com address as its
// shot, and no file is copied; this needs no cache/, so it works from a fresh clone and the folder
// is three text files that can be committed and linked to. Long Beard reads URL shots in its
// moodboard and board from jonanderdev/longbeard#91 (merged) on. Cards whose picture is only on the board are
// still copied from cache/ into refs/, or skipped if not cached.
// Filters combine with AND; a list inside one filter is OR. With no filter, the whole Library.
import { copyFileSync, mkdirSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { at, json, loadConfig, writeIfChanged } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { imageInfo, sourceOf } from "../src/images.mjs";
import { partsOf } from "../src/cards.mjs";
import { KINDS } from "../src/vocab.mjs";

const args = process.argv.slice(2);
const flag = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : "");
const list = (n) => flag(n).split(",").map((x) => x.trim()).filter(Boolean);
const out = flag("out");
if (!out) {
  console.error("usage: npm run export -- --out <dir> [--kind site,app] [--part hero,nav] [--tag word,word] [--star] [--archived] [--root <project>] [--urls]");
  process.exit(2);
}
const config = loadConfig();
const lib = loadLibrary(at(config.library || "library"));
const parts = list("part"), kinds = list("kind"), tags = list("tag");
const statuses = new Set(["active", "inbox", ...(args.includes("--archived") ? ["archived"] : [])]);
const urls = args.includes("--urls");
const root = flag("root") ? resolve(flag("root")) : null;
const dir = resolve(out);
const refs = {};
const cards = [];
const skipped = [];
let copied = 0;
for (const c of lib.cards.values()) {
  if (!statuses.has(c.status)) continue;
  if (parts.length && !parts.some((p) => partsOf(c).includes(p))) continue;
  if (kinds.length && !kinds.includes(c.kind?.value)) continue;
  const words = c.mine?.tags?.length ? c.mine.tags : c.proposed?.board?.tags || [];
  if (tags.length && !tags.some((t) => words.includes(t))) continue;
  if (args.includes("--star") && !c.mine?.star) continue;
  if (!c.profile?.image) {
    skipped.push(c.id);
    continue;
  }
  // The pin's original, only when that is the picture the card was measured from.
  const url = urls && sourceOf(c) === "pinterest" ? c.source.pins.find((p) => p.image_url)?.image_url : null;
  let shot = url;
  if (!shot) {
    const img = imageInfo(c);
    if (!img.path) {
      skipped.push(c.id);
      continue;
    }
    mkdirSync(join(dir, "refs"), { recursive: true });
    const to = join(dir, "refs", `${c.id}${extname(img.path)}`);
    copyFileSync(img.path, to);
    copied++;
    shot = root ? relative(root, to) : to;
  }
  cards.push(c);
  refs[c.id] = {
    ...c.profile,
    shot,
    link: c.source?.site || c.source?.link || c.profile.link || null,
    ...(c.proposed?.tags ? { tags: c.proposed.tags } : {}),
    ...(c.about ? { about: c.about } : {}),
    ...(c.mine?.why || c.proposed?.board?.why ? { note: c.mine?.why || c.proposed.board.why } : {}),
    taste: { id: c.id, kind: c.kind?.value || null, parts: partsOf(c), ...(c.source?.site ? { site: c.source.site } : {}), star: !!c.mine?.star, tags: words, categories: c.mine?.categories?.length ? c.mine.categories : c.proposed?.board?.categories || [] },
  };
}
// board.md, in Long Beard's card format, which moodboard.mjs reads, grouped by kind.
const oneLine = (t) => String(t || "").replace(/\s+/g, " ").trim();
const measured = (r) => {
  const t = r.image?.traits || {};
  const words = r.tags ? Object.values(r.tags).map((w) => [].concat(w).join("+")).filter((w) => w && w !== "none") : [];
  const n = (x) => Math.round(Number(x) || 0);
  return [...words, t.tone, `empty ${n(t.empty)}%`, `loud ${n(t.loud)}%`, `busy ${n(t.busy)}`].filter(Boolean).join(" · ");
};
const byId = new Map(cards.map((c) => [c.id, c]));
const kindOrder = (k) => (KINDS.includes(k) ? KINDS.indexOf(k) : KINDS.length);
const order = cards.slice().sort((a, b) => kindOrder(a.kind?.value) - kindOrder(b.kind?.value) || a.id.localeCompare(b.id, undefined, { numeric: true })).map((c) => [c.id, c.kind?.value || "other"]);
const groups = Object.entries(order.reduce((m, [, k]) => ((m[k] = (m[k] || 0) + 1), m), {}));
const boardCards = order.map(([id, topic]) => {
  const c = byId.get(id), r = refs[id];
  const link = r.link || c.source?.pins?.find((p) => p.url)?.url || "none";
  const like = oneLine(r.note);
  const tagWords = r.taste.tags.length ? r.taste.tags.join(" ") : "";
  return `### ${id}
- link: ${link}
- topic: ${topic}
- shot: ${r.shot}
- measured: ${measured(r)}
${tagWords ? `- pattern: ${oneLine(tagWords)}\n` : ""}${r.taste.parts.length ? `- parts: ${r.taste.parts.join(" ")}\n` : ""}${like ? `- like: ${like}\n` : ""}`;
});
const board = `Kinds: ${groups.map(([k, n]) => `${k} — ${n}`).join("; ")}\n\n${boardCards.join("\n")}`;

writeIfChanged(join(dir, "profiles.json"), json({ refs }));
writeIfChanged(join(dir, "board.md"), board);
console.log(`exported ${Object.keys(refs).length} references to ${dir} (profiles.json, board.md${copied ? `, refs/` : ""})${urls ? `: ${Object.keys(refs).length - copied} by URL, ${copied} copied to refs/` : ""}${skipped.length ? `; ${skipped.length} skipped with no measured picture in cache/ (npm run fetch): ${skipped.slice(0, 10).join(", ")}` : ""}`);

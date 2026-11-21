#!/usr/bin/env node
// npm run export: a slice of the library as a folder a Long Beard project can use as it is, with no
// conversion and no re-measuring. Drop the folder in the project (e.g. .longbeard/design/moodboard).
//   npm run export -- --out ~/work/acme/.longbeard/design/moodboard [--family F02,F05] [--kind site,app]
//                     [--tag serif-display,split-screen] [--star] [--archived] [--root ~/work/acme] [--urls]
// Writes, into <out>:
//   profiles.json  { refs: { <id>: { shot, link, image, page, tags, about, note, taste } } }: each card's
//                  measured profile as measure.mjs wrote it, its tags in tag.mjs's vocabulary, the why
//                  as its note, and under `taste` its id, family, kind, star, board tags and categories.
//                  Long Beard's tag.mjs, families.mjs and contact-sheet.mjs read it as one of their own.
//   families.json  your families as families.mjs writes them ({ families: [{ id, name, description,
//                  members }] }, members by id), so `families.mjs profiles.json --assign families.json`
//                  places a project's own new references among them.
//   board.md       one card per reference, grouped by your family (topic `F02 · Name`, the typical
//                  ones first, the Inbox last), your why as `like`, its tags and measures as `measured`:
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

const args = process.argv.slice(2);
const flag = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : "");
const list = (n) => flag(n).split(",").map((x) => x.trim()).filter(Boolean);
const out = flag("out");
if (!out) {
  console.error("usage: npm run export -- --out <dir> [--family F02,F05] [--kind site,app] [--tag word,word] [--star] [--archived] [--root <project>] [--urls]");
  process.exit(2);
}
const config = loadConfig();
const lib = loadLibrary(at(config.library || "library"));
const fams = list("family"), kinds = list("kind"), tags = list("tag");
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
  if (fams.length && !fams.includes(c.family?.id)) continue;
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
    link: c.source?.link || c.profile.link || null,
    ...(c.proposed?.tags ? { tags: c.proposed.tags } : {}),
    ...(c.about ? { about: c.about } : {}),
    ...(c.mine?.why || c.proposed?.board?.why ? { note: c.mine?.why || c.proposed.board.why } : {}),
    taste: { id: c.id, family: c.family?.id || null, family_name: lib.families.families?.[c.family?.id]?.name || "", kind: c.kind?.value || null, star: !!c.mine?.star, tags: words, categories: c.mine?.categories?.length ? c.mine.categories : c.proposed?.board?.categories || [] },
  };
}
const famInfo = lib.families.families || {};
const famOf = (c) => (c.family?.id && famInfo[c.family.id] ? c.family.id : null);
const famIds = [...new Set(cards.map(famOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

// families.json: only the members exported, the typical ones first.
const typicalFirst = (id, ids) => {
  const typ = (famInfo[id].typical || []).filter((x) => ids.includes(x));
  return [...typ, ...ids.filter((x) => !typ.includes(x))];
};
const families = famIds.map((id) => {
  const f = famInfo[id];
  const members = typicalFirst(id, cards.filter((c) => famOf(c) === id).map((c) => c.id));
  return { id, name: f.name || "", description: f.description || "", size: members.length, members };
});

// board.md, in families.mjs's card format, which moodboard.mjs reads.
const oneLine = (t) => String(t || "").replace(/\s+/g, " ").trim();
const measured = (r) => {
  const t = r.image?.traits || {};
  const words = r.tags ? Object.values(r.tags).map((w) => [].concat(w).join("+")).filter((w) => w && w !== "none") : [];
  const n = (x) => Math.round(Number(x) || 0);
  return [...words, t.tone, `empty ${n(t.empty)}%`, `loud ${n(t.loud)}%`, `busy ${n(t.busy)}`].filter(Boolean).join(" · ");
};
const byId = new Map(cards.map((c) => [c.id, c]));
const order = [...families.flatMap((f) => f.members.map((id) => [id, `${f.id} · ${f.name}`])), ...cards.filter((c) => !famOf(c)).map((c) => [c.id, "Inbox"])];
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
${tagWords ? `- pattern: ${oneLine(tagWords)}\n` : ""}${like ? `- like: ${like}\n` : ""}`;
});
const board = `Families: ${families.map((f) => `${f.id} (${f.name}) — ${f.size}`).join("; ")}${order.some(([, t]) => t === "Inbox") ? `; Inbox — ${order.filter(([, t]) => t === "Inbox").length}` : ""}\n\n${boardCards.join("\n")}`;

writeIfChanged(join(dir, "profiles.json"), json({ refs }));
writeIfChanged(join(dir, "families.json"), json({ families }));
writeIfChanged(join(dir, "board.md"), board);
console.log(`exported ${Object.keys(refs).length} references in ${families.length} families to ${dir} (profiles.json, families.json, board.md${copied ? `, refs/` : ""})${urls ? `: ${Object.keys(refs).length - copied} by URL, ${copied} copied to refs/` : ""}${skipped.length ? `; ${skipped.length} skipped with no measured picture in cache/ (npm run fetch): ${skipped.slice(0, 10).join(", ")}` : ""}`);

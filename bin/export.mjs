#!/usr/bin/env node
// npm run export: a slice of the library as a Long Beard profiles.json, with its pictures, so a
// project that uses Long Beard starts from your references with no conversion and no re-measuring.
//   npm run export -- --out ~/work/acme/.longbeard/design/moodboard [--family F02,F05] [--kind site,app]
//                     [--tag serif-display,split-screen] [--star] [--archived] [--root ~/work/acme]
// Writes <out>/refs/<id>.<ext> and <out>/profiles.json: { refs: { <id>: { shot, link, image, page,
// tags, note, taste } } }. Each entry is the card's measured profile as measure.mjs wrote it, the
// tags in tag.mjs's vocabulary (from your board words), the why as its note, and under `taste` the
// card's own id, family, kind, star and board tags. Long Beard's tag.mjs, families.mjs and
// contact-sheet.mjs read it as one of their own. Shots are written relative to --root (the
// project's folder, where Long Beard runs) when given, else as absolute paths.
// Filters combine with AND; a list inside one filter is OR. With no filter, the whole Library.
import { copyFileSync, mkdirSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { at, json, loadConfig, writeIfChanged } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { imageInfo } from "../src/images.mjs";

const args = process.argv.slice(2);
const flag = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : "");
const list = (n) => flag(n).split(",").map((x) => x.trim()).filter(Boolean);
const out = flag("out");
if (!out) {
  console.error("usage: npm run export -- --out <dir> [--family F02,F05] [--kind site,app] [--tag word,word] [--star] [--archived] [--root <project>]");
  process.exit(2);
}
const config = loadConfig();
const lib = loadLibrary(at(config.library || "library"));
const fams = list("family"), kinds = list("kind"), tags = list("tag");
const statuses = new Set(["active", "inbox", ...(args.includes("--archived") ? ["archived"] : [])]);
const root = flag("root") ? resolve(flag("root")) : null;
const dir = resolve(out);
mkdirSync(join(dir, "refs"), { recursive: true });
const refs = {};
const skipped = [];
for (const c of lib.cards.values()) {
  if (!statuses.has(c.status)) continue;
  if (fams.length && !fams.includes(c.family?.id)) continue;
  if (kinds.length && !kinds.includes(c.kind?.value)) continue;
  const words = c.mine?.tags?.length ? c.mine.tags : c.proposed?.board?.tags || [];
  if (tags.length && !tags.some((t) => words.includes(t))) continue;
  if (args.includes("--star") && !c.mine?.star) continue;
  const img = imageInfo(c);
  if (!c.profile?.image || !img.path) {
    skipped.push(c.id);
    continue;
  }
  const to = join(dir, "refs", `${c.id}${extname(img.path)}`);
  copyFileSync(img.path, to);
  refs[c.id] = {
    ...c.profile,
    shot: root ? relative(root, to) : to,
    link: c.source?.link || c.profile.link || null,
    ...(c.proposed?.tags ? { tags: c.proposed.tags } : {}),
    ...(c.about ? { about: c.about } : {}),
    ...(c.mine?.why || c.proposed?.board?.why ? { note: c.mine?.why || c.proposed.board.why } : {}),
    taste: { id: c.id, family: c.family?.id || null, family_name: lib.families.families?.[c.family?.id]?.name || "", kind: c.kind?.value || null, star: !!c.mine?.star, tags: words, categories: c.mine?.categories?.length ? c.mine.categories : c.proposed?.board?.categories || [] },
  };
}
writeIfChanged(join(dir, "profiles.json"), json({ refs }));
console.log(`exported ${Object.keys(refs).length} references to ${join(dir, "profiles.json")}${skipped.length ? `; ${skipped.length} skipped with no measured picture in cache/ (npm run fetch): ${skipped.slice(0, 10).join(", ")}` : ""}`);

#!/usr/bin/env node
// npm run tag: Long Beard's tag.mjs, for cards with no tags of yours. Tagging is looking, so
// it is done by an agent (or you) reading contact sheets:
//   npm run tag -- --sheets   contact sheets of the untagged cards → cache/tag/sheets/
//   npm run tag -- tags.tsv   merge the rows written from them (tag.mjs checks every word)
// The tags land in each card's proposed.eye (the JSON owns proposals); your own tags line on
// the board always wins when both are there.
import { at, json, readJson, writeIfChanged, cacheAt, loadConfig } from "../src/util.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { locate, run } from "../src/longbeard.mjs";

const lb = locate();
if (!lb.dir) {
  console.error(lb.why);
  process.exit(1);
}
const config = loadConfig();
const lib = loadLibrary(at(config.library || "library"));
const store = cacheAt("tag", "profiles.json");
const arg = process.argv[2];
const untagged = [...lib.cards.values()].filter((c) => c.status !== "removed" && c.profile?.image && !c.mine?.tags?.length);
if (arg === "--sheets") {
  const refs = Object.fromEntries(untagged.filter((c) => !c.proposed?.eye).map((c) => [c.id, { ...c.profile }]));
  writeIfChanged(store, json({ refs }));
  const r = run(lb, "tag", [store, "--sheets", cacheAt("tag", "sheets")], { cwd: at() });
  process.stdout.write(r.stdout + r.stderr);
  process.exit(r.status ?? 1);
}
if (!arg) {
  console.error("usage: npm run tag -- --sheets | npm run tag -- tags.tsv");
  process.exit(2);
}
const r = run(lb, "tag", [store, arg], { cwd: at() });
process.stdout.write(r.stdout + r.stderr);
if (r.status !== 0) process.exit(r.status ?? 1);
let n = 0;
for (const [id, p] of Object.entries(readJson(store).refs)) {
  const c = lib.cards.get(id);
  if (!c || !p.tags) continue;
  c.proposed = { ...(c.proposed || {}), eye: p.tags, ...(p.note ? { note: p.note } : {}) };
  n++;
}
saveLibrary(lib);
console.log(`${n} cards have tags proposed by eye. They count in families from the next npm run sync.`);

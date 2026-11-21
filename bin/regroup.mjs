#!/usr/bin/env node
// npm run regroup: sort every measured Library card again (Long Beard's families.mjs), as a
// proposal. Never part of a normal sync. It writes library/proposals/regroup.json and prints
// each proposed family; nothing else changes.
// npm run regroup -- --apply: take the proposal. Families keep their ids (and your names)
// where most of their members stay together. Every Library card gets its proposed family,
// and the outbox gets a section per family and the moves into them, from wherever each card
// is now: the one time the sync moves cards out of sections that are not family sections.
// Apply the outbox on the test page first (CLAUDE.md).
import { existsSync } from "node:fs";
import { at, loadEnv, readJson, today, writeJson, cacheAt, loadConfig } from "../src/util.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { locate } from "../src/longbeard.mjs";
import { regroup, refreshFamilies } from "../src/families.mjs";

loadEnv();
const config = loadConfig();
const apply = process.argv.includes("--apply");
const lib = loadLibrary(at(config.library || "library"));
const path = at(config.library || "library", "proposals", "regroup.json");
const prefix = config.figma.family_prefix;

if (!apply) {
  const lb = locate();
  if (!lb.dir) {
    console.error(lb.why);
    process.exit(1);
  }
  const p = regroup(lib.cards, lib.families, lb, { ...config.families, prefix });
  if (p.error) {
    console.error(p.error);
    process.exit(1);
  }
  writeJson(path, { ...p, made: today() });
  console.log(p.summary);
  for (const g of p.groups) console.log(`${g.id}${g.keeps ? ` (keeps ${g.keeps})` : " new"}  ${String(g.size).padStart(4)}${g.small ? " small" : ""}  ${Object.values(g.ranges?.tags || {}).join(" · ")} | ${g.ranges?.tone || ""} · empty ${g.ranges?.empty || ""}  typical: ${g.typical.join(", ")}`);
  console.log(`strays ${p.strays.length}${p.strays.length ? `: ${p.strays.slice(0, 20).join(", ")}${p.strays.length > 20 ? " …" : ""}` : ""}`);
  if (p.placed_that_would_move) console.log(`${p.placed_that_would_move} cards you placed in a family would move`);
  console.log(`\nproposal: library/proposals/regroup.json. Look at it (and the families' typical cards), then: npm run regroup -- --apply`);
  process.exit(0);
}

if (!existsSync(path)) {
  console.error("no proposal: run npm run regroup first");
  process.exit(1);
}
const p = readJson(path);
const board = readJson(cacheAt("board.json"));
const pages = readJson(cacheAt("pages.json"));
const date = today();
for (const g of p.groups) {
  const f = (lib.families.families[g.id] ||= { name: "", description: "", created: date });
  Object.assign(f, { by: "regroup", typical: g.typical });
  delete f.proposed;
  for (const id of g.members) {
    const c = lib.cards.get(id);
    if (c) c.family = { id: g.id, status: c.family?.id === g.id && c.family.status === "placed" ? "placed" : "proposed", by: "regroup", confidence: null, since: date };
  }
}
for (const id of p.strays) {
  const c = lib.cards.get(id);
  if (c && c.family?.status !== "placed") c.family = { id: null, status: "stray", by: "regroup", since: date };
}
for (const [id, f] of Object.entries(lib.families.families)) if (!p.groups.some((g) => g.id === id) && !board.sections.some((s) => s.name.startsWith(`${id} · `))) delete lib.families.families[id];
refreshFamilies(lib.families, lib.cards, board, { prefix });

// The moves are not written here: each card is given where it goes (move_to), and every npm run
// sync asks for that move until the card is there. Archive cards come to the Library this way,
// keeping was_archived in the JSON. Strays go to the Inbox, for you to place.
let marked = 0;
const send = (c, to) => {
  if (!c || c.status === "removed" || c.duplicate_of) return;
  if (c.status === "archived") c.was_archived = true;
  if (!c.figma?.node_id) {
    if (c.family?.id) c.family.approved = true;
    marked++;
    return;
  }
  const here = to.endsWith(" ·") ? String(c.figma.section || "").startsWith(`${to} `) : c.figma.section === to;
  if (!here) (c.move_to = to), marked++;
  if (c.family) delete c.family.migrate;
};
for (const g of p.groups) for (const id of g.members) send(lib.cards.get(id), `${g.id} ·`);
for (const id of p.strays) send(lib.cards.get(id), config.figma.inbox);
saveLibrary(lib);
console.log(`applied: ${p.groups.length} families; ${marked} cards to move or make in their family's section (strays to the Inbox). Next: npm run sync, then apply the outbox.`);

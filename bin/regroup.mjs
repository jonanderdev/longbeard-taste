#!/usr/bin/env node
// npm run regroup: sort every measured Library card again (Long Beard's families.mjs), as a
// proposal. Never part of a normal sync. It writes library/proposals/regroup.json and prints
// each proposed family; nothing else changes.
// npm run regroup -- --apply: take the proposal. Families keep their ids (and your names)
// where most of their members stay together, and every card gets its proposed family, except
// cards you placed yourself (status placed: on the old board, or in the dashboard), which stay.
import { existsSync } from "node:fs";
import { at, loadEnv, readJson, today, writeJson, loadConfig } from "../src/util.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { locate } from "../src/longbeard.mjs";
import { regroup, refreshFamilies } from "../src/families.mjs";

loadEnv();
const config = loadConfig();
const apply = process.argv.includes("--apply");
const lib = loadLibrary(at(config.library || "library"));
const path = at(config.library || "library", "proposals", "regroup.json");
const prefix = config.families.prefix || "F";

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
const date = today();
let moved = 0;
for (const g of p.groups) {
  const f = (lib.families.families[g.id] ||= { name: "", description: "", created: date });
  Object.assign(f, { by: "regroup", typical: g.typical });
  delete f.proposed;
  for (const id of g.members) {
    const c = lib.cards.get(id);
    if (!c || c.status === "removed" || c.family?.status === "placed") continue;
    if (c.family?.id !== g.id) moved++;
    c.family = { id: g.id, status: "proposed", by: "regroup", confidence: null, since: date };
  }
}
for (const id of p.strays) {
  const c = lib.cards.get(id);
  if (c && c.family?.status !== "placed") c.family = { id: null, status: "stray", by: "regroup", since: date };
}
for (const id of Object.keys(lib.families.families)) if (!p.groups.some((g) => g.id === id) && !lib.families.families[id].name) delete lib.families.families[id];
refreshFamilies(lib.families, lib.cards);
saveLibrary(lib);
console.log(`applied: ${p.groups.length} families; ${moved} cards changed family, ${p.strays.length} with none. Cards you placed yourself were left where they are.`);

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
import { batches, writeOutbox } from "../src/outbox.mjs";

loadEnv();
const config = loadConfig();
const apply = process.argv.includes("--apply");
const lib = loadLibrary(at(config.library || "library"));
const path = at("library", "proposals", "regroup.json");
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

// The moves: each Library card into its family's section, from wherever it is.
const observed = new Map(board.cards.map((o) => [o.node_id, o]));
const ops = [];
for (const g of p.groups) {
  const page = Object.keys(config.figma.pages).find((k) => config.figma.pages[k] === "active");
  if (!board.sections.some((s) => s.name.startsWith(`${g.id} · `))) ops.push({ page, t: "sec", fam: g.id, name: lib.families.families[g.id].name || "", desc: lib.families.families[g.id].description || "" });
  for (const id of g.members) {
    const o = observed.get(lib.cards.get(id)?.figma?.node_id);
    if (o && !o.section?.startsWith(`${g.id} · `)) ops.push({ page: o.page, t: "mv", n: o.node_id, to: `${g.id} ·`, from: [o.section] });
  }
}
const list = batches(ops, pages);
writeOutbox(cacheAt("outbox"), list, []);
saveLibrary(lib);
console.log(`applied: ${p.groups.length} families, ${ops.filter((o) => o.t === "mv").length} moves and ${ops.filter((o) => o.t === "sec").length} new sections in cache/outbox/ (${list.length} batches). Run them on the test page first. Then npm run sync.`);

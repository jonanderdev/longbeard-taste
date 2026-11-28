#!/usr/bin/env node
// npm run sync: bring new pins into the library. The library JSON is the only place your
// references live; you edit them in the dashboard (npm run dashboard).
//   1. read the Pinterest export: a picture on no card becomes a new card in New (status inbox)
//   2. fetch the originals of what needs measuring, measure them (Long Beard's measure.mjs)
//   3. propose a family for each new card (families.mjs --assign), seeds for new families
//   4. write library/*.json and print what happened
// Flags: --no-fetch  --no-measure  --quiet
import { existsSync } from "node:fs";
import { at, json, loadEnv, today, loadConfig } from "../src/util.mjs";
import { loadPins } from "../src/pinterest.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { addPins, tagsOf } from "../src/cards.mjs";
import { locate } from "../src/longbeard.mjs";
import { fetchPinImages, sourceOf } from "../src/images.mjs";
import { measureCards, needsMeasure } from "../src/measure.mjs";
import { assignNew, refreshFamilies } from "../src/families.mjs";

loadEnv();
const args = new Set(process.argv.slice(2));
const config = loadConfig();
const log = args.has("--quiet") ? () => {} : (s) => console.error(s);
const could_not = [];
const now = new Date();
const date = today(now);
const prefix = config.families.prefix || "F";

const pinsPath = at(config.pinterest);
const pins = loadPins(pinsPath);
if (!existsSync(pinsPath)) could_not.push(`no Pinterest export at ${config.pinterest}: no new pins were looked for`);
for (const p of pins.problems) could_not.push(p);

const library = loadLibrary(at(config.library || "library"));
const before = new Map([...library.cards].map(([id, c]) => [id, json(c)]));
const { cards, changes, state } = addPins({ library, pins, now });
library.cards = cards;
library.state = state;

const lb = locate();
if (!lb.dir) could_not.push(lb.why);
const all = [...cards.values()];
let fetched = null, measured = null;
if (!args.has("--no-fetch")) {
  const want = all.filter((c) => c.status !== "removed" && needsMeasure(c) && sourceOf(c) === "pinterest");
  fetched = await fetchPinImages(want.map((c) => ({ id: c.id, key: c.key, pins: c.source.pins })), { log });
  for (const f of fetched.failed) could_not.push(`picture ${f}`);
}
if (lb.dir && !args.has("--no-measure")) {
  measured = measureCards(all, lb, { now, log });
  for (const f of measured.failed) could_not.push(`measure ${f}`);
  if (measured.missing.length) could_not.push(`${measured.missing.length} cards have no picture in cache/ to measure (${measured.missing.slice(0, 8).join(", ")}${measured.missing.length > 8 ? " …" : ""})`);
}

let fam = { assigned: 0, seeds: [], strays: 0, skipped: null };
if (lb.dir) fam = assignNew(cards, library.families, lb, { ...config.families, prefix, date });
if (fam.skipped) could_not.push(fam.skipped);
refreshFamilies(library.families, cards);
library.families.spread = config.families.spread;

const written = saveLibrary(library);
const touched = [...cards.keys()].filter((id) => before.get(id) !== json(cards.get(id)));
const live = all.filter((c) => c.status !== "removed");
const untagged = live.filter((c) => !tagsOf(c).length).length;
const waiting = live.filter((c) => c.status === "inbox").length;

const lines = [
  `new pins ${changes.new_pins.length}${changes.new_pins.length ? `: ${changes.new_pins.slice(0, 20).join(", ")}${changes.new_pins.length > 20 ? " …" : ""}` : ""}`,
  ...(changes.linked.length ? [`linked to their pin ${changes.linked.length}`] : []),
  ...(changes.pin_gone.length ? [`pin no longer in the export ${changes.pin_gone.length} (the card stays): ${changes.pin_gone.slice(0, 12).join(", ")}`] : []),
  ...(fetched ? [`pictures fetched ${fetched.fetched} of ${fetched.wanted}`] : []),
  ...(measured ? [`measured ${measured.measured}`] : []),
  `families: ${fam.assigned} proposed, ${fam.seeds.length} new${fam.seeds.length ? ` (${fam.seeds.map((s) => `${s.id}: ${s.size}`).join(", ")})` : ""}, ${fam.strays} with none`,
  `untagged ${untagged}${untagged ? ": npm run tag-board -- --sheets, then tag them by eye" : ""}`,
  `waiting in New ${waiting}${waiting ? ": keep or drop them in the dashboard" : ""}`,
  `library: ${touched.length} cards changed, files written: ${written.length}`,
  ...(could_not.length ? ["could not:", ...could_not.map((x) => `  - ${x}`)] : []),
];
console.log(lines.join("\n"));

#!/usr/bin/env node
// npm run sync: one pass that brings library/ and the board into line.
//   1. read the board (REST, or --snapshot) and the Pinterest export
//   2. find what is new, changed, moved or removed since the last run
//   3. fetch the originals of what needs measuring, measure them (Long Beard's measure.mjs)
//   4. propose a family for each new card (families.mjs --assign), seeds for new families
//   5. write library/*.json
//   6. write what the board still needs into cache/outbox/ (captions, records, new cards in
//      the Inbox, and with --place the moves out of the Inbox), for use_figma to apply
//   7. print the report
// Flags: --place  --snapshot  --no-fetch  --no-measure  --quiet
import { existsSync } from "node:fs";
import { at, loadEnv, readJson, today, writeIfChanged, json, cacheAt, loadConfig } from "../src/util.mjs";
import { loadPins } from "../src/pinterest.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { reconcile } from "../src/reconcile.mjs";
import { client, RateLimited } from "../src/figma-rest.mjs";
import { readRest, readSnapshot, saveBoard } from "../src/read.mjs";
import { locate, run } from "../src/longbeard.mjs";
import { fetchPinImages, fetchSheets, imageInfo, matchByPicture, sourceOf } from "../src/images.mjs";
import { measureCards, needsMeasure } from "../src/measure.mjs";
import { assignNew, refreshFamilies } from "../src/families.mjs";
import { plan } from "../src/desired.mjs";
import { batches, writeOutbox } from "../src/outbox.mjs";
import { report } from "../src/report.mjs";

loadEnv();
const args = new Set(process.argv.slice(2));
const config = loadConfig();
const log = args.has("--quiet") ? () => {} : (s) => console.error(s);
const notes = { could_not: [], not_checked: [] };
const now = new Date();
const date = today(now);

// ------------------------------------------------------------------ 1. read
let board, pages, readInfo;
try {
  if (args.has("--snapshot")) {
    const r = readSnapshot();
    ({ board, pages } = r);
    readInfo = `snapshot (${board.cards.length} cards)`;
    for (const i of r.incomplete) notes.could_not.push(`snapshot incomplete: ${i}; cards not in it would read as removed, so nothing was written`);
    if (r.incomplete.length) {
      console.log(report({ notes, readInfo, stopped: true }));
      process.exit(1);
    }
    notes.not_checked.push("read from an MCP snapshot, not the REST API: the board may have changed since it was taken");
  } else {
    if (!process.env.FIGMA_TOKEN) {
      console.error("FIGMA_TOKEN is not set. Put it in .env (see .env.example), or read the board through the Figma MCP: npm run sync -- --snapshot (CLAUDE.md).");
      process.exit(2);
    }
    const rest = client({ perMinute: { 1: config.rest.tier1_per_minute, 2: config.rest.tier2_per_minute }, log });
    const r = await readRest(rest, config, { log });
    ({ board, pages } = r);
    readInfo = `REST, file version ${board.version}: ${r.sections} sections, ${r.fromCache} from an earlier run of this version, ${r.calls} requests`;
    globalThis.__rest = rest;
  }
} catch (e) {
  if (e instanceof RateLimited) {
    console.log(report({ notes: { could_not: [`${e.message}. Read ${e.progress?.read ?? "?"} of ${e.progress?.of ?? "?"} sections; they are kept, and the next run continues from there if the file is unchanged`], not_checked: [] }, readInfo: "REST, stopped by a rate limit", stopped: true }));
    process.exit(75);
  }
  throw e;
}
saveBoard(board);
writeIfChanged(cacheAt("pages.json"), json(pages));

const pinsPath = at(config.pinterest);
const pins = loadPins(pinsPath);
if (!existsSync(pinsPath)) notes.could_not.push(`no Pinterest export at ${config.pinterest}: no new pins were looked for`);
for (const p of pins.problems) notes.could_not.push(p);

// ------------------------------------------------------------------ 2. diff
const library = loadLibrary(at(config.library || "library"));
// Before anything is called new: cards with no key in their name are matched to a pin by their
// picture, or every pin added by hand would come back as a second card in the Inbox.
let byPicture = 0;
{
  const known = new Set([...board.cards.map((o) => o.key), ...[...library.cards.values()].map((c) => c.key)].filter(Boolean));
  const keyless = board.cards.filter((o) => !o.key && o.image?.hash && !library.cards.get(o.record?.id)?.key);
  for (const o of board.cards) if (!o.key && library.cards.get(o.record?.id)?.key) o.key = library.cards.get(o.record.id).key;
  if (keyless.length && !args.has("--no-fetch")) {
    const open = [...pins.byKey].filter(([k]) => !known.has(k)).map(([key, list]) => ({ key, pins: list }));
    const f = await fetchPinImages(open, { log });
    for (const x of f.failed) notes.could_not.push(`picture ${x}`);
    byPicture = matchByPicture(board.cards, open.map((o) => o.key));
  }
  const still = board.cards.filter((o) => !o.key).length;
  if (still) notes.could_not.push(`${still} cards have no image key and match no pin by their picture: kept, without a pin${args.has("--no-fetch") ? " (--no-fetch: not looked for)" : ""}`);
}
const before = new Map([...library.cards].map(([id, c]) => [id, JSON.stringify(c)]));
const { cards, changes, state } = reconcile({ library, board, pins, now, config });
// A run that would remove many cards at once is more likely a misread than a clear-out: nothing is
// marked removed, the cards are named, and --allow-removals confirms it.
const maxRemovals = config.max_removals ?? 10;
if (changes.removed.length > maxRemovals && !args.has("--allow-removals")) {
  for (const id of changes.removed) {
    const c = cards.get(id);
    const was = library.cards.get(id);
    if (was) cards.set(id, JSON.parse(JSON.stringify(was)));
    else if (c) c.status = "active";
  }
  notes.could_not.push(`${changes.removed.length} cards are missing from the board (${changes.removed.slice(0, 12).join(", ")}${changes.removed.length > 12 ? " …" : ""}): not marked removed. Check Figma; if you did delete them, run again with --allow-removals`);
  changes.removed = [];
}
library.cards = cards;
library.state = state;

// ------------------------------------------------------------------ 3. pictures and measurements
const lb = locate();
if (!lb.dir) notes.could_not.push(lb.why);
const all = [...cards.values()];
let fetched = null, sheets = null, measured = null;
if (!args.has("--no-fetch")) {
  const wantPictures = all.filter((c) => needsMeasure(c) || (c.status === "inbox" && !c.figma));
  fetched = await fetchPinImages(wantPictures.filter((c) => sourceOf(c) === "pinterest").map((c) => ({ id: c.id, key: c.key, pins: c.source.pins })), { log });
  for (const f of fetched.failed) notes.could_not.push(`picture ${f}`);
  const fromBoard = wantPictures.filter((c) => sourceOf(c) === "figma");
  if (fromBoard.length && globalThis.__rest && lb.dir) {
    sheets = await fetchSheets(fromBoard, globalThis.__rest, config.figma.file_key);
    for (const f of sheets.failed) notes.could_not.push(f);
    const list = sheets.cards.filter((c) => c.figma?.image_hash).map((c) => ({ name: c.id, hash: c.figma.image_hash, transform: c.figma.transform || [[1, 0, 0], [0, 1, 0]] }));
    if (list.length) {
      writeIfChanged(cacheAt("crops-in.json"), JSON.stringify(list));
      const r = run(lb, "crops", ["crops-in.json", "--sheets", "sheets", "--out", "crops"], { cwd: cacheAt() });
      for (const l of r.stderr.split("\n").filter((l) => /skipped /.test(l))) notes.could_not.push(l.replace(/^crops: /, "crop "));
    }
  } else if (fromBoard.length) notes.could_not.push(`${fromBoard.length} cards have no pin and are measured from the board's own picture, which needs the REST API${lb.dir ? "" : " and Long Beard"}: not measured`);
}
if (lb.dir && !args.has("--no-measure")) {
  measured = measureCards(all, lb, { now, log });
  for (const f of measured.failed) notes.could_not.push(`measure ${f}`);
  if (measured.missing.length) notes.could_not.push(`${measured.missing.length} cards have no picture in cache/ to measure (${measured.missing.slice(0, 8).join(", ")}${measured.missing.length > 8 ? " …" : ""})`);
}

// ------------------------------------------------------------------ 4. families
let fam = { assigned: 0, seeds: [], strays: 0, skipped: null };
if (lb.dir) fam = assignNew(cards, library.families, lb, { ...config.families, prefix: config.figma.family_prefix, date });
if (fam.skipped) notes.could_not.push(fam.skipped);
refreshFamilies(library.families, cards, board, { prefix: config.figma.family_prefix });
library.families.spread = config.families.spread;

// ------------------------------------------------------------------ 5. what the board still needs
const place = args.has("--place");
const p = plan({ cards, board, families: library.families, config, place, date, imageInfo, pages });
for (const b of p.blocked) notes.could_not.push(b);
const list = batches(p.ops, pages);
writeOutbox(cacheAt("outbox"), list, p.uploads);

// ------------------------------------------------------------------ 6. write, and say what happened
const written = saveLibrary(library);
const touched = [...cards.keys()].filter((id) => before.get(id) !== JSON.stringify(cards.get(id)));
notes.not_checked.push(
  "the pictures themselves: tags proposed from your board words and measurements, never by looking (npm run tag does the looking)",
  "whether a proposed family reads as one look: that is your eye on the board",
  "that the outbox was applied: the next sync reads the board and says what is still missing",
);
changes.by_picture = byPicture;
console.log(report({ readInfo, changes, fetched, sheets, measured, fam, plan: p, batches: list, written, touched, place, notes, cards, families: library.families }));

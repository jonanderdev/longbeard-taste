#!/usr/bin/env node
// npm run fetch: rebuild cache/ on a new laptop. Pins' originals from Pinterest's CDN (no
// token), and for cards with no pin, the board's own images (FIGMA_TOKEN) cut by crops.mjs.
import { at, loadEnv, readJson, writeIfChanged, cacheAt, loadConfig } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { fetchPinImages, fetchSheets, sourceOf } from "../src/images.mjs";
import { client } from "../src/figma-rest.mjs";
import { locate, run } from "../src/longbeard.mjs";

loadEnv();
const config = loadConfig();
const cards = [...loadLibrary(at(config.library || "library")).cards.values()].filter((c) => c.status !== "removed");
const pins = await fetchPinImages(cards.filter((c) => sourceOf(c) === "pinterest").map((c) => ({ id: c.id, key: c.key, pins: c.source.pins })), { log: console.error });
console.log(`pins' originals: ${pins.fetched} fetched, ${pins.wanted - pins.fetched} failed, ${cards.length - pins.wanted} already cached or without a pin`);
for (const f of pins.failed) console.log(`  - ${f}`);
const fromBoard = cards.filter((c) => sourceOf(c) === "figma");
if (!fromBoard.length) process.exit(pins.failed.length ? 1 : 0);
if (!process.env.FIGMA_TOKEN) {
  console.log(`${fromBoard.length} cards are only on the board: set FIGMA_TOKEN in .env to fetch their pictures`);
  process.exit(1);
}
const lb = locate();
if (!lb.dir) {
  console.log(lb.why);
  process.exit(1);
}
const rest = client({ perMinute: { 1: config.rest.tier1_per_minute, 2: config.rest.tier2_per_minute } });
const s = await fetchSheets(fromBoard, rest, config.figma.file_key);
const list = s.cards.map((c) => ({ name: c.id, hash: c.figma.image_hash, transform: c.figma.transform || [[1, 0, 0], [0, 1, 0]] }));
if (list.length) {
  writeIfChanged(cacheAt("crops-in.json"), JSON.stringify(list));
  const r = run(lb, "crops", ["crops-in.json", "--sheets", "sheets", "--out", "crops"], { cwd: cacheAt() });
  process.stdout.write(r.stderr);
}
console.log(`board pictures: ${s.sheets} sheets for ${s.cards.length} cards, ${s.failed.length} failed`);
for (const f of s.failed) console.log(`  - ${f}`);

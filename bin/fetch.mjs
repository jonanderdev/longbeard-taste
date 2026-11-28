#!/usr/bin/env node
// npm run fetch: rebuild cache/ on a new laptop: the pins' originals from Pinterest's CDN (no token).
// Cards with no pin keep their picture in library/pictures/, which is committed.
import { at, loadEnv, loadConfig } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { fetchPinImages, sourceOf } from "../src/images.mjs";

loadEnv();
const config = loadConfig();
const cards = [...loadLibrary(at(config.library || "library")).cards.values()].filter((c) => c.status !== "removed");
const pins = await fetchPinImages(cards.filter((c) => sourceOf(c) === "pinterest").map((c) => ({ id: c.id, key: c.key, pins: c.source.pins })), { log: console.error });
console.log(`pins' originals: ${pins.fetched} fetched, ${pins.wanted - pins.fetched} failed, ${cards.length - pins.wanted} already cached or without a pin`);
for (const f of pins.failed) console.log(`  - ${f}`);
process.exit(pins.failed.length ? 1 : 0);

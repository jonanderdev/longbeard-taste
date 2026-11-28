#!/usr/bin/env node
// npm run add -- <url> [<url> …] [--why "what it is for"]: live websites into the library.
// npm run add -- --from urls.txt: a list, one address per line, a why after a tab if you like
// (lines starting with # are skipped), as a search agent or you would write it. Each
// address is captured full page (Long Beard's capture.mjs, an installed Chrome) into
// library/pictures/<id>.jpg and becomes a card of kind site that opens the live site from the
// dashboard. An address already on a card is skipped. Then measured, like any new card.
import { existsSync, readFileSync } from "node:fs";
import { at, loadConfig, loadEnv } from "../src/util.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { addSites, listOf } from "../src/sites.mjs";
import { locate } from "../src/longbeard.mjs";
import { measureCards } from "../src/measure.mjs";

loadEnv();
const config = loadConfig();
const args = process.argv.slice(2);
const wi = args.indexOf("--why");
const why = wi === -1 ? "" : args.splice(wi, 2)[1] || "";
const fi = args.indexOf("--from");
const from = fi === -1 ? null : args.splice(fi, 2)[1];
if (from && !existsSync(from)) {
  console.error(`no file ${from}`);
  process.exit(2);
}
const list = [
  ...args.filter((a) => !a.startsWith("--")).map((url) => ({ url, why })),
  ...(from ? listOf(readFileSync(from, "utf8")) : []),
];
if (!list.length) {
  console.error('usage: npm run add -- <url> [<url> …] [--why "what it is for"] | npm run add -- --from urls.txt');
  process.exit(2);
}
const lib = loadLibrary(at(config.library || "library"));
const r = await addSites(lib, list, { log: (s) => console.error(s) });
const lb = locate();
if (lb.dir && r.added.length) measureCards(r.added.map((id) => lib.cards.get(id)), lb, { log: (s) => console.error(s) });
saveLibrary(lib);
for (const id of r.added) console.log(`added ${id}: ${lib.cards.get(id).source.site}`);
for (const k of r.known) console.log(`skipped ${k}`);
for (const f of r.failed) console.log(`could not add ${f}`);
if (r.added.length) console.log("Next: tag them by eye (npm run tag-board -- --sheets, and --parts --sheets), then commit library/.");
process.exit(r.failed.length ? 1 : 0);

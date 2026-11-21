#!/usr/bin/env node
// npm run migrate-tags: the one-off, approved rewrite of every card's tags line from the board's old
// dictionary into Long Beard's two-layer vocabulary (look: sorted on; about: for search). The only
// time the sync writes a line of yours.
//   npm run migrate-tags            dry run: how many lines change, a sample, words it could not map
//   npm run migrate-tags -- --apply write the rewrites into cache/outbox/; apply them right away
//                                    (CLAUDE.md), before the next npm run sync rewrites the outbox
// The mapping is migrations/board-tags-v2.json (edit it before applying). Each new line is written
// by Long Beard's own formatTagLine and read back with its parseTagLine, so a line means the same in
// every Long Beard project. Where Long Beard's tag.mjs tagged a card by eye (npm run tag), those look
// fields win; your old words keep every about field. A word the mapping does not know (a typo, a
// word you made up) stays on the line as you wrote it, and is listed. In Figma a line is rewritten
// only if it still reads exactly what the run read.
import { pathToFileURL } from "node:url";
import { at, cacheAt, json, loadConfig, readJson, writeIfChanged } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { locate } from "../src/longbeard.mjs";
import { batches, writeOutbox } from "../src/outbox.mjs";

const config = loadConfig();
const lb = locate();
if (!lb.dir) {
  console.error(lb.why);
  process.exit(1);
}
const tagMod = await import(pathToFileURL(lb.path("tag")).href);
if (typeof tagMod.parseTagLine !== "function" || typeof tagMod.formatTagLine !== "function" || !tagMod.ABOUT) {
  console.error("This Long Beard's tag.mjs has no two-layer vocabulary yet (ABOUT, parseTagLine, formatTagLine): waiting for that PR on #40. npm install once it is merged.");
  process.exit(1);
}
const { VOCABULARY, ABOUT, parseTagLine, formatTagLine } = tagMod;
const { map } = readJson(at("migrations", "board-tags-v2.json"));
const lib = loadLibrary(at(config.library || "library"));
const board = readJson(cacheAt("board.json"));
const pages = readJson(cacheAt("pages.json"));

// A mapping target must exist in Long Beard's vocabulary, or nothing is written.
const bad = [];
for (const [old, targets] of Object.entries(map))
  for (const t of targets) {
    const [field, word] = t.split(":");
    const words = VOCABULARY[field] || ABOUT[field];
    if (!words || !(word in words || (Array.isArray(words) && words.includes(word)))) bad.push(`${old} → ${t}`);
  }
if (bad.length) {
  console.error(`the mapping names words Long Beard does not have; fix migrations/board-tags-v2.json:\n  ${bad.join("\n  ")}`);
  process.exit(1);
}

const FORMATS = new Set(Object.entries(map).filter(([, t]) => t.some((x) => x.startsWith("format:"))).map(([w]) => w));
const ops = [];
const unknown = new Map();
const samples = [];
let same = 0;
for (const o of board.cards) {
  const c = lib.cards.get(o.record?.id) || [...lib.cards.values()].find((x) => x.figma?.node_id === o.node_id);
  const was = o.texts.tags;
  if (!c || !was) continue;
  const words = was.replace(/^tags:\s*/i, "").split(/[\s·]+/).filter(Boolean);
  const tags = {}, about = {}, keep = [];
  const add = (field, word) => {
    const into = field in VOCABULARY ? tags : about;
    (into[field] ||= []).includes(word) || into[field].push(word);
  };
  const otherFormat = words.some((w) => w !== "editorial" && FORMATS.has(w));
  for (const w of words) {
    if (w === "editorial" && otherFormat) add("mood", "editorial");
    else if (map[w]) for (const t of map[w]) add(...t.split(":"));
    else {
      // Already in the new vocabulary (a line migrated before, or typed in it): kept by its parsed field.
      const p = parseTagLine(w);
      const hit = [...Object.entries(p.tags || {}), ...Object.entries(p.about || {})];
      if (hit.length) for (const [f, ws] of hit) for (const x of ws) add(f, x);
      else keep.push(w), unknown.set(w, (unknown.get(w) || 0) + 1);
    }
  }
  // Long Beard's eye (tag.mjs) wins on the look fields it filled.
  for (const [f, ws] of Object.entries(c.proposed?.eye || {})) tags[f] = [...ws];
  const line = [formatTagLine({ tags, about }), ...keep].filter(Boolean).join("  ");
  const back = parseTagLine(line);
  if (back.ambiguous?.length) {
    console.error(`${c.id}: the new line reads back with ambiguous words (${back.ambiguous.join(", ")}): nothing written`);
    process.exit(1);
  }
  if (line.trim() === was.trim()) {
    same++;
    continue;
  }
  ops.push({ page: o.page, t: "tags", n: o.node_id, was, s: line });
  if (samples.length < 12 && samples.length * 100 < ops.length * 12) samples.push(`${c.id}\n    was: ${was}\n    now: ${line}`);
}
writeIfChanged(cacheAt("migrate-tags.json"), json({ ops }));
console.log(`${ops.length} tags lines change, ${same} already in the new vocabulary.`);
for (const s of samples) console.log(`  ${s}`);
if (unknown.size) console.log(`words not in the mapping, kept as written: ${[...unknown].map(([w, n]) => `${w} (${n})`).join(", ")}`);
if (!process.argv.includes("--apply")) {
  console.log("\ndry run. To write them: npm run migrate-tags -- --apply, then apply cache/outbox/ right away.");
  process.exit(0);
}
const list = batches(ops, pages);
writeOutbox(cacheAt("outbox"), list, []);
console.log(`\n${list.length} batches in cache/outbox/: apply them now (CLAUDE.md), then npm run sync.`);

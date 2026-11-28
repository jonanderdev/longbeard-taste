#!/usr/bin/env node
// npm run tag-board: the lines your cards have (why, tags, categories), proposed by looking,
// for cards that have none yet: new pins, or a card whose tags are empty. Words come from Long
// Beard's vocabulary (tagging.md), so a proposed card reads like one of yours. Looking is an agent's job (or yours):
//   npm run tag-board -- --sheets          contact sheets of the untagged → cache/tag-board/
//   npm run tag-board -- rows.tsv          check every word, then merge (all or nothing)
//   npm run tag-board -- --parts --sheets  contact sheets of web pages and app screens with no parts
//   npm run tag-board -- --parts rows.tsv  rows id<TAB>parts (space separated, or "none"), merged the same way
// A row: id<TAB>why<TAB>tags, space separated<TAB>categories, separated by · or ,
// The proposal shows on the card in the dashboard; keeping or editing the card makes it yours.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { at, cacheAt, loadConfig, writeIfChanged } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { locate } from "../src/longbeard.mjs";
import { imageInfo } from "../src/images.mjs";
import { CATEGORIES, FACETS, PARTS } from "../src/vocab.mjs";
import { inLibrary, needsParts } from "../src/cards.mjs";
import { open } from "../src/api.mjs";
import { spawnSync } from "node:child_process";

const config = loadConfig();
const lib = loadLibrary(at(config.library || "library"));
const argv = process.argv.slice(2);
const partsMode = argv.includes("--parts");
const arg = argv.filter((a) => a !== "--parts")[0];
const untagged = [...lib.cards.values()].filter((c) => inLibrary(c) && !c.mine?.tags?.length && !c.proposed?.board?.tags);

// Parts: what a web page or an app screen shows (hero, nav, footer…), several per card.
if (partsMode) {
  const todo = [...lib.cards.values()].filter(needsParts);
  if (arg === "--sheets") {
    const lb = locate();
    if (!lb.dir) {
      console.error(lb.why);
      process.exit(1);
    }
    const rows = todo.map((c) => [c.id, imageInfo(c).path]).filter(([, p]) => p);
    const dir = cacheAt("tag-board", "parts");
    writeIfChanged(join(dir, "todo.tsv"), rows.map(([id, p]) => `${id}\t${resolve(p)}`).join("\n") + "\n");
    writeIfChanged(join(dir, "hints.tsv"), rows.map(([id]) => { const c = lib.cards.get(id); return [id, c.kind?.value || "", (c.about?.format || []).join(" "), (c.mine?.why || c.proposed?.board?.why || "").slice(0, 140)].join("\t"); }).join("\n") + "\n");
    const sheet = join(lb.dir, "skills/design-moodboard/scripts/contact-sheet.mjs");
    const r = spawnSync(process.execPath, [sheet, join(dir, "todo.tsv"), "--out", join(dir, "sheets"), "--per", "12", "--cols", "4", "--contain"], { encoding: "utf8" });
    process.stdout.write(r.stdout + r.stderr);
    console.log(`\n${rows.length} web pages and app screens with no parts (${todo.length - rows.length} without a picture: npm run fetch). One row each: id<TAB>parts, or id<TAB>none`);
    for (const [p, what] of Object.entries(PARTS)) console.log(`${p}: ${what}`);
    process.exit(r.status ?? 1);
  }
  if (!arg || !existsSync(arg)) {
    console.error("usage: npm run tag-board -- --parts --sheets | npm run tag-board -- --parts rows.tsv");
    process.exit(2);
  }
  const rows = readFileSync(arg, "utf8").split(/\r?\n/).filter((l) => l.trim() && !/^id\t/.test(l)).map((line) => {
    const [id, parts = ""] = line.split("\t").map((x) => x.trim());
    return { id, parts };
  });
  const r = open(lib.dir).propose({ what: "parts", rows });
  if (r.problems.length) {
    console.error(`nothing merged:\n${r.problems.join("\n")}`);
    process.exit(1);
  }
  console.log(`proposed parts for ${r.merged} cards, ${r.left} still to look at.`);
  process.exit(0);
}

if (arg === "--sheets") {
  const lb = locate();
  if (!lb.dir) {
    console.error(lb.why);
    process.exit(1);
  }
  const rows = untagged.map((c) => [c.id, imageInfo(c).path]).filter(([, p]) => p);
  const dir = cacheAt("tag-board");
  writeIfChanged(join(dir, "untagged.tsv"), rows.map(([id, p]) => `${id}\t${resolve(p)}`).join("\n") + "\n");
  // Hints from the pins, and a dozen of the owner's own lines, for whoever does the looking.
  const t = (x) => String(x || "").replace(/\s+/g, " ").slice(0, 140);
  writeIfChanged(join(dir, "hints.tsv"), rows.map(([id]) => { const c = lib.cards.get(id); const p = c.source?.pins?.[0] || {}; return [id, t(p.title), t(p.description), t(p.alt_text), p.section || "", c.motion ? "GIF" : ""].join("\t"); }).join("\n") + "\n");
  const mine = [...lib.cards.values()].filter((c) => c.mine?.tags?.length && c.mine.why);
  const step = Math.max(1, Math.floor(mine.length / 12));
  writeIfChanged(join(dir, "examples.tsv"), mine.filter((_, i) => i % step === 0).slice(0, 12).map((c) => [c.id, c.mine.why, c.mine.tags.join(" "), c.mine.categories.join(" · ")].join("\t")).join("\n") + "\n");
  const sheet = join(lb.dir, "skills/design-moodboard/scripts/contact-sheet.mjs");
  const r = spawnSync(process.execPath, [sheet, join(dir, "untagged.tsv"), "--out", join(dir, "sheets"), "--per", "16", "--cols", "4", "--contain"], { encoding: "utf8" });
  process.stdout.write(r.stdout + r.stderr);
  console.log(`\n${rows.length} untagged with a picture (${untagged.length - rows.length} without one: npm run sync fetches it). One row each: id<TAB>why<TAB>tags<TAB>categories`);
  for (const [facet, words] of Object.entries(FACETS)) console.log(`${facet}: ${words.join(" ")}`);
  console.log(`CATEGORIES (primary first): ${CATEGORIES.join(" ")}`);
  process.exit(r.status ?? 1);
}
if (!arg || !existsSync(arg)) {
  console.error("usage: npm run tag-board -- --sheets | rows.tsv | --parts --sheets | --parts rows.tsv");
  process.exit(2);
}
// The rows are checked and merged by the same code the agent interface uses (src/api.mjs).
const rows = readFileSync(arg, "utf8").split(/\r?\n/).filter((l) => l.trim() && !/^id\t/.test(l)).map((line) => {
  const [id, why = "", tags = "", categories = ""] = line.split("\t").map((x) => x.trim());
  return { id, why, tags, categories };
});
const r = open(lib.dir).propose({ what: "tags", rows });
if (r.problems.length) {
  console.error(`nothing merged:\n${r.problems.join("\n")}`);
  process.exit(1);
}
console.log(`proposed lines for ${r.merged} cards, ${r.left} still untagged. Keep or edit them in the dashboard.`);

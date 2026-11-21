#!/usr/bin/env node
// npm run name-families -- names.tsv: proposed names for families (id<TAB>name per line), with a
// one-line description written from each family's most common tags. They are proposals: the next
// sync writes them into the board only where a family's section still reads "F07 · unnamed" (and its
// subtitle is still the placeholder). Once you rename a section, your name is the name.
import { readFileSync } from "node:fs";
import { at, loadConfig } from "../src/util.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { FACETS } from "../src/vocab.mjs";

const config = loadConfig();
const lib = loadLibrary(at(config.library || "library"));
const file = process.argv[2];
if (!file) {
  console.error("usage: npm run name-families -- names.tsv");
  process.exit(2);
}
const top = (words, n) => {
  const m = new Map();
  for (const w of words) m.set(w, (m.get(w) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w.replace(/-/g, " "));
};
let n = 0;
for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
  const [id, name] = line.split("\t").map((x) => (x || "").trim());
  const f = lib.families.families[id];
  if (!id || !name) continue;
  if (!f) {
    console.error(`no family ${id}: skipped`);
    continue;
  }
  const words = f.members.map((m) => lib.cards.get(m)).filter(Boolean).flatMap((c) => (c.mine?.tags?.length ? c.mine.tags : c.proposed?.board?.tags || []));
  const pick = (facet, k) => top(words.filter((w) => FACETS[facet].includes(w)), k);
  const desc = `${pick("FORMAT", 2).join(" and ")}: ${[...pick("LAYOUT", 1), ...pick("TYPE", 1), ...pick("COLOR", 1)].join(", ")}; ${pick("MOOD", 2).join(", ")}.  ·  ${f.members.length} references`;
  f.proposed_name = name;
  f.proposed_description = desc.charAt(0).toUpperCase() + desc.slice(1);
  n++;
}
saveLibrary(lib);
console.log(`${n} family names proposed. npm run sync writes them into sections still named "unnamed".`);

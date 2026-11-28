#!/usr/bin/env node
// npm run name-families -- names.tsv: proposed names for families (id<TAB>name per line), with a
// one-line description written from each family's most common tags. A family you already named
// keeps your name: the proposal is kept beside it. Rename any family in the dashboard.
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
  const description = desc.charAt(0).toUpperCase() + desc.slice(1);
  if (!f.name) Object.assign(f, { name, description });
  else Object.assign(f, { proposed_name: name, proposed_description: description });
  n++;
}
saveLibrary(lib);
console.log(`${n} family names proposed: given to unnamed families, kept beside your own names otherwise.`);

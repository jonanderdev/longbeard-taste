#!/usr/bin/env node
// npm run verify: a read-only use_figma script that checks the board against library/ and
// returns only what differs: captions, records, sections, and pictures still blank. A small
// answer when all is well, so it is cheap to run after applying the outbox.
//   node bin/verify.mjs [--page "Library"]
import { at, loadConfig } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { captionOf, recordOf } from "../src/desired.mjs";

const config = loadConfig();
const args = process.argv.slice(2);
const pageName = args.includes("--page") ? args[args.indexOf("--page") + 1] : Object.keys(config.figma.pages)[0];
const lib = loadLibrary(at(config.library || "library"));
const fams = lib.families.families || {};
const want = {};
for (const c of lib.cards.values()) {
  if (c.status === "removed") continue;
  if (c.figma?.node_id && c.figma.page !== pageName) continue;
  if (!c.figma && pageName !== Object.keys(config.figma.pages).find((p) => config.figma.pages[p] === "active")) continue;
  const section = c.family?.migrate && c.family.id ? `${c.family.id} ·` : c.figma ? c.figma.section : config.figma.inbox;
  want[c.id] = [c.figma?.node_id || null, captionOf(c, fams), recordOf(c), section];
}
console.log(`// verify: ${pageName}, ${Object.keys(want).length} cards. Read only.
const WANT = ${JSON.stringify(want)};
const page = figma.root.children.find((p) => p.name === ${JSON.stringify(pageName)});
if (!page) return { error: "no page" };
await figma.setCurrentPageAsync(page);
const diff = [];
const byName = new Map();
for (const f of page.findAllWithCriteria({ types: ["FRAME"] })) if (/^ref-/.test(f.name)) byName.set(f.name.split(" ")[0].slice(4), f);
let ok = 0;
for (const [id, [nodeId, cap, rec, sec]] of Object.entries(WANT)) {
  const card = (nodeId && (await figma.getNodeByIdAsync(nodeId))) || byName.get(id);
  if (!card) { diff.push([id, "missing"]); continue; }
  const t = card.children.find((c) => c.type === "TEXT" && c.name === "taste");
  const problems = [];
  if (!t || t.characters !== cap) problems.push("caption");
  if (card.getSharedPluginData("taste", "record") !== rec) problems.push("record");
  let s = card.parent; while (s && s.type !== "SECTION") s = s.parent;
  if (!s || !(s.name === sec || (sec.endsWith(" ·") && s.name.startsWith(sec + " ")))) problems.push("section " + (s ? s.name : "none"));
  const img = card.children.find((c) => c.name === "image");
  if (!img || !img.fills.some((f) => f.type === "IMAGE")) problems.push("no picture");
  problems.length ? diff.push([id, problems.join(", ")]) : ok++;
}
return { ok, differ: diff.length, diff: diff.slice(0, 200) };`);

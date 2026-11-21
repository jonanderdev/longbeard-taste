#!/usr/bin/env node
// Read the board through the Figma MCP when there is no REST token (or to check one page fast).
// Prints a use_figma script that returns up to --limit cards of one page, from --offset, as
// the same plain nodes the REST API gives. Run it with use_figma, save what it returns as
// cache/snapshot/<page>-<offset>.json, and repeat from the next offset until `more` is false.
// Then: npm run sync -- --snapshot
//   node bin/snapshot.mjs --page Library [--offset 0] [--limit 50]
import { loadConfig } from "../src/util.mjs";

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const config = loadConfig();
const page = flag("page", Object.keys(config.figma.pages)[0]);
const offset = Number(flag("offset", "0"));
const limit = Number(flag("limit", "50"));

console.log(`// snapshot: ${page}, cards ${offset}–${offset + limit - 1}. Read only.
const page = figma.root.children.find((p) => p.name === ${JSON.stringify(page)});
if (!page) return { error: "no page ${page}" };
await figma.setCurrentPageAsync(page);
const fill = (f) => (f.type === "IMAGE" ? { type: "IMAGE", visible: f.visible, imageRef: f.imageHash, scaleMode: f.scaleMode, imageTransform: f.imageTransform } : { type: f.type });
const plain = (n) => ({ id: n.id, name: n.name, type: n.type, ...(n.type === "TEXT" ? { characters: n.characters, ...(n.hyperlink && n.hyperlink.value ? { hyperlink: { value: n.hyperlink.value } } : {}) } : {}), ...("fills" in n && Array.isArray(n.fills) && n.fills.some((f) => f.type === "IMAGE") ? { fills: n.fills.map(fill) } : {}) });
const sections = page.children.filter((c) => c.type === "SECTION");
const items = [];
for (const s of sections) {
  for (const card of s.findAllWithCriteria({ types: ["FRAME"] })) {
    if (!/^ref-\\d+/.test(card.name)) continue;
    let col = card.parent;
    items.push({ section_id: s.id, column_id: col && /^col \\d+$/.test(col.name) ? col.id : null, card });
  }
}
const slice = items.slice(${offset}, ${offset + limit}).map((it) => {
  const r = it.card.getSharedPluginData("taste", "record");
  return { section_id: it.section_id, column_id: it.column_id, card: { id: it.card.id, name: it.card.name, type: "FRAME", children: it.card.children.map(plain), ...(r ? { sharedPluginData: { taste: { record: r } } } : {}) } };
});
const out = { page: page.name, page_id: page.id, total: items.length, offset: ${offset}, more: ${offset + limit} < items.length, items: slice };
if (${offset} === 0) out.sections = sections.map((s) => {
  const content = s.children.find((c) => c.name === "content");
  const header = content && content.children.find((c) => c.name === "header");
  const sub = header && header.children.find((c) => c.type === "TEXT" && c.name === "subtitle");
  const masonry = content && content.children.find((c) => c.name === "masonry");
  return { id: s.id, name: s.name, ...(sub ? { subtitle: sub.characters } : {}), columns: masonry ? masonry.children.filter((c) => /^col \\d+$/.test(c.name)).map((c) => ({ id: c.id, name: c.name, height: c.height, count: c.children.length })) : [] };
});
return out;`);

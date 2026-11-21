#!/usr/bin/env node
// After upload_assets: POST each cached picture to its single-use URL, so it becomes the fill
// of the card's empty image rectangle. Pass what upload_assets returned, saved as JSON.
//   node bin/upload.mjs cache/upload-urls.json
// The pairing comes from cache/outbox/manifest.json "uploads" (image node id → file).
import { readFileSync } from "node:fs";
import { at, readJson, cacheAt } from "../src/util.mjs";

const given = readJson(process.argv[2] || cacheAt("upload-urls.json"));
const plan = readJson(cacheAt("outbox", "manifest.json")).uploads || [];
const byNode = new Map(plan.map((u) => [u.node_id, u]));
// Whatever shape the tool returned: every object with an upload URL and a target node.
const entries = [];
const walk = (x) => {
  if (Array.isArray(x)) return x.forEach(walk);
  if (x && typeof x === "object") {
    const url = x.submitUrl || x.uploadUrl || x.upload_url || x.url;
    const node = x.targetNodeId || x.target_node_id || x.nodeId;
    if (typeof url === "string" && /^https:/.test(url) && node) entries.push({ url, node });
    Object.values(x).forEach(walk);
  }
};
walk(given);
let ok = 0;
const failed = [];
for (const e of entries) {
  const u = byNode.get(e.node);
  if (!u) {
    failed.push(`${e.node}: not in the upload plan`);
    continue;
  }
  const res = await fetch(e.url, { method: "POST", headers: { "Content-Type": u.type }, body: readFileSync(at(u.file.startsWith("/") ? u.file.slice(at().length + 1) : u.file)) });
  res.ok ? ok++ : failed.push(`${u.id} (${e.node}): ${res.status} ${(await res.text()).slice(0, 120)}`);
}
console.log(`uploaded ${ok} of ${entries.length}${plan.length !== entries.length ? ` (the plan has ${plan.length})` : ""}`);
for (const f of failed) console.log(`  - ${f}`);
process.exit(failed.length ? 1 : 0);

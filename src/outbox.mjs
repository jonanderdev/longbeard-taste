// Ops for Figma, packed into use_figma calls. The REST API cannot edit the canvas, so the
// sync writes each batch as a Plugin API script to cache/outbox/, and an agent with the Figma
// MCP runs them (see CLAUDE.md). One page per batch (use_figma switches page once per call),
// each script under the tool's 50,000 character limit, and what it returns well under 48 KB.
import { readFileSync, readdirSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { at, writeIfChanged, json } from "./util.mjs";

// Comments and indentation are stripped: every character counts against the call's limit.
export const RUNTIME = readFileSync(at("src/plugin-runtime.js"), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("//"))
  .join("\n");
export const MAX_CODE = 45000;
export const MAX_OPS = 400;

// Sections first, then new cards, then moves, then captions and records: each batch can rely on what came before it.
const ORDER = { inbox: 0, sec: 1, name: 2, new: 3, mv: 4, cap: 5, rec: 6, tags: 7, del: 8, bal: 9, layout: 10 };

export function batches(ops, pageIds) {
  const out = [];
  const byPage = new Map();
  for (const op of ops) byPage.set(op.page, [...(byPage.get(op.page) || []), op]);
  for (const [pageName, list] of byPage) {
    const pageId = pageIds[pageName];
    if (!pageId) throw new Error(`no page called ${pageName} on the board`);
    const sorted = [...list].sort((a, b) => ORDER[a.t] - ORDER[b.t]);
    let cur = [];
    let size = 0;
    const flush = () => {
      if (cur.length) out.push({ page: pageName, page_id: pageId, ops: cur });
      cur = [];
      size = 0;
    };
    for (const { page: _, ...op } of sorted) {
      const len = JSON.stringify(op).length + 1;
      if (cur.length && (cur.length >= MAX_OPS || RUNTIME.length + size + len > MAX_CODE)) flush();
      cur.push(op);
      size += len;
    }
    flush();
  }
  return out.map((b, i) => ({ ...b, name: `batch-${String(i + 1).padStart(3, "0")}`, code: `const PAGE_ID = ${JSON.stringify(b.page_id)};\nconst OPS = ${JSON.stringify(b.ops)};\n${RUNTIME}` }));
}

// The outbox is rewritten whole each run: it is what the board still needs, not a log.
export function writeOutbox(dir, list, uploads) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const b of list) writeIfChanged(join(dir, `${b.name}.js`), b.code);
  writeIfChanged(join(dir, "manifest.json"), json({ batches: list.map((b) => ({ name: b.name, page: b.page, ops: b.ops.length, kinds: count(b.ops.map((o) => o.t)) })), uploads }));
  return readdirSync(dir).length;
}
const count = (xs) => xs.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {});

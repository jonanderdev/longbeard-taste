// Reading the board. With FIGMA_TOKEN: the REST API, the file's pages and sections first
// (depth 2), then each section whole, one request each, with the shared plugin data. Each
// section read is kept in cache/read/<version>-<lastModified>/, so a run cut short by a rate
// limit continues where it stopped, as long as nobody has edited the file since.
// Without a token: a snapshot made through the Figma MCP (npm run snapshot, see CLAUDE.md).
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { at, json, readJson, writeIfChanged, cacheAt } from "./util.mjs";
import { boardOf, readCard, readSection } from "./board.mjs";
import { RateLimited } from "./figma-rest.mjs";

export async function readRest(rest, config, { log = () => {} } = {}) {
  const key = config.figma.file_key;
  const file = await rest.file(key);
  // The version only moves at Figma's saved checkpoints; lastModified moves with every edit.
  // A read is resumed only from sections read at the same moment of the file.
  const version = `${file.version}-${String(file.lastModified || "").replace(/[^0-9]/g, "")}`;
  const dir = cacheAt("read", version);
  // Older versions are of no use once the file has moved on.
  if (existsSync(cacheAt("read"))) for (const v of readdirSync(cacheAt("read"))) if (v !== version) rmSync(cacheAt("read", v), { recursive: true, force: true });
  const pages = {};
  const wanted = [];
  for (const p of file.document.children) {
    pages[p.name] = p.id;
    if (!(p.name in config.figma.pages)) continue;
    for (const s of p.children || []) if (s.type === "SECTION") wanted.push({ id: s.id, name: s.name, page: p.name });
    const loose = (p.children || []).filter((c) => c.type === "FRAME" && /^ref-\d+/.test(c.name)).length;
    if (loose) log(`  ${loose} cards on ${p.name} sit outside any section: not read`);
  }
  const sections = [];
  let fromCache = 0;
  for (const s of wanted) {
    const path = join(dir, `${s.id.replace(/[:;]/g, "-")}.json`);
    let doc;
    if (existsSync(path)) {
      doc = readJson(path);
      fromCache++;
    } else {
      try {
        const res = await rest.nodes(key, [s.id]);
        doc = res.nodes?.[s.id]?.document;
        if (!doc) throw new Error(`section ${s.name} came back empty`);
        writeIfChanged(path, JSON.stringify(doc));
      } catch (e) {
        if (e instanceof RateLimited) e.progress = { read: sections.length, of: wanted.length, version };
        throw e;
      }
    }
    sections.push(readSection(doc, s.page));
  }
  return { board: boardOf(sections, { version, last_modified: file.lastModified }), pages, calls: rest.calls, fromCache, sections: wanted.length };
}

// A snapshot: the JSON each snapshot call returned, saved as cache/snapshot/*.json.
export function readSnapshot(dir = cacheAt("snapshot")) {
  if (!existsSync(dir)) throw new Error(`no snapshot in ${dir}: make one with npm run snapshot (see CLAUDE.md)`);
  const bySection = new Map();
  const pages = {};
  let version = null;
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const expected = new Map();
  for (const f of files) {
    const part = readJson(join(dir, f));
    pages[part.page] = part.page_id;
    version ||= part.version || null;
    expected.set(part.page, part.total);
    for (const s of part.sections || []) if (!bySection.has(s.id)) bySection.set(s.id, { id: s.id, name: s.name, page: part.page, columns: s.columns || [], cards: [], ...(s.subtitle !== undefined ? { subtitle: s.subtitle } : {}) });
    for (const it of part.items || []) {
      const s = bySection.get(it.section_id);
      if (!s) continue;
      const card = readCard(it.card, { page: part.page, section: s, column: it.column_id ? { id: it.column_id } : null });
      if (card && !s.cards.some((c) => c.node_id === card.node_id)) s.cards.push(card);
    }
  }
  const sections = [...bySection.values()];
  const incomplete = [];
  for (const [page, total] of expected) {
    const got = sections.filter((s) => s.page === page).reduce((t, s) => t + s.cards.length, 0);
    if (got !== total) incomplete.push(`${page}: ${got} of ${total} cards in the snapshot`);
  }
  return { board: boardOf(sections, { version }), pages, incomplete };
}

export const saveBoard = (board) => writeIfChanged(cacheAt("board.json"), json(board));

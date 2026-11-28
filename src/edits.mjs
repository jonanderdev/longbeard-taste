// Edits from the dashboard, applied to the library. One shape whether they come from the local
// server (straight away) or from the published page (saved there, then brought in with
// npm run dashboard -- --apply edits.json).
//
// A card edit: { id, why?, tags?, parts?, categories?, star?, status?, projects? }
//   tags, parts, categories: the whole list as it should be;
//   status: "active" (keep, from New; like, from To review) or "removed" (drop, or no; nothing is deleted).
//   projects: the projects it is picked for, as the whole list.
//   layout, type: one word from vocab.mjs's LAYOUTS and TYPES; move: a few words ("" clears).
// Adding a live website: { add: "https://…", why? } (npm run add does the capture).
import { derive, partsOf, tagsOf } from "./cards.mjs";
import { readTags } from "./tagline.mjs";
import { CATEGORIES, PARTS } from "./vocab.mjs";
import { today } from "./util.mjs";

const STATUSES = new Set(["active", "removed"]);
const words = (x) => (Array.isArray(x) ? x : String(x || "").split(/[\s,]+/)).map((w) => String(w).trim().toLowerCase()).filter(Boolean);

export function applyEdits(library, edits, { now = new Date() } = {}) {
  const date = today(now);
  const out = { cards: [], adds: [], skipped: [], warnings: [] };
  for (const e of Array.isArray(edits) ? edits : []) {
    if (!e || typeof e !== "object") continue;
    if (typeof e.add === "string") { out.adds.push({ url: e.add, why: typeof e.why === "string" ? e.why : "" }); continue; }
    if (e.id === undefined) continue;
    const c = library.cards.get(String(e.id));
    if (!c) { out.skipped.push(`${e.id}: no such card`); continue; }
    // The first edit of a card that had only proposed lines takes them as its own.
    const base = c.mine || { why: c.proposed?.board?.why || "", tags: tagsOf(c).slice(), categories: c.proposed?.board?.categories?.slice() || [], star: false, meta: "" };
    if (!base.parts && partsOf(c).length) base.parts = partsOf(c).slice();
    const mine = { ...base };
    if (typeof e.why === "string") mine.why = e.why.trim();
    if (e.tags !== undefined) {
      mine.tags = [...new Set(words(e.tags))];
      const r = readTags(mine.tags);
      const odd = r ? [...r.unknown, ...r.ambiguous.map((w) => `${w} (write it field:${w})`)] : [];
      if (odd.length) out.warnings.push(`${c.id}: new words, kept as typed: ${odd.join(", ")}`);
    }
    if (e.categories !== undefined) {
      mine.categories = words(e.categories).map((w) => w.toUpperCase());
      const bad = mine.categories.filter((w) => !CATEGORIES.includes(w));
      if (bad.length) out.warnings.push(`${c.id}: categories not in the list, kept: ${bad.join(", ")}`);
    }
    if (typeof e.star === "boolean") mine.star = e.star;
    if (e.projects !== undefined) mine.projects = [...new Set(words(e.projects))];
    for (const k of ["layout", "type", "move"]) if (typeof e[k] === "string") { if (e[k].trim()) mine[k] = e[k].trim(); else delete mine[k]; }
    c.mine = mine;
    if (e.parts !== undefined) {
      mine.parts = [...new Set(words(e.parts))];
      const bad = mine.parts.filter((w) => !(w in PARTS));
      if (bad.length) out.warnings.push(`${c.id}: parts not in the list, kept: ${bad.join(", ")}`);
    }
    if (e.status !== undefined) {
      if (!STATUSES.has(e.status)) out.warnings.push(`${c.id}: status ${e.status} is not active or removed, left as it was`);
      else if (e.status !== c.status) {
        c.status = e.status;
        c.dates = { ...(c.dates || {}) };
        if (e.status === "removed") c.dates.removed = date;
        else delete c.dates.removed;
      }
    }
    c.dates = { ...(c.dates || {}), edited: date };
    derive(c);
    out.cards.push(c.id);
  }
  return out;
}

// Edits from the dashboard, applied to the library. One shape whether they come from the local
// server (straight away) or from the published page (saved there, then brought in with
// npm run dashboard -- --apply edits.json).
//
// A card edit:   { id, why?, tags?, categories?, star?, family?, status? }
//   tags, categories: the whole list as it should be; family: an id, or null for none;
//   status: "active" (keep, from New) or "removed" (drop; nothing is deleted).
// A family edit: { family: "F03", name?, description? }
import { derive, tagsOf } from "./cards.mjs";
import { readTags } from "./tagline.mjs";
import { CATEGORIES } from "./vocab.mjs";
import { today } from "./util.mjs";

const STATUSES = new Set(["active", "removed"]);
const words = (x) => (Array.isArray(x) ? x : String(x || "").split(/[\s,]+/)).map((w) => String(w).trim().toLowerCase()).filter(Boolean);

export function applyEdits(library, edits, { now = new Date() } = {}) {
  const date = today(now);
  const out = { cards: [], families: [], skipped: [], warnings: [] };
  for (const e of Array.isArray(edits) ? edits : []) {
    if (!e || typeof e !== "object") continue;
    if (e.family !== undefined && e.id === undefined) {
      const f = library.families.families[e.family];
      if (!f) { out.skipped.push(`family ${e.family}: no such family`); continue; }
      if (typeof e.name === "string") f.name = e.name.trim();
      if (typeof e.description === "string") f.description = e.description.trim();
      delete f.proposed, delete f.proposed_name, delete f.proposed_description;
      out.families.push(e.family);
      continue;
    }
    const c = library.cards.get(String(e.id));
    if (!c) { out.skipped.push(`${e.id}: no such card`); continue; }
    // The first edit of a card that had only proposed lines takes them as its own.
    const base = c.mine || { why: c.proposed?.board?.why || "", tags: tagsOf(c).slice(), categories: c.proposed?.board?.categories?.slice() || [], star: false, meta: "" };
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
    c.mine = mine;
    if (e.family !== undefined) {
      if (e.family === null || e.family === "") delete c.family;
      else if (!library.families.families[e.family]) out.warnings.push(`${c.id}: no family ${e.family}, family left as it was`);
      else c.family = { id: e.family, status: "placed", by: "you", confidence: 1, since: date };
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

// Which cards show: the tab first (Library, To review, Agent picked), then the filters, then the order.
const TABS = [["library", "Library"], ["review", "To review"], ["picked", "Agent picked"]];
// Candidates live only in To review, never mixed into the library. Agent picked cards are in the
// library too (marked PICKED) until they are kept or removed.
const inTab = (r, tab) => (tab === "review" ? r.status === "review" : r.status === "review" ? false : tab === "picked" ? !!r.picked : true);
const LOOK_NAMES = { light: "Light", dark: "Dark", portrait: "Portrait", landscape: "Landscape", square: "Square", long: "Full page", airy: "Airy", balanced: "Balanced", dense: "Dense", pictures: "Pictures", type: "Type", mixed: "Both" };
const LOOK_KEYS = ["tone", "shape", "density", "lead"];
// show: one of More filters' Show (new, unsure, edited, untagged) or the row's Starred (star).
// row: the row pill that is on ({ key, value }), or null for All; it adds to every other filter.
const blank = () => ({ tab: "library", row: null, show: null, kind: null, format: null, part: null, colour: null, tone: null, shape: null, density: null, lead: null, layout: null, face: null, project: null, motion: false, tags: new Set(), q: "", onlySelected: false });
S.F = blank();

// The row: All, then these pills, each a key and a value any filter can take (so a later pin from
// More filters is one more entry). The owner's row is kept in this browser; these are the defaults.
const ROW_DEFAULT = [
  { key: "kind", value: "site", label: "Website" },
  { key: "kind", value: "app", label: "App" },
  { key: "motion", value: true, label: "Motion" },
  { key: "kind", value: "poster", label: "Poster" },
  { key: "part", value: "hero", label: "Hero" },
  { key: "part", value: "nav", label: "Nav" },
  { key: "part", value: "menu", label: "Menu" },
  { key: "part", value: "footer", label: "Footer" },
  { key: "part", value: "gallery", label: "Gallery" },
  { key: "show", value: "star", label: "Starred" },
];
const rowOk = (x) => Array.isArray(x) && x.length && x.every((p) => p && typeof p.key === "string" && "value" in p && typeof p.label === "string");
S.row = (() => { const x = ls.get("taste.row", null); return rowOk(x) ? x : ROW_DEFAULT; })();
const samePill = (a, b) => !!a && !!b && a.key === b.key && a.value === b.value;

// Does a card have this value of this key? One test for every filter, the row's pills included.
function has(r, key, v) {
  switch (key) {
    case "kind": return r.kind === v;
    case "format": return r.format.includes(v) || r.tags.includes(v);
    // A part: tagged on the card, or a crop of it (a menu shown open counts as its menu).
    case "part": return v === "none" ? !r.parts.length : r.parts.includes(v) || !!r.states?.some((s) => s.k === v);
    case "tag": return r.tags.includes(v);
    case "motion": return !!(r.motion || r.cats.includes("MOTION"));
    case "show":
      if (v === "new") return r.status === "inbox";
      if (v === "star") return !!r.star;
      if (v === "edited") return isChanged(r.id);
      if (v === "untagged") return !r.tags.length;
      if (v === "unsure") return !!r.unsure;
      return true;
    case "colour": return !!(r.looks && (r.looks.ground === v || (r.looks.accents || []).includes(v)));
    case "layout": return r.layout === v;
    case "face": return r.face === v;
    case "project": return (r.projects || []).includes(v);
    default: return LOOK_KEYS.includes(key) ? r.looks?.[key] === v : true;
  }
}
const ONE = ["show", "kind", "format", "part", "colour", ...LOOK_KEYS, "layout", "face", "project"];

// skip: one key left out, so a facet can count what each of its values would show.
function match(r, F = S.F, skip) {
  if (skip !== "tab" && !inTab(r, F.tab)) return false;
  if (F.onlySelected && skip !== "selected" && !S.selected.has(String(r.id))) return false;
  if (skip !== "row" && F.row && !has(r, F.row.key, F.row.value)) return false;
  for (const k of ONE) if (skip !== k && F[k] && !has(r, k, F[k])) return false;
  if (skip !== "motion" && F.motion && !has(r, "motion", true)) return false;
  if (skip !== "tags") for (const t of F.tags) if (!r.tags.includes(t)) return false;
  if (skip !== "q" && F.q) {
    const hay = `${r.id} ${r.why} ${r.tags.join(" ")} ${r.cats.join(" ")} ${r.parts.join(" ")} ${r.site || ""} ${KIND_NAMES[r.kind] || ""}`.toLowerCase();
    if (!F.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}
// How many cards each pill of the row would show, with every other filter on.
function rowCounts(row = S.row, F = S.F) {
  const n = row.map(() => 0);
  for (const r of S.rows.values()) if (match(r, F, "row")) row.forEach((p, i) => { if (has(r, p.key, p.value)) n[i]++; });
  return n;
}
// How many cards each value of a key would show, with the other filters on.
function counts(skip, keyOf, F = S.F) {
  const m = new Map();
  for (const r of S.rows.values()) if (match(r, F, skip)) for (const k of [].concat(keyOf(r))) m.set(k, (m.get(k) || 0) + 1);
  return m;
}
// The tabs count every card in them, whatever the filters.
function tabCounts() {
  const n = { library: 0, review: 0, picked: 0 };
  for (const r of S.rows.values()) for (const [k] of TABS) if (inTab(r, k)) n[k]++;
  return n;
}
function sorted(l, sort = S.sort) {
  const byId = (a, b) => String(b.id).localeCompare(String(a.id), undefined, { numeric: true });
  if (sort === "old") return l.sort((a, b) => (a.added || "").localeCompare(b.added || "") || -byId(a, b));
  // By type: by kind, cards with none last.
  if (sort === "kind") return l.sort((a, b) => (!a.kind - !b.kind) || (a.kind || "").localeCompare(b.kind || "") || byId(a, b));
  return l.sort((a, b) => (b.added || "").localeCompare(a.added || "") || byId(a, b));
}
const shownList = () => sorted([...S.rows.values()].filter((r) => match(r)));
// Any filter on beyond the tab (search included).
const filtersOn = (F = S.F) => !!(F.row || F.show || F.kind || F.format || F.part || F.colour || F.layout || F.face || F.project || F.motion || F.tags.size || F.q || F.onlySelected || LOOK_KEYS.some((k) => F[k]));
function setFilter(patch) { S.F = { ...S.F, ...patch }; changed(); }
function clearFilters() { S.F = { ...blank(), tab: S.F.tab }; changed(); }
function setSort(sort) { S.sort = sort; changed(); }

// Your row (More filters): pin a pill, take one off, move one, or go back to the defaults. Kept in
// this browser (a blocked store keeps it for this visit only).
const pinned = (key, value) => S.row.some((p) => samePill(p, { key, value }));
function setRow(row) {
  S.row = row;
  ls.set("taste.row", row);
  // A pill taken off the row is no longer on.
  if (S.F.row && !row.some((p) => samePill(p, S.F.row))) S.F = { ...S.F, row: null };
  changed();
}
const pinPill = (p) => { if (!pinned(p.key, p.value)) setRow([...S.row, p]); };
const unpinPill = (i) => setRow(S.row.filter((_, j) => j !== i));
function movePill(from, to) {
  if (to < 0 || to >= S.row.length || to === from) return;
  const row = S.row.slice();
  const [p] = row.splice(from, 1);
  row.splice(to, 0, p);
  setRow(row);
}
const resetRow = () => setRow(ROW_DEFAULT.slice());

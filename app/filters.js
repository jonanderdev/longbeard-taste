// Which cards show: the tab first (Library, To review, Agent picked), then the filters, then the order.
const TABS = [["library", "Library"], ["review", "To review"], ["picked", "Agent picked"]];
// Candidates live only in To review, never mixed into the library. Agent picked cards are in the
// library too (marked PICKED) until they are kept or removed.
const inTab = (r, tab) => (tab === "review" ? r.status === "review" : r.status === "review" ? false : tab === "picked" ? !!r.picked : true);
const LOOK_NAMES = { light: "Light", dark: "Dark", portrait: "Portrait", landscape: "Landscape", square: "Square", long: "Full page", airy: "Airy", balanced: "Balanced", dense: "Dense", pictures: "Pictures", type: "Type", mixed: "Both" };
const LOOK_KEYS = ["tone", "shape", "density", "lead"];
// show: one of More filters' Show (new, unsure, edited, untagged) or the row's Starred (star).
const blank = () => ({ tab: "library", show: null, kind: null, format: null, part: null, colour: null, tone: null, shape: null, density: null, lead: null, layout: null, face: null, project: null, motion: false, tags: new Set(), q: "", onlySelected: false });
S.F = blank();

// skip: one key left out, so a facet can count what each of its values would show.
function match(r, F = S.F, skip) {
  if (skip !== "tab" && !inTab(r, F.tab)) return false;
  if (F.onlySelected && skip !== "selected" && !S.selected.has(String(r.id))) return false;
  if (skip !== "show") {
    if (F.show === "new" && r.status !== "inbox") return false;
    if (F.show === "star" && !r.star) return false;
    if (F.show === "edited" && !isChanged(r.id)) return false;
    if (F.show === "untagged" && r.tags.length) return false;
    if (F.show === "unsure" && !r.unsure) return false;
  }
  if (skip !== "motion" && F.motion && !(r.motion || r.cats.includes("MOTION"))) return false;
  if (skip !== "kind" && F.kind && r.kind !== F.kind) return false;
  if (skip !== "format" && F.format && !r.format.includes(F.format) && !r.tags.includes(F.format)) return false;
  if (skip !== "part" && F.part && !(F.part === "none" ? !r.parts.length : r.parts.includes(F.part))) return false;
  if (skip !== "tags") for (const t of F.tags) if (!r.tags.includes(t)) return false;
  if (skip !== "colour" && F.colour && !(r.looks && (r.looks.ground === F.colour || (r.looks.accents || []).includes(F.colour)))) return false;
  for (const k of LOOK_KEYS) if (skip !== k && F[k] && r.looks?.[k] !== F[k]) return false;
  if (skip !== "layout" && F.layout && r.layout !== F.layout) return false;
  if (skip !== "face" && F.face && r.face !== F.face) return false;
  if (skip !== "project" && F.project && !(r.projects || []).includes(F.project)) return false;
  if (skip !== "q" && F.q) {
    const hay = `${r.id} ${r.why} ${r.tags.join(" ")} ${r.cats.join(" ")} ${r.parts.join(" ")} ${r.site || ""} ${KIND_NAMES[r.kind] || ""}`.toLowerCase();
    if (!F.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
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
  if (sort === "kind") return l.sort((a, b) => (a.kind || "~").localeCompare(b.kind || "~") || byId(a, b));
  return l.sort((a, b) => (b.added || "").localeCompare(a.added || "") || byId(a, b));
}
const shownList = () => sorted([...S.rows.values()].filter((r) => match(r)));
// Any filter on beyond the tab (search included).
const filtersOn = (F = S.F) => !!(F.show || F.kind || F.format || F.part || F.colour || F.layout || F.face || F.project || F.motion || F.tags.size || F.q || F.onlySelected || LOOK_KEYS.some((k) => F[k]));
function setFilter(patch) { S.F = { ...S.F, ...patch }; changed(); }
function clearFilters() { S.F = { ...blank(), tab: S.F.tab }; changed(); }

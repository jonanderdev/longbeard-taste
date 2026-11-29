// A card's tags line, read the way Long Beard reads it: its own parseTagLine (tag.mjs), so a
// line means the same here as in any Long Beard project. Lines still in the board's old
// dictionary (before npm run migrate-tags) are read through the migration's word map, word by
// word, so old, new and half-migrated lines all read the same way.
//   readTags(words) → { tags, about, unknown, ambiguous } | null (no Long Beard with a parser)
//   lineOf({ tags, about }) → the line, written by Long Beard's formatTagLine
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { at, readJson } from "./util.mjs";
import { locate } from "./longbeard.mjs";

let LB = null;
const lb = locate();
if (lb.dir) {
  try {
    const m = await import(pathToFileURL(lb.path("tag")).href);
    if (typeof m.parseTagLine === "function" && typeof m.formatTagLine === "function") LB = m;
  } catch {
    LB = null;
  }
}
export const hasParser = () => !!LB;

// Old tag words (from before the two-layer vocabulary) and what they read as now.
const MAP_PATH = at("src", "old-words.json");
const LEGACY = existsSync(MAP_PATH) ? readJson(MAP_PATH).map : {};

export function readTags(words) {
  if (!LB) return null;
  const list = (Array.isArray(words) ? words : String(words || "").split(/[\s·]+/)).filter(Boolean);
  const p = LB.parseTagLine(list.join(" "));
  const tags = p.tags || {};
  const about = p.about || {};
  const add = (field, word) => {
    const layer = field in LB.VOCABULARY ? tags : about;
    const now = (layer[field] ||= []);
    if (!now.includes(word)) now.push(word);
  };
  // An old word: through the migration map. "editorial" is the format, unless the line has another
  // format word, then the mood (the same rule as the migration).
  const hasFormat = list.some((w) => w !== "editorial" && (LEGACY[w] || []).some((t) => t.startsWith("format:")));
  const left = [];
  for (const w of [...(p.unknown || []), ...(p.ambiguous || [])]) {
    if (w === "editorial") add(...(hasFormat ? ["mood", "editorial"] : ["format", "editorial"]));
    else if (LEGACY[w]) for (const t of LEGACY[w]) add(...t.split(":"));
    else left.push(w);
  }
  // none is what a line says when it says nothing; a field that has a word drops it.
  for (const layer of [tags, about]) for (const [f, ws] of Object.entries(layer)) if (ws.length > 1 && ws.includes("none")) layer[f] = ws.filter((w) => w !== "none");
  return { tags, about, unknown: left.filter((w) => !(p.ambiguous || []).includes(w)), ambiguous: left.filter((w) => (p.ambiguous || []).includes(w)) };
}

export const lineOf = ({ tags = {}, about = {} }) => (LB ? LB.formatTagLine({ tags, about }) : "");

// Every word a tags line can use, for the dashboard's suggestions: { word, field, means, about }.
// A word that belongs to two fields is offered as field:word, the way a line must write it.
export function vocabulary() {
  if (!LB) return [];
  const amb = new Set(LB.AMBIGUOUS || []);
  const out = [];
  for (const [layer, about] of [[LB.VOCABULARY, false], [LB.ABOUT, true]])
    for (const [field, words] of Object.entries(layer))
      for (const [w, means] of Object.entries(words)) out.push({ word: amb.has(w) ? `${field}:${w}` : w, field, means, about });
  return out;
}

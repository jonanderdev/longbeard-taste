// The library's cards, as pure functions. The JSON owns everything: your why, tags, parts, star
// and categories (edited in the dashboard), what scripts measure, and the pins or the live site.
//
//   addPins(library, pins, now)  each picture on Pinterest that is on no card becomes a new card,
//                                 status "inbox" (New in the dashboard); every card gets its pins.
//   derive(card)                 what the JSON works out from the rest: motion, kind, the tags
//                                 read by Long Beard's parser, the about layer.
import { kindOf, lbTags } from "./vocab.mjs";
import { readTags } from "./tagline.mjs";
import { today } from "./util.mjs";

const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const pad = (n) => String(n).padStart(4, "0");

export function addPins({ library, pins, now = new Date() }) {
  const date = today(now);
  const cards = new Map([...library.cards].map(([id, c]) => [id, clone(c)]));
  const state = { ...library.state };
  const changes = { new_pins: [], linked: [], pin_gone: [] };
  const byKey = new Map();
  for (const c of cards.values()) if (c.key) byKey.set(c.key, [...(byKey.get(c.key) || []), c]);
  let next = Math.max(state.next || 0, ...[...cards.keys()].map((k) => parseInt(k, 10) + 1).filter(Number.isFinite), 1);
  const keysInExport = new Set(pins.byKey.keys());
  for (const [key, list] of pins.byKey) {
    const owners = byKey.get(key) || [];
    const pinsOut = list.map((p) => ({ id: p.id, url: p.url, section: p.section, title: p.title, description: p.description, alt_text: p.alt_text, link: p.link, colour: p.colour, image_url: p.image_url, ...(p.image_736 ? { image_736: p.image_736 } : {}), ...(p.width ? { width: p.width, height: p.height } : {}), ...(p.created_at ? { created_at: p.created_at } : {}) }));
    const source = { pins: pinsOut, link: pinsOut.find((p) => p.link)?.link || "" };
    if (owners.length) {
      for (const c of owners) {
        if (!c.source?.pins?.length) changes.linked.push(c.id);
        c.source = source;
      }
      continue;
    }
    // A picture on Pinterest that is on no card, and never was: a new card, waiting in New.
    const id = pad(next++);
    cards.set(id, { id, key, status: "inbox", mine: null, source, dates: { added: date } });
    changes.new_pins.push(id);
  }
  for (const c of cards.values()) {
    if (!c.source?.pins?.length) continue;
    const gone = !keysInExport.has(c.key);
    if (gone && !c.source.pin_gone) changes.pin_gone.push(c.id);
    if (gone) c.source.pin_gone = true;
    else delete c.source.pin_gone;
  }
  // A card you dropped stays dropped: its pin is linked, never added again.
  state.next = Math.max(state.next || 0, next);
  for (const c of cards.values()) derive(c);
  return { cards, changes, state };
}

// In your library: not removed, not a duplicate, and not a candidate still waiting in To review.
export const inLibrary = (c) => c.status !== "removed" && c.status !== "review" && !c.duplicate_of;

// The tags a card is read by: yours when it has any, else the ones proposed by looking.
export const tagsOf = (c) => (c.mine?.tags?.length ? c.mine.tags : c.proposed?.board?.tags || []);
// The parts it shows: yours once you set them, else the ones proposed by looking.
// The fixed fields: yours once set, else proposed by looking.
export const fieldOf = (c, k) => c.mine?.[k] || c.proposed?.board?.[k] || null;
// Proposed by looking and marked unsure: worth a look from the owner first.
export const unsureOf = (c) => (!c.mine?.tags?.length && c.proposed?.board?.sure === "low") || (!c.mine?.parts && c.proposed?.parts_sure === "low");
export const partsOf = (c) => (c.mine?.parts ? c.mine.parts : c.proposed?.parts || []);

export function derive(c) {
  if (isMotion(c)) c.motion = true;
  else delete c.motion;
  const text = [c.mine?.why, c.proposed?.board?.why, ...(c.source?.pins || []).flatMap((p) => [p.title, p.description, p.alt_text, p.section])].filter(Boolean).join(" · ");
  const yours = c.mine?.tags?.length ? c.mine.tags : null;
  const words = tagsOf(c);
  // Long Beard's parser when it is there: the look layer is mapped, the about layer is kept, and the
  // format word (web-hero, poster, logo-mark…) gives the kind, as Long Beard's moodboard reads it.
  const read = words.length ? readTags(words) : null;
  if (read) c.about = read.about;
  else delete c.about;
  const k = kindOf({ tags: read ? read.about.format || [] : words, text, motion: !!c.motion });
  c.kind = { value: k.kind, by: k.by === "tags" && !yours ? "proposed" : k.by };
  // A live website is a site, whatever its words say, unless your format words say otherwise.
  if (c.source?.site && k.by !== "tags") c.kind = { value: "site", by: "site" };
  else if (c.source?.candidate?.kind && k.by !== "tags") c.kind = { value: c.source.candidate.kind, by: "inbox" };
  const mapped = read ? Object.fromEntries(Object.entries(read.tags).filter(([, ws]) => ws.length)) : words.length ? lbTags(words) : null;
  c.proposed = { ...(c.proposed || {}) };
  // A web hero shows a hero: the one part its format word already says.
  if (!c.proposed.parts && (read?.about.format || []).includes("web-hero")) c.proposed.parts = ["hero"];
  // tags_by "board" means your own tags (the name is from when they lived on the Figma board).
  if (mapped && Object.keys(mapped).length) Object.assign(c.proposed, { tags: mapped, tags_by: yours ? "board" : "proposed" });
  else if (c.proposed.tags_by) delete c.proposed.tags, delete c.proposed.tags_by;
  if (!Object.keys(c.proposed).length) delete c.proposed;
  return c;
}

// Cards whose parts are worth tagging: web pages and app screens (a poster has no footer).
export const needsParts = (c) => inLibrary(c) && !partsOf(c).length && !c.mine?.parts && !c.proposed?.parts_by && c.kind?.value && ["site", "app"].includes(c.kind.value);

export const isMotion = (c) => !!(c.source?.motion || c.mine?.gif !== undefined || /\.gif($|\?)/i.test(c.source?.pins?.[0]?.image_url || "") || tagsOf(c).some((t) => ["kinetic", "ui-motion"].includes(t)));

// The diff, as a pure function: the library as committed, the board as read, the Pinterest
// export, and today → the library as it should now be, and what changed.
//
// Who owns what (one owner per field, never fought over):
//   Figma owns  mine.*   the why, tags, categories (cats line), star and meta lines, and
//                        any text you typed; figma.*: where the card is (page, section)
//                        and its picture. The sync copies these and never writes them back.
//               family.* when the card sits in a family section ("F03 · Name"): that
//                        section is its family, placed, from then on.
//   JSON owns   profile  (measure.mjs), proposed tags (tag.mjs and the board words), kind,
//                        the family proposal and its confidence, the dates.
//   Pinterest   source.* the pins showing this image, their titles, links and originals.
//
// Matching a card on the board to its record: by the hidden record's id, then by node id,
// then by the number in its name. A pin matches a card by image key.
import { kindOf, lbTags, readCats, splitWords, unknownWords } from "./vocab.mjs";
import { readTags } from "./tagline.mjs";
import { familySection } from "./board.mjs";
import { equal, today } from "./util.mjs";

const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const pad = (n) => String(n).padStart(4, "0");

export function reconcile({ library, board, pins, now = new Date(), config }) {
  const date = today(now);
  const cards = new Map([...library.cards].map(([id, c]) => [id, clone(c)]));
  const changes = { added: [], changed: [], moved: [], removed: [], restored: [], new_pins: [], linked: [], pin_gone: [], warnings: [] };
  const statusOfPage = config.figma.pages;
  const prefix = config.figma.family_prefix || "F";
  const inboxName = config.figma.inbox;

  // ----------------------------------------------------------------- match the board's cards
  const byNode = new Map();
  for (const c of cards.values()) if (c.figma?.node_id) byNode.set(c.figma.node_id, c.id);
  const seen = new Map(); // card id → observed
  const claimed = new Set();
  for (const o of board.cards) {
    let id = o.record?.id && cards.has(o.record.id) && !claimed.has(o.record.id) ? o.record.id : null;
    if (!id && byNode.has(o.node_id) && !claimed.has(byNode.get(o.node_id))) id = byNode.get(o.node_id);
    if (!id && cards.has(o.num) && !claimed.has(o.num) && (!cards.get(o.num).figma?.node_id || cards.get(o.num).status === "removed" || !board.cards.some((x) => x.node_id === cards.get(o.num).figma.node_id))) id = o.num;
    if (!id && claimed.has(o.num)) {
      // Two frames with one number (a duplicated card): the second is its own reference.
      let k = 2;
      while (cards.has(`${o.num}-${k}`) || claimed.has(`${o.num}-${k}`)) k++;
      id = `${o.num}-${k}`;
      changes.warnings.push(`two cards are numbered ${o.num} (${o.node_id}): the second is recorded as ${id}`);
    }
    id ||= o.num;
    claimed.add(id);
    seen.set(id, o);
  }

  // ----------------------------------------------------------------- what Figma owns, copied in
  for (const [id, o] of seen) {
    const old = cards.get(id);
    const words = splitWords(o.texts.tags);
    const { star, categories } = readCats(o.texts.cats);
    const fam = familySection(o.section, prefix);
    const status = o.section === inboxName ? "inbox" : statusOfPage[o.page] || "active";
    const figma = { file_key: config.figma.file_key, node_id: o.node_id, page: o.page, section: o.section, section_id: o.section_id, image_node_id: o.image?.node_id || null, image_hash: o.image?.hash || null, scale_mode: o.image?.scale_mode || null, transform: o.image?.transform || null, key: o.key, ...(o.key_by && o.key_by !== "name" ? { key_by: o.key_by } : {}), group: o.group || "" };
    const mine = { why: o.texts.why || "", tags: words, categories, star, meta: o.texts.meta || "", ...(o.texts.gif !== undefined ? { gif: o.texts.gif } : {}), ...(o.texts.gif_url ? { gif_url: o.texts.gif_url } : {}) };
    if (!old) {
      cards.set(id, { id, key: o.key, status, figma, mine, source: { pins: [], link: "" }, dates: { added: date }, ...(fam ? { family: { id: fam.id, status: "placed", by: "section", confidence: 1 } } : {}) });
      changes.added.push(id);
      continue;
    }
    const c = old;
    if (c.status === "removed") {
      changes.restored.push(id);
      delete c.dates.removed;
    }
    if (c.figma?.section_id && c.figma.section_id !== figma.section_id) changes.moved.push(id);
    const picture = c.figma?.image_hash !== figma.image_hash;
    if (picture && c.figma?.image_hash) {
      // A new picture is a new reading: its old measurements, and a family only proposed from them, go.
      delete c.profile;
      if (c.family?.status === "proposed") delete c.family;
      // Your picture now, not the pin's: measured from the board from here on.
      c.picture_from = "figma";
    }
    if (!equal(c.mine, mine) || (picture && c.figma?.image_hash)) changes.changed.push(id);
    // A tag you typed that is not in the board's dictionary: kept as typed, and named, in case it is a typo.
    if (!equal(c.mine?.tags, mine.tags)) {
      const r = readTags(mine.tags);
      const odd = r ? [...r.unknown, ...r.ambiguous.map((w) => `${w} (write it field:${w})`)] : unknownWords(mine.tags);
      if (odd.length) changes.warnings.push(`${id}: tags not in the dictionary: ${odd.join(", ")}`);
    }
    c.figma = figma;
    c.mine = mine;
    c.key ||= o.key;
    c.status = status;
    // A move asked by an approved regroup is done once the card is where it was sent.
    if (c.move_to && (c.move_to.endsWith(" ·") ? String(o.section || "").startsWith(`${c.move_to} `) : o.section === c.move_to)) delete c.move_to;
    // While an approved move is pending, the card is not in its family's section yet: the
    // regroup's family stands, not the section it is leaving.
    if (fam && c.move_to) {
      // nothing: the move is still to come
    } else if (fam) {
      const { migrate: _, ...was } = c.family?.id === fam.id ? c.family : {};
      c.family = { ...was, id: fam.id, status: "placed", by: "section", confidence: 1 };
    }
    else if (c.family?.status === "placed") c.family = { ...c.family, status: "proposed", by: c.family.by === "section" ? "left-section" : c.family.by };
  }

  // ----------------------------------------------------------------- cards no longer on the board
  for (const c of cards.values()) {
    if (seen.has(c.id) || c.status === "removed") continue;
    // Never on the board yet: a pin waiting for its card in the Inbox. Not removed.
    if (!c.figma?.node_id) continue;
    c.status = "removed";
    c.dates.removed = date;
    changes.removed.push(c.id);
  }

  // ----------------------------------------------------------------- the pins
  const byKey = new Map();
  for (const c of cards.values()) if (c.key) byKey.set(c.key, [...(byKey.get(c.key) || []), c]);
  let next = Math.max(library.state.next || 0, ...[...cards.keys()].map((k) => parseInt(k, 10) + 1).filter(Number.isFinite), 1);
  const keysInExport = new Set(pins.byKey.keys());
  for (const [key, list] of pins.byKey) {
    const owners = byKey.get(key) || [];
    const pinsOut = list.map((p) => ({ id: p.id, url: p.url, section: p.section, title: p.title, description: p.description, alt_text: p.alt_text, link: p.link, colour: p.colour, image_url: p.image_url, ...(p.image_736 ? { image_736: p.image_736 } : {}), ...(p.width ? { width: p.width, height: p.height } : {}), ...(p.created_at ? { created_at: p.created_at } : {}) }));
    if (owners.length) {
      for (const c of owners) {
        const source = { pins: pinsOut, link: pinsOut.find((p) => p.link)?.link || "" };
        if (!c.source?.pins?.length) changes.linked.push(c.id);
        c.source = source;
      }
      continue;
    }
    // A picture on Pinterest that is on no card, and never was: a new card for the Inbox.
    const id = pad(next++);
    cards.set(id, { id, key, status: "inbox", figma: null, mine: null, source: { pins: pinsOut, link: pinsOut.find((p) => p.link)?.link || "" }, dates: { added: date } });
    changes.new_pins.push(id);
  }
  for (const c of cards.values()) {
    if (!c.source?.pins?.length) continue;
    const gone = !keysInExport.has(c.key);
    if (gone && !c.source.pin_gone) changes.pin_gone.push(c.id);
    if (gone) c.source.pin_gone = true;
    else delete c.source.pin_gone;
  }
  // A pin's card that was deleted from the board stays deleted: it is not added again.
  library.state.next = Math.max(library.state.next || 0, next);

  // ----------------------------------------------------------------- what the JSON derives
  for (const c of cards.values()) {
    const motion = isMotion(c);
    if (motion) c.motion = true;
    else delete c.motion;
    const text = [c.mine?.why, c.proposed?.board?.why, ...(c.source?.pins || []).flatMap((p) => [p.title, p.description, p.alt_text, p.section])].filter(Boolean).join(" · ");
    // Your tags line when it has words; otherwise the tags proposed by looking (npm run tag-board).
    const yours = c.mine?.tags?.length ? c.mine.tags : null;
    const words = yours || c.proposed?.board?.tags || [];
    // Long Beard's parser when it is there: the look sorts families, the about layer is kept, and the
    // format word (web-hero, poster, logo-mark…) gives the kind, as Long Beard's moodboard reads it.
    const read = words.length ? readTags(words) : null;
    if (read) c.about = read.about;
    else delete c.about;
    const k = kindOf({ tags: read ? read.about.format || [] : words, text, motion });
    c.kind = { value: k.kind, by: k.by === "tags" && !yours ? "proposed" : k.by };
    const mapped = read ? Object.fromEntries(Object.entries(read.tags).filter(([, ws]) => ws.length)) : words.length ? lbTags(words) : null;
    c.proposed = { ...(c.proposed || {}) };
    if (mapped && Object.keys(mapped).length) Object.assign(c.proposed, { tags: mapped, tags_by: yours ? "board" : "proposed" });
    else if (c.proposed.tags_by === "board" || c.proposed.tags_by === "proposed") delete c.proposed.tags, delete c.proposed.tags_by;
    if (!Object.keys(c.proposed).length) delete c.proposed;
  }
  return { cards, changes, state: library.state };
}

export const isMotion = (c) => !!(c.mine?.gif !== undefined || /\.gif($|\?)/i.test(c.source?.pins?.[0]?.image_url || "") || (c.mine?.tags?.length ? c.mine.tags : c.proposed?.board?.tags || []).some((t) => ["kinetic", "ui-motion"].includes(t)));

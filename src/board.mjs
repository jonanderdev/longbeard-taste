// What is on the Figma board, read the same way from the REST API and from a use_figma
// snapshot. Both give a tree of plain nodes:
//   { id, name, type, children?, fills?, characters?, sharedPluginData?, height? }
// A card is a frame named "ref-NNNN · <key> [<group>]". Inside it: the picture (the first
// child with an image fill), and text lines named why, tags, cats, meta, gif-link (yours),
// and taste (the sync's caption). Its hidden record is shared plugin data taste/record.

// Cards added later are named "ref-n017 · new [L1]": their own number, and no key in the name.
export const CARD_NAME = /^ref-(n?\d{2,6})\s*·\s*(?:([0-9a-f]{6,32})|new)?\s*(?:\[([^\]]*)\])?/i;
import { keyOf } from "./pinterest.mjs";

export const CAPTION = "taste";
export const NAMESPACE = "taste";
const MINE = { why: "why", tags: "tags", cats: "cats", meta: "meta", "gif-link": "gif" };

const imageFill = (node) => (node.fills || []).find((f) => f && f.type === "IMAGE" && f.visible !== false);

export function readCard(node, context) {
  const m = node.name.match(CARD_NAME);
  if (!m) return null;
  const kids = node.children || [];
  const pic = kids.find((k) => imageFill(k)) || kids.find((k) => /^image/i.test(k.name)) || null;
  const fill = pic && imageFill(pic);
  const texts = {};
  let caption = null;
  for (const k of kids) {
    if (k.type !== "TEXT") continue;
    if (k.name === CAPTION) caption = { node_id: k.id, text: k.characters ?? "" };
    else if (MINE[k.name] && texts[MINE[k.name]] === undefined) {
      texts[MINE[k.name]] = (k.characters ?? "").trim();
      // The GIF link points at the pin's original on i.pinimg.com: REST style.hyperlink.url, plugin hyperlink.value.
      const link = k.hyperlink?.value || k.hyperlink?.url || k.style?.hyperlink?.url;
      if (k.name === "gif-link" && link) texts.gif_url = link;
    }
  }
  let record = null;
  const raw = node.sharedPluginData?.[NAMESPACE]?.record;
  if (raw) {
    try {
      record = JSON.parse(raw);
    } catch {
      record = { broken: true };
    }
  }
  return {
    node_id: node.id,
    name: node.name,
    num: /^n/i.test(m[1]) ? m[1].toLowerCase() : m[1].padStart(4, "0"),
    key: m[2] ? m[2].toLowerCase().slice(0, 12) : keyOf(texts.gif_url),
    key_by: m[2] ? "name" : texts.gif_url && keyOf(texts.gif_url) ? "gif-link" : null,
    group: m[3] || "",
    page: context.page,
    section_id: context.section?.id || null,
    section: context.section?.name || null,
    column_id: context.column?.id || null,
    height: Math.round(node.absoluteBoundingBox?.height ?? node.height ?? 0),
    image: pic ? { node_id: pic.id, hash: fill?.imageRef || fill?.imageHash || null, scale_mode: fill?.scaleMode || null, transform: fill?.imageTransform || null } : null,
    texts,
    caption,
    record,
  };
}

// A section's cards, and its masonry columns (for placing new cards in the shortest one).
export function readSection(section, page) {
  const cards = [];
  const columns = [];
  const walk = (node, column) => {
    for (const child of node.children || []) {
      if (child.type === "FRAME" && CARD_NAME.test(child.name)) {
        const c = readCard(child, { page, section, column });
        if (c) cards.push(c);
        continue;
      }
      const isColumn = child.type === "FRAME" && /^col \d+$/.test(child.name);
      if (isColumn) columns.push({ id: child.id, name: child.name, height: child.height ?? child.absoluteBoundingBox?.height ?? 0, count: (child.children || []).length, gap: child.itemSpacing ?? null });
      walk(child, isColumn ? child : column);
    }
  };
  walk(section, null);
  // A family section's description is its header's subtitle: yours to write.
  const header = (section.children || []).find((c) => c.name === "content")?.children?.find((c) => c.name === "header");
  const subtitle = header?.children?.find((c) => c.type === "TEXT" && c.name === "subtitle")?.characters;
  // The spacing the section is laid out with, so a change of spacing in the config is seen.
  const content = (section.children || []).find((c) => c.name === "content");
  const masonry = content?.children?.find((c) => c.name === "masonry");
  const spacing = { col_gap: masonry?.itemSpacing ?? null, pad: content && section.absoluteBoundingBox && content.absoluteBoundingBox ? Math.round(content.absoluteBoundingBox.x - section.absoluteBoundingBox.x) : content?.x ?? null };
  const box = section.absoluteBoundingBox || (section.width !== undefined ? { x: section.x, y: section.y, width: section.width, height: section.height } : null);
  return { id: section.id, name: section.name, page, columns, cards, ...(subtitle !== undefined ? { subtitle } : {}), spacing, ...(box ? { box: { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) } } : {}) };
}

// The whole board from a list of read sections. Duplicate card numbers are kept apart by node id.
export function boardOf(sections, meta = {}) {
  const cards = sections.flatMap((s) => s.cards);
  return { version: meta.version || null, last_modified: meta.last_modified || null, sections: sections.map(({ cards: _, ...s }) => ({ ...s, size: _.length })), cards };
}

export const familySection = (name, prefix = "F") => {
  const m = String(name || "").match(new RegExp(`^${prefix}(\\d{2,3})\\s*·\\s*(.*)$`));
  return m ? { id: `${prefix}${m[1]}`, name: m[2].trim() } : null;
};

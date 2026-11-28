// What the dashboard reads: one light row per card, the families and the vocabulary. The same
// shape is served by the local server and written into a published bundle.
import { tagsOf } from "./cards.mjs";
import { vocabulary } from "./tagline.mjs";
import { CATEGORIES } from "./vocab.mjs";

// Pinterest keeps a 236 px wide JPEG of every pin beside its original, whatever the original's type.
export const thumbOf = (url, size = "236x") => {
  const m = String(url || "").match(/^https:\/\/i\.pinimg\.com\/originals\/(.+)\.\w+$/);
  return m ? `https://i.pinimg.com/${size}/${m[1]}.jpg` : null;
};

export function rowOf(c) {
  const pin = c.source?.pins?.find((p) => p.image_url) || null;
  const yours = !!c.mine?.tags?.length;
  return {
    id: c.id,
    status: c.status,
    kind: c.kind?.value || null,
    format: c.about?.format || [],
    tags: tagsOf(c),
    yours,
    why: c.mine?.why || c.proposed?.board?.why || "",
    cats: c.mine?.categories?.length ? c.mine.categories : c.proposed?.board?.categories || [],
    star: !!c.mine?.star,
    family: c.family?.id || null,
    placed: c.family?.status === "placed",
    added: c.dates?.added || null,
    edited: c.dates?.edited || null,
    motion: !!c.motion,
    thumb: thumbOf(pin?.image_url),
    big: thumbOf(pin?.image_url, "736x"),
    // A GIF plays in the card's detail: its original (the sized copies are stills).
    anim: [c.mine?.gif_url, pin?.image_url].find((u) => /\.gif($|\?)/i.test(u || "")) || null,
    link: pin?.url || c.source?.link || null,
    w: pin?.width || null,
    h: pin?.height || null,
  };
}

export function viewOf(library, { name = "library" } = {}) {
  const families = {};
  for (const [id, f] of Object.entries(library.families.families || {})) families[id] = { name: f.name || "", description: f.description || "", size: f.size ?? (f.members || []).length };
  const cards = [...library.cards.values()].filter((c) => c.status !== "removed" && !c.duplicate_of).sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true })).map(rowOf);
  return { format: "taste-library", version: 1, name, made: new Date().toISOString(), cards, families, vocabulary: vocabulary(), categories: CATEGORIES };
}

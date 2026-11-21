// The Pinterest export: what is on the board, with the original image of each pin.
// A pin and a Figma card are the same reference when they show the same image:
// the board names each card "ref-NNNN · <key>", and <key> is the first 12 characters
// of the pin image's file name on i.pinimg.com.
import { readJson } from "./util.mjs";

export const keyOf = (imageUrl) => {
  const file = String(imageUrl || "").split("/").pop().split("?")[0];
  const m = file.match(/^([0-9a-f]{12})[0-9a-f]*\./i);
  return m ? m[1].toLowerCase() : null;
};

// Both shapes: the first export (a bare list) and the current one ({ board, exported_at, pins }).
export function loadPins(path) {
  const raw = readJson(path, { pins: [] });
  const list = Array.isArray(raw) ? raw : raw.pins || [];
  const pins = [];
  const problems = [];
  for (const p of list) {
    const key = p.key || keyOf(p.image_url);
    if (!key) {
      problems.push(`pin ${p.id}: no image to match on`);
      continue;
    }
    pins.push({
      id: String(p.id),
      key,
      url: p.pin_url || `https://www.pinterest.com/pin/${p.id}/`,
      title: (p.title || "").trim(),
      description: (p.description || "").trim(),
      alt_text: (p.alt_text || "").trim(),
      link: p.source_link || "",
      section: p.section || "",
      colour: p.dominant_color || "",
      image_url: p.image_url || "",
      image_736: p.image_736 || "",
      ...(p.created_at ? { created_at: p.created_at } : {}),
      ...(p.width ? { width: p.width, height: p.height } : {}),
    });
  }
  // One reference per image: the same picture pinned twice is one card with two pins.
  const byKey = new Map();
  for (const p of pins) byKey.set(p.key, [...(byKey.get(p.key) || []), p]);
  return { board: Array.isArray(raw) ? null : raw.board || null, exportedAt: Array.isArray(raw) ? null : raw.exported_at || null, byKey, problems };
}

// A slice of the library as Long Beard reads it, with no conversion and no re-measuring:
//   profiles.json  { refs: { <id>: { shot, link, image, page, tags, about, note, taste } } }: each card's
//                  measured profile as measure.mjs wrote it, its tags in tag.mjs's vocabulary, the why
//                  as its note, and under `taste` its id, kind, parts, star, tags, categories and, for a
//                  live website, its address.
//   board.md       one card per reference, grouped by kind, in the card format moodboard.mjs reads.
// Used by npm run export (a folder) and by the agent interface (src/api.mjs).
import { copyFileSync, mkdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { imageInfo, sourceOf } from "./images.mjs";
import { fieldOf, partsOf, tagsOf } from "./cards.mjs";
import { KINDS } from "./vocab.mjs";
import { looksFor, looksMatch } from "./looks.mjs";

export const LIVE = new Set(["active", "inbox"]);
const list = (x) => (Array.isArray(x) ? x : String(x || "").split(",")).map((w) => String(w).trim()).filter(Boolean);

// The filter every way in shares: lists inside one filter are OR, filters together are AND.
export function matches(c, f = {}) {
  // Candidates waiting in To review are found only when asked for (status review).
  const statuses = new Set([...LIVE, ...(f.archived ? ["archived"] : []), ...(f.status === "review" ? ["review"] : [])]);
  if (!statuses.has(c.status) || c.duplicate_of) return false;
  if (f.status && c.status !== f.status) return false;
  const kinds = list(f.kind), parts = list(f.part ?? f.parts), tags = list(f.tag ?? f.tags), formats = list(f.format), ids = list(f.ids);
  if (ids.length && !ids.includes(c.id)) return false;
  if (kinds.length && !kinds.includes(c.kind?.value)) return false;
  if (formats.length && !formats.some((w) => (c.about?.format || []).includes(w))) return false;
  if (parts.length && !parts.some((p) => partsOf(c).includes(p))) return false;
  if (tags.length && !tags.some((t) => tagsOf(c).includes(t))) return false;
  if (f.star && !c.mine?.star) return false;
  if (f.motion && !c.motion) return false;
  if (f.site && !c.source?.site) return false;
  // Agent picked: put in by an agent, not yet kept by the owner (picked: false leaves them out).
  if (f.picked === true && !(c.source?.picked && !c.mine)) return false;
  if (f.picked === false && c.source?.picked && !c.mine) return false;
  if (f.project && !(c.mine?.projects || []).includes(f.project)) return false;
  if (f.layout && !list(f.layout).includes(fieldOf(c, "layout"))) return false;
  if (f.type && !list(f.type).includes(fieldOf(c, "type"))) return false;
  if (["tone", "shape", "density", "lead", "ground", "accent", "colour"].some((k) => f[k]) && !looksMatch(looksFor(c), f)) return false;
  return true;
}

export function exportSlice(lib, filter = {}, { dir, urls = false, root = null } = {}) {
  const refs = {};
  const cards = [];
  const skipped = [];
  let copied = 0;
  const pictures = join(lib.dir, "pictures");
  for (const c of lib.cards.values()) {
    if (!matches(c, filter)) continue;
    if (!c.profile?.image) {
      skipped.push(c.id);
      continue;
    }
    // The pin's original, only when that is the picture the card was measured from.
    let shot = urls && sourceOf(c) === "pinterest" ? c.source.pins.find((p) => p.image_url)?.image_url : null;
    if (!shot) {
      const img = imageInfo(c, { pictures });
      if (!img.path || !dir) {
        skipped.push(c.id);
        continue;
      }
      mkdirSync(join(dir, "refs"), { recursive: true });
      const to = join(dir, "refs", `${c.id}${extname(img.path)}`);
      copyFileSync(img.path, to);
      copied++;
      shot = root ? relative(root, to) : to;
    }
    cards.push(c);
    refs[c.id] = {
      ...c.profile,
      shot,
      link: c.source?.site || c.source?.link || c.profile.link || null,
      ...(c.proposed?.tags ? { tags: c.proposed.tags } : {}),
      ...(c.about ? { about: c.about } : {}),
      ...(c.mine?.why || c.proposed?.board?.why ? { note: c.mine?.why || c.proposed.board.why } : {}),
      taste: { id: c.id, kind: c.kind?.value || null, parts: partsOf(c), ...(c.source?.site ? { site: c.source.site } : {}), star: !!c.mine?.star, tags: tagsOf(c), categories: c.mine?.categories?.length ? c.mine.categories : c.proposed?.board?.categories || [] },
    };
  }
  return { refs, board: boardOf(cards, refs), copied, skipped };
}

const oneLine = (t) => String(t || "").replace(/\s+/g, " ").trim();
const measured = (r) => {
  const t = r.image?.traits || {};
  const words = r.tags ? Object.values(r.tags).map((w) => [].concat(w).join("+")).filter((w) => w && w !== "none") : [];
  const n = (x) => Math.round(Number(x) || 0);
  return [...words, t.tone, `empty ${n(t.empty)}%`, `loud ${n(t.loud)}%`, `busy ${n(t.busy)}`].filter(Boolean).join(" · ");
};

// board.md, in Long Beard's references format (Long Beard's skills/design/references/references.md; any agent can read it), sorted by kind.
function boardOf(cards, refs) {
  const kindOrder = (k) => (KINDS.includes(k) ? KINDS.indexOf(k) : KINDS.length);
  const order = cards.slice().sort((a, b) => kindOrder(a.kind?.value) - kindOrder(b.kind?.value) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  const groups = Object.entries(order.reduce((m, c) => ((m[c.kind?.value || "other"] = (m[c.kind?.value || "other"] || 0) + 1), m), {}));
  const items = order.map((c) => {
    const r = refs[c.id];
    // like, avoid and star are the owner's own lines; a proposed why is never a like.
    const like = oneLine(c.mine?.why);
    const avoid = oneLine(c.mine?.avoid);
    const move = oneLine(c.mine?.move || c.proposed?.board?.move);
    const lines = [
      `- link: ${r.link || c.source?.pins?.find((p) => p.url)?.url || "none"}`,
      `- shot: ${r.shot}`,
      c.kind?.value && `- kind: ${c.kind.value}`,
      r.taste.parts.length && `- parts: ${r.taste.parts.join(" ")}`,
      r.taste.tags.length && `- tags: ${oneLine(r.taste.tags.join(" "))}`,
      move && `- move: ${move}`,
      like && `- like: ${like}`,
      avoid && `- avoid: ${avoid}`,
      c.mine?.star && `- star: yes`,
      `- measured: ${measured(r)}`,
    ].filter(Boolean);
    return `### ${c.id}\n${lines.join("\n")}\n`;
  });
  return `Kinds: ${groups.map(([k, n]) => `${k} — ${n}`).join("; ")}\n\n${items.join("\n")}`;
}

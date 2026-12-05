// Taste's core API: everything an agent (or a script, or the MCP server, or the CLI) does with a
// library, in one place. The library is plain JSON on disk; this reads it, asks it questions and
// writes it back, keeping the rules: your own lines (`mine`) are changed only by edits you make,
// what is seen by looking is a proposal (`proposed`), nothing is deleted.
//
//   import { open } from "./src/api.mjs";
//   const taste = open();                                   // the library in taste.config.json, or open("path/to/library")
//   taste.find({ part: "nav", q: "serif", limit: 10 })      // → { total, cards: [Ref] }
//   taste.find({ ask: "playful services", context: "a bakery" }) // plain words, ranked
//   taste.get("0421")                                       // → Ref with the whole record
//   taste.similar("0421")                                   // → more like this one
//   await taste.picture("0421")                             // → { mime, data } (base64) to look at
//   taste.toTag({ what: "parts" })                          // → cards waiting to be looked at
//   taste.propose({ what: "parts", rows: [{ id, parts }] }) // → what was seen, as a proposal
//   await taste.add([{ url, why }])                         // → live websites, captured and measured
//   await taste.edit([{ id, star: true }])                  // → your edits, as the dashboard makes them
//   await taste.collect(sources, { follow })                // → new candidates from feeds that allow it
//   await taste.pick([{ site, from, signal, why }])         // → Agent picked: straight in, marked, with its states
//   taste.export({ kind: "site", part: "hero" })            // → { refs, board } for Long Beard
//
// Types are in src/api.d.ts; the files on disk are described in schema/.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { extname, isAbsolute, join } from "node:path";
import { at, cacheAt, loadConfig, today } from "./util.mjs";
import { loadLibrary, saveLibrary } from "./library.mjs";
import { derive, fieldOf, inLibrary, needsParts, partsOf, tagsOf, unsureOf } from "./cards.mjs";
import { applyEdits } from "./edits.mjs";
import { addSites, captureWithLongBeard } from "./sites.mjs";
import { addCandidates, bringIn, knownLinks, measureFinds } from "./inbox.mjs";
import { collect as collectNew } from "./collect.mjs";
import { cropParts, isPick, pickSites } from "./picks.mjs";
import { runReport, saveThumbs } from "./report.mjs";
import { siteKey } from "./sites.mjs";
import { exportSlice, matches } from "./export.mjs";
import { LOOKS, COLOURS, looksFor } from "./looks.mjs";
import { imageInfo, typeOf } from "./images.mjs";
import { asImage, clipOf, framesOf, slicesOf } from "./look.mjs";
import { locate } from "./scripts.mjs";
import { measureCards } from "./measure.mjs";
import { readTags, vocabulary as tagWords } from "./tagline.mjs";
import { CATEGORIES, FACETS, KINDS, LAYOUTS, PARTS, TYPES } from "./vocab.mjs";
import { thumbOf } from "./view.mjs";
import { howOf } from "./how.mjs";

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp" };

// The rules parts are tagged under (the tagging brief): 2 since 2026-12-03 (a part is a reason to
// look; menu shown open; nav only when it is the move). toTag({ what: "parts", redo }) finds the rest.
export const PART_RULES = 2;

// A card whose kind is wrong: its format word swapped for the right one, where its words are kept
// (the owner's tags, else the proposed ones), the change noted beside the proposals.
function fixFormat(c, format) {
  const own = c.mine?.tags?.length;
  const tags = own ? c.mine.tags : c.proposed?.board?.tags || [];
  const from = tags.filter((t) => FACETS.FORMAT.includes(t));
  if (from.length === 1 && from[0] === format) return;
  const at = tags.findIndex((t) => FACETS.FORMAT.includes(t));
  const next = tags.filter((t) => !FACETS.FORMAT.includes(t));
  next.splice(at < 0 ? next.length : at, 0, format);
  if (own) c.mine = { ...c.mine, tags: next };
  else c.proposed = { ...c.proposed, board: { ...(c.proposed?.board || {}), tags: next } };
  c.proposed = { ...c.proposed, format_fixed: { from: from.join(" ") || null, to: format, date: today() } };
  derive(c);
}

export function libraryDir(dir) {
  if (dir) return isAbsolute(dir) ? dir : join(process.cwd(), dir);
  return loadConfig().library;
}

// One reference, compact: what an agent needs to choose, nothing it has to skip over.
const hintOf = (c) => { const p = c.source?.pins?.[0] || {}; return [p.title, p.description, p.alt_text, p.section, c.source?.candidate?.why].filter(Boolean).join(" · ").slice(0, 200); };

// lead: the parts asked for. When the card has a picture of one (a crop, a menu shown open), that
// picture leads: `part_picture` names it; the whole card stays one click away.
export function refOf(c, { lead } = {}) {
  const pin = c.source?.pins?.find((p) => p.image_url) || null;
  const leadFile = [].concat(lead || []).map((p) => c.source?.states?.[p]).find(Boolean);
  return {
    ...(leadFile ? { part_picture: { part: [].concat(lead).find((p) => c.source.states[p] === leadFile), picture: `library:pictures/${leadFile}` } } : {}),
    id: c.id,
    kind: c.kind?.value || null,
    format: c.about?.format || [],
    parts: partsOf(c),
    tags: tagsOf(c),
    why: c.mine?.why || c.proposed?.board?.why || "",
    categories: c.mine?.categories?.length ? c.mine.categories : c.proposed?.board?.categories || [],
    star: !!c.mine?.star,
    status: c.status,
    yours: { tags: !!c.mine?.tags?.length, parts: !!c.mine?.parts },
    ...(c.motion ? { motion: true } : {}),
    ...(c.source?.site ? { site: c.source.site } : {}),
    ...(pin?.url ? { pin: pin.url } : {}),
    picture: thumbOf(pin?.image_url, "736x") || (c.source?.site ? `library:pictures/${c.id}` : null),
    added: c.dates?.added || null,
    ...(looksFor(c) ? { looks: looksFor(c) } : {}),
    ...(fieldOf(c, "layout") ? { layout: fieldOf(c, "layout") } : {}),
    ...(fieldOf(c, "type") ? { type: fieldOf(c, "type") } : {}),
    ...(fieldOf(c, "move") ? { move: fieldOf(c, "move") } : {}),
    ...(unsureOf(c) ? { unsure: true } : {}),
    ...(c.mine?.projects?.length ? { projects: c.mine.projects } : {}),
    ...(isPick(c) ? { picked: c.source.picked } : {}),
    ...(c.source?.states ? { states: c.source.states } : {}),
  };
}

// Where each word of an ask is looked for: tags and parts most, then the why and the move, then the rest.
function textsOf(c) {
  return {
    tags: tagsOf(c).join(" ").toLowerCase(),
    parts: partsOf(c).join(" "),
    why: [c.mine?.why || c.proposed?.board?.why || "", fieldOf(c, "move") || ""].join(" ").toLowerCase(),
    other: [c.kind?.value, ...(c.about?.format || []), ...(c.mine?.categories || []), fieldOf(c, "layout"), fieldOf(c, "type"), c.source?.site].filter(Boolean).join(" ").toLowerCase(),
  };
}
function hit(t, w) {
  return (t.tags.split(/\s+/).includes(w) || t.parts.split(/\s+/).includes(w) ? 3 : 0) + (t.tags.includes(w) ? 1 : 0) + (t.why.includes(w) ? 2 : 0) + (t.other.includes(w) ? 1 : 0);
}

// Relevance for q: each word counts where it is found, tags and parts most.
function score(c, words) {
  if (!words.length) return 0;
  const t = textsOf(c);
  let s = 0;
  for (const w of words) {
    const h = hit(t, w);
    if (!h) return -1; // every word must be found somewhere
    s += h;
  }
  return s + (c.mine?.star ? 0.5 : 0);
}

// Plain words, as a person asks ("playful services section"): each word is read into what the
// library knows (a part's other names, a plural), small words are left out, and a card ranks by
// how many of the asked words it has (at least one). Words of the context (what the project is:
// "a bakery in Lisbon") only lift cards that share them.
const SMALL = new Set("a an the and or of for to in on at with by from my our your me us some any show find give get want need like ideas idea inspiration references reference examples example design section sections page pages".split(" "));
const OTHER_NAMES = { navigation: "nav", header: "nav", menus: "menu", burger: "menu", hamburger: "menu", dropdown: "menu", drawer: "menu", services: "features", service: "features", reviews: "testimonial", review: "testimonial", quotes: "testimonial", testimonials: "testimonial", plans: "pricing", prices: "pricing", blog: "article", post: "article", posts: "article", story: "article", signup: "form", checkout: "form", booking: "form", landing: "hero", listing: "index", listings: "index", team: "about", studio: "about", phone: "mobile", charts: "dashboard", admin: "dashboard", onboard: "onboarding" };
export function askWords(text) {
  const out = [];
  for (const raw of String(text || "").toLowerCase().split(/[^a-z0-9-]+/)) {
    if (!raw || SMALL.has(raw)) continue;
    const w = OTHER_NAMES[raw] || raw;
    const plural = w.length > 4 && w.endsWith("s") && !(w in PARTS);
    out.push(plural ? [w, w.slice(0, -1), ...(w.endsWith("es") ? [w.slice(0, -2)] : [])] : [w]);
  }
  return out;
}
function askScore(c, ask, context) {
  const t = textsOf(c);
  let found = 0, s = 0;
  for (const forms of ask) {
    const h = Math.max(...forms.map((w) => hit(t, w)));
    if (h) { found++; s += h; }
  }
  if (ask.length && !found) return -1;
  for (const forms of context) if (forms.some((w) => hit(t, w))) s += 1;
  return found * 100 + s + (c.mine?.star ? 0.5 : 0);
}

// How close two cards are: the parts and tags they share, then the fixed fields and the measured looks.
function closeness(a, b) {
  const shared = (x, y) => x.filter((w) => y.includes(w)).length;
  const la = looksFor(a) || {}, lb = looksFor(b) || {};
  let s = shared(partsOf(a), partsOf(b)) * 3 + shared(tagsOf(a), tagsOf(b)) * 2;
  if (a.kind?.value && a.kind.value === b.kind?.value) s += 3;
  for (const k of ["layout", "type"]) if (fieldOf(a, k) && fieldOf(a, k) === fieldOf(b, k)) s += 2;
  if (!!a.motion === !!b.motion && a.motion) s += 3;
  for (const k of ["tone", "ground", "density", "lead"]) if (la[k] && la[k] === lb[k]) s += 1;
  return s;
}

export function open(dir) {
  const lib = loadLibrary(libraryDir(dir));
  const pictures = join(lib.dir, "pictures");
  const all = () => [...lib.cards.values()];
  const card = (id) => {
    const c = lib.cards.get(String(id));
    if (!c) throw new Error(`no card ${id}`);
    return c;
  };

  return {
    dir: lib.dir,
    library: lib,

    // What is in the library, at a glance.
    info() {
      const live = all().filter((c) => matches(c));
      const count = (f) => live.reduce((m, c) => { for (const k of [].concat(f(c))) m[k] = (m[k] || 0) + 1; return m; }, {});
      return {
        dir: lib.dir,
        references: live.length,
        new: live.filter((c) => c.status === "inbox").length,
        to_review: all().filter((c) => c.status === "review").length,
        agent_picked: all().filter(isPick).length,
        projects: count((c) => c.mine?.projects || []),
        starred: live.filter((c) => c.mine?.star).length,
        live_sites: live.filter((c) => c.source?.site).length,
        kinds: count((c) => c.kind?.value || "none"),
        parts: count((c) => partsOf(c)),
        untagged: live.filter((c) => !tagsOf(c).length).length,
        parts_to_look_at: live.filter(needsParts).length,
      };
    },

    // The words a filter, a tag or a part can use, each with what it means.
    vocabulary() {
      return { kinds: KINDS, formats: FACETS.FORMAT, parts: PARTS, categories: CATEGORIES, layouts: LAYOUTS, types: TYPES, looks: { ...LOOKS, colours: COLOURS }, tags: tagWords() };
    },

    // Search: filters (kind, format, part, tag: a list or "a,b" is OR; filters together are AND;
    // star, motion, site, status), then words. q: free words that must all be found. ask: plain
    // words as a person says them, ranked by how many are found; context: what the project is,
    // which only lifts what shares its words. Sorted by relevance when there are words, else
    // newest first (sort: "new" | "old").
    find({ q = "", ask = "", context = "", limit = 20, offset = 0, sort, ...filter } = {}) {
      const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
      const asked = askWords(ask), ctx = askWords(context);
      const rank = (c) => {
        const a = score(c, words);
        if (a < 0 || !(asked.length || ctx.length)) return a;
        const b = askScore(c, asked, ctx);
        return b < 0 ? -1 : a + b;
      };
      let hits = all().filter((c) => matches(c, filter)).map((c) => [c, rank(c)]).filter(([, s]) => s >= 0);
      const byNew = (a, b) => (b[0].dates?.added || "").localeCompare(a[0].dates?.added || "") || b[0].id.localeCompare(a[0].id, undefined, { numeric: true });
      if ((words.length || asked.length || ctx.length) && sort !== "new" && sort !== "old") hits.sort((a, b) => b[1] - a[1] || byNew(a, b));
      else hits.sort(sort === "old" ? (a, b) => -byNew(a, b) : byNew);
      // The parts asked for (a filter, or a part's name among the words) choose each card's lead picture.
      const lead = [...new Set([...String(filter.part ?? filter.parts ?? "").split(/[\s,]+/), ...words, ...asked.flat()].filter((w) => w in PARTS))];
      return { total: hits.length, offset, cards: hits.slice(offset, offset + Math.max(1, Math.min(200, limit))).map(([c]) => refOf(c, { lead })) };
    },

    // More like this one: cards that share its parts and tags, then its kind, layout, type and looks.
    // Filters narrow them as in find.
    similar(id, { limit = 12, ...filter } = {}) {
      const c = card(id);
      const hits = all().filter((o) => o !== c && matches(o, filter)).map((o) => [o, closeness(c, o)]).filter(([, s]) => s > 0);
      hits.sort((a, b) => b[1] - a[1] || (b[0].mine?.star ? 1 : 0) - (a[0].mine?.star ? 1 : 0));
      return { of: refOf(c), total: hits.length, cards: hits.slice(0, Math.max(1, Math.min(50, limit))).map(([o]) => refOf(o)) };
    },

    // One reference, with how it works (the measured values to build from, src/how.mjs) and its
    // whole record (profile, sources, dates, proposals).
    get(id) {
      const c = card(id);
      return { ...refOf(c), how: howOf(c), record: c };
    },

    // A clip's frames in order, evenly over its length, to see how it moves: [{ at (seconds),
    // mime, data }] in base64, or { error }. Needs ffmpeg. A card with no clip has none.
    frames(id, { count = 6, width = 720 } = {}) {
      const c = card(id);
      if (!c.source?.motion) return { error: "no clip on this card" };
      const file = join(lib.dir, "motion", c.source.motion);
      if (!existsSync(file)) return { error: `clip not on disk: motion/${c.source.motion}` };
      const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
      if (probe.status !== 0) return { error: "ffmpeg is needed to read a clip's frames" };
      const seconds = parseFloat(probe.stdout) || 0;
      const n = Math.max(2, Math.min(12, count));
      const out = [];
      mkdirSync(cacheAt(), { recursive: true });
      for (let i = 0; i < n; i++) {
        const at = Math.round(((seconds * i) / n) * 100) / 100;
        const to = cacheAt(`frame-${c.id}-${i}.jpg`);
        spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(at), "-i", file, "-frames:v", "1", "-vf", `scale='min(${width},iw)':-2`, "-q:v", "5", to]);
        if (existsSync(to)) out.push({ at, mime: "image/jpeg", data: readFileSync(to).toString("base64") });
      }
      return out.length ? { seconds, frames: out } : { error: "could not read frames from the clip" };
    },

    // The picture to look at: Pinterest's 736 px copy, or a live site's capture (its first
    // screens, shrunk when ffmpeg is there). { mime, data } in base64, or { error }.
    async picture(id, { fetchImpl = fetch } = {}) {
      const c = card(id);
      const pin = c.source?.pins?.find((p) => p.image_url);
      // A candidate not brought in yet: the picture it was found with.
      const cand = c.source?.candidate && !c.source.candidate.in ? c.source.candidate : null;
      const url = thumbOf(pin?.image_url, "736x") || cand?.image || cand?.thumb;
      if (url) {
        try {
          const res = await fetchImpl(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = Buffer.from(await res.arrayBuffer());
          return { mime: typeOf(buf)?.[1] || "image/jpeg", data: buf.toString("base64"), from: url };
        } catch (e) {
          const info = imageInfo(c, { pictures });
          if (!info.path) return { error: `could not fetch ${url}: ${e.message}` };
        }
      }
      const info = imageInfo(c, { pictures });
      if (!info.path) return { error: "no picture on disk (npm run fetch)" };
      let path = info.path;
      if (statSync(path).size > 1_500_000 && spawnSync("ffmpeg", ["-version"]).status === 0) {
        const small = cacheAt(`look-${c.id}.jpg`);
        spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path, "-vf", "scale='min(1200,iw)':-2,crop=iw:'min(ih,iw*1.6)':0:0", "-q:v", "4", small]);
        if (existsSync(small)) path = small;
      }
      return { mime: MIME[extname(path).toLowerCase()] || "image/jpeg", data: readFileSync(path).toString("base64"), from: path };
    },

    // One card to look at closely: the whole picture at full size, a long page in slices from top
    // to bottom (each about a screen), with what is known about it. Pictures are files on disk
    // (paths, for an agent that reads files) and, with { data: true }, base64 (for MCP).
    async look(id, { data = false, fetchImpl = fetch } = {}) {
      const c = card(id);
      const info = imageInfo(c, { pictures });
      let buf = info.path ? readFileSync(info.path) : null;
      // The pin's original, so a long page's small parts can be read; else the 736 px copy.
      const original = !buf && c.source?.pins?.find((p) => p.image_url)?.image_url;
      if (original) {
        try {
          const res = await fetchImpl(original);
          if (res.ok) buf = Buffer.from(await res.arrayBuffer());
        } catch {}
        if (buf && !typeOf(buf)) buf = null;
      }
      if (!buf) {
        const p = await this.picture(id, { fetchImpl });
        if (!p.data) return { ...refOf(c), error: p.error };
        buf = Buffer.from(p.data, "base64");
      }
      const slices = slicesOf(c.id, buf);
      // A GIF: its frames too, with their time, since a menu or a state may show only partway.
      const frames = framesOf(c.id, buf);
      return { ...refOf(c), hint: hintOf(c), proposed: c.proposed?.board || null, slices: slices.map((s) => ({ path: s.path, part: s.part, ...(data ? asImage(s) : {}) })), ...(frames.length ? { frames: frames.map((f) => ({ path: f.path, at: f.at, ...(data ? asImage(f) : {}) })) } : {}) };
    },

    // Cards waiting to be looked at, one at a time:
    //   what "tags":  no tags at all
    //   what "parts": web pages and app screens nobody has looked at for parts
    //   again: also those tagged before from contact sheets (12 to a picture), to look at again one by one
    // With examples: the owner's own tagged cards of the same kinds, to match their style.
    //   redo: pages and screens whose parts were not looked at under the current rules (PART_RULES)
    toTag({ what = "tags", limit = 12, again = false, redo = false } = {}) {
      const once = (by) => by === "look" || by === "owner";
      const todo = all().filter((c) => {
        // look: one close look per card for its parts (pages and screens) and its fixed fields
        if (what === "look") return inLibrary(c) && !c.mine?.layout && (!c.proposed?.board?.layout || (["site", "app"].includes(c.kind?.value) && !c.mine?.parts && !once(c.proposed?.parts_by)));
        if (what === "parts" && redo) return inLibrary(c) && ["site", "app"].includes(c.kind?.value) && c.proposed?.parts_rules !== PART_RULES;
        if (what === "parts") return needsParts(c) || (again && inLibrary(c) && !c.mine?.parts && ["site", "app"].includes(c.kind?.value) && !once(c.proposed?.parts_by));
        return inLibrary(c) && !c.mine?.tags?.length && (!c.proposed?.board?.tags || (again && !once(c.proposed.board.by)));
      });
      const kinds = new Set(todo.slice(0, limit).map((c) => c.kind?.value).filter(Boolean));
      const own = all().filter((c) => inLibrary(c) && (what === "parts" ? c.mine?.parts?.length : c.mine?.tags?.length && c.mine?.why) && (!kinds.size || kinds.has(c.kind?.value)));
      const examples = own.sort((a, b) => !!(b.mine?.parts || b.mine?.layout) - !!(a.mine?.parts || a.mine?.layout) || (b.dates?.edited || "").localeCompare(a.dates?.edited || "")).slice(0, 6).map((c) => ({ id: c.id, kind: c.kind?.value || null, why: c.mine?.why || "", tags: c.mine?.tags || [], ...(c.mine?.parts ? { parts: c.mine.parts } : {}), ...Object.fromEntries(["layout", "type", "move"].filter((k) => c.mine?.[k]).map((k) => [k, c.mine[k]])) }));
      return { total: todo.length, examples, cards: todo.slice(0, limit).map((c) => ({ ...refOf(c), hint: hintOf(c) })) };
    },

    // What was seen by looking, as a proposal the user keeps or edits in the dashboard. All rows
    // are checked first; any problem and nothing is written.
    //   what "tags":  rows [{ id, why, tags: [..] | "a b", categories: [..] | "A · B" }]
    //   what "parts": rows [{ id, parts: [..] | "a b" | "none" }]
    propose({ what = "tags", rows = [] } = {}) {
      const problems = [];
      const ok = [];
      const words = (x) => (Array.isArray(x) ? x : String(x || "").split(/[\s,·]+/)).map((w) => String(w).trim()).filter(Boolean);
      for (const r of rows) {
        const c = lib.cards.get(String(r?.id));
        if (!c) { problems.push(`${r?.id}: no such card`); continue; }
        if (what === "look") {
          // parts (pages and screens) and the fixed fields, seen in one close look; tags and why untouched.
          const page = ["site", "app"].includes(c.kind?.value);
          const ws = words(r.parts).map((w) => w.toLowerCase());
          const parts = ws.length === 1 && ws[0] === "none" ? [] : [...new Set(ws)];
          const bad = parts.filter((w) => !(w in PARTS));
          const layout = String(r.layout || "").trim().toLowerCase(), type = String(r.type || "").trim().toLowerCase(), move = String(r.move || "").trim();
          if (page && !ws.length) problems.push(`${c.id}: a page or screen: give its parts ("none" if it shows none)`);
          if (bad.length) problems.push(`${c.id}: parts not in the list: ${bad.join(", ")}`);
          if (!(layout in LAYOUTS)) problems.push(`${c.id}: layout ${layout || "(none)"}: use ${Object.keys(LAYOUTS).join(" ")}`);
          if (!(type in TYPES)) problems.push(`${c.id}: type ${type || "(none)"}: use ${Object.keys(TYPES).join(" ")}`);
          if (!move || move.split(/\s+/).length > 16) problems.push(`${c.id}: move: the one distinctive move, a few words`);
          const sure = r.sure === "low" ? "low" : null;
          ok.push(() => {
            const p = { ...(c.proposed || {}) };
            if (ws.length) { p.parts = parts; p.parts_by = "look"; p.parts_rules = PART_RULES; if (sure) p.parts_sure = sure; else delete p.parts_sure; }
            const board = { ...(p.board || {}), layout, type, move };
            if (sure) board.sure = sure; else delete board.sure;
            if (!p.board) Object.assign(board, { by: "look", date: today() });
            p.board = board;
            c.proposed = p;
          });
          continue;
        }
        if (what === "parts") {
          const ws = words(r.parts).map((w) => w.toLowerCase());
          const parts = ws.length === 1 && ws[0] === "none" ? [] : [...new Set(ws)];
          const bad = parts.filter((w) => !(w in PARTS));
          if (!ws.length) problems.push(`${c.id}: no parts (write "none" if it shows none)`);
          if (bad.length) problems.push(`${c.id}: parts not in the list: ${bad.join(", ")} (see vocabulary().parts)`);
          const sure = r.sure === "low" ? "low" : null;
          // format: what the picture is, when its kind is wrong (an app that is a website). The owner
          // asked (2026-12-03) for these to be fixed in place: the format word is swapped in their
          // tags (or the proposed ones), and the change is kept in proposed.format_fixed for review.
          const format = r.format ? String(r.format).trim().toLowerCase() : null;
          if (format && !FACETS.FORMAT.includes(format)) problems.push(`${c.id}: format ${format}: use ${FACETS.FORMAT.join(" ")}`);
          ok.push(() => {
            c.proposed = { ...(c.proposed || {}), parts, parts_by: "look", parts_rules: PART_RULES, ...(sure ? { parts_sure: sure } : {}) };
            if (!sure) delete c.proposed.parts_sure;
            if (format) fixFormat(c, format);
          });
        } else {
          const tags = words(r.tags).map((w) => w.toLowerCase());
          const categories = words(r.categories).map((w) => w.toUpperCase());
          const why = String(r.why || "").trim();
          const read = readTags(tags);
          const known = new Set(Object.values(FACETS).flat());
          const bad = read ? [...read.unknown, ...read.ambiguous] : tags.filter((w) => !known.has(w));
          if (!why) problems.push(`${c.id}: no why`);
          if (!(read ? read.about.format?.length : tags.some((w) => FACETS.FORMAT.includes(w)))) problems.push(`${c.id}: no format word (see vocabulary().formats)`);
          if (bad.length) problems.push(`${c.id}: words not in the vocabulary: ${bad.join(", ")}`);
          const badCats = categories.filter((w) => !CATEGORIES.includes(w));
          if (!categories.length || badCats.length) problems.push(`${c.id}: categories ${categories.join(" ") || "(none)"}: use ${CATEGORIES.join(" ")}`);
          // The fixed fields: one word each from their lists, and the move in a few words.
          const layout = r.layout ? String(r.layout).trim().toLowerCase() : null;
          const type = r.type ? String(r.type).trim().toLowerCase() : null;
          const move = String(r.move || "").trim();
          if (layout && !(layout in LAYOUTS)) problems.push(`${c.id}: layout ${layout}: use ${Object.keys(LAYOUTS).join(" ")}`);
          if (type && !(type in TYPES)) problems.push(`${c.id}: type ${type}: use ${Object.keys(TYPES).join(" ")}`);
          if (move.split(/\s+/).length > 16) problems.push(`${c.id}: move is a few words (up to about 12)`);
          const sure = r.sure === "low" ? "low" : null;
          ok.push(() => { c.proposed = { ...(c.proposed || {}), board: { ...(c.proposed?.board || {}), why, tags, categories, ...(layout ? { layout } : {}), ...(type ? { type } : {}), ...(move ? { move } : {}), ...(sure ? { sure } : {}), by: "look", date: today() } }; derive(c); });
        }
      }
      if (problems.length || !rows.length) return { merged: 0, problems: problems.length ? problems : ["no rows"] };
      for (const f of ok) f();
      saveLibrary(lib);
      return { merged: ok.length, problems: [], left: this.toTag({ what, limit: 0 }).total };
    },

    // Live websites: [{ url, why? }] or ["https://…"]. Captured full page, measured, saved.
    async add(sites, { capture, log } = {}) {
      const list = (Array.isArray(sites) ? sites : [sites]).map((s) => (typeof s === "string" ? { url: s, why: "" } : { url: s.url || s.add, why: s.why || "" }));
      const r = await addSites(lib, list, { capture, log });
      const lb = r.added.length && !capture ? locate() : null;
      if (lb?.dir) measureCards(r.added.map((id) => lib.cards.get(id)), lb, { log });
      saveLibrary(lib);
      return { ...r, cards: r.added.map((id) => refOf(lib.cards.get(id))) };
    },

    // Websites captured again from their live address (a capture that came out wrong), then measured
    // again. The owner's why, tags and parts stay. A card with part crops or states is skipped: they
    // were cut from the old picture.
    async recapture(ids, { capture, log = () => {} } = {}) {
      const out = { recaptured: [], skipped: [], failed: [] };
      const shoot = capture || captureWithLongBeard();
      const dir = join(lib.dir, "pictures");
      for (const id of (Array.isArray(ids) ? ids : [ids]).map(String)) {
        const c = lib.cards.get(id);
        if (!c || c.status === "removed") { out.skipped.push(`${id}: no such card`); continue; }
        if (!c.source?.site) { out.skipped.push(`${id}: not a live website`); continue; }
        if (c.source.states && Object.keys(c.source.states).length) { out.skipped.push(`${id}: has part crops or states cut from its picture`); continue; }
        const was = existsSync(dir) ? readdirSync(dir).find((f) => f.replace(/\.\w+$/, "") === id) : null;
        const file = join(dir, was || `${id}.jpg`);
        const fresh = file.replace(/(\.\w+)$/, ".new$1");
        mkdirSync(dir, { recursive: true });
        log(`capturing ${c.source.site} again as ${id}`);
        const err = await shoot(c.source.site, fresh);
        if (err || !existsSync(fresh) || !statSync(fresh).size) { out.failed.push(`${id} ${c.source.site}: ${err || "no picture"}`); continue; }
        renameSync(fresh, file);
        c.source.captured = today();
        delete c.measured_from;
        out.recaptured.push(id);
      }
      const lb = out.recaptured.length && !capture ? locate() : null;
      if (lb?.dir) measureCards(out.recaptured.map((id) => lib.cards.get(id)), lb, { log });
      saveLibrary(lib);
      return out;
    },

    // Edits as the dashboard makes them (why, tags, parts, categories, star, status, projects, { add }).
    // A candidate you liked is brought in: its site captured, or its picture downloaded, then measured.
    async edit(edits, opts = {}) {
      const r = applyEdits(lib, edits);
      const added = r.adds.length ? await this.add(r.adds, opts) : null;
      const brought = await bringIn(lib, r.cards, { capture: opts.capture || captureWithLongBeard(), fetchImpl: opts.fetchImpl, log: opts.log });
      const lb = brought.brought.length && !opts.capture ? locate() : null;
      if (lb?.dir) measureCards(brought.brought.map((id) => lib.cards.get(id)), lb, { log: opts.log });
      saveLibrary(lib);
      return { edited: r.cards, skipped: r.skipped, warnings: r.warnings, ...(added ? { added: added.added, failed: added.failed } : {}), ...(brought.brought.length || brought.failed.length ? { brought_in: brought.brought, not_brought_in: brought.failed } : {}) };
    },

    // Candidates found elsewhere, for the owner to like or no in the dashboard's To review:
    // [{ link, thumb, image?, title?, from?, site?, kind?, part?, why? }]. A link the library
    // already has, or one they said no to, is skipped. Each new find's thumbnail is measured, so
    // its place holds in To review before it loads.
    async inbox(rows, { project = null, fetchImpl } = {}) {
      const r = addCandidates(lib, rows, { project });
      if (r.added.length) await measureFinds(lib, r.added, { fetchImpl });
      saveLibrary(lib);
      const waiting = all().filter((c) => c.status === "review").length;
      return { ...r, waiting };
    },

    // Measure every find still showing its found thumbnail whose shape is not known yet (finds from
    // before they were measured on the way in). Safe to run again: it skips the measured ones.
    async shapes({ fetchImpl } = {}) {
      const r = await measureFinds(lib, null, { fetchImpl });
      if (r.measured.length) saveLibrary(lib);
      return r;
    },

    // New work from the sources that allow it (feeds, sitemaps, public social feeds), as candidates
    // to look at. Skips what the library has (removed included) and what earlier runs screened.
    async collect(sources, { follow = {}, since = 3, minLikes, fetchImpl, log } = {}) {
      const r = await collectNew(sources, { follow, known: knownLinks(lib), seen: lib.state?.seen || {}, since, minLikes, fetchImpl, log });
      return r;
    },

    // Remember what a run screened, so the next runs skip it: { link or site: date }, kept 120 days.
    screened(links, { now = new Date() } = {}) {
      const state = lib.state || (lib.state = {});
      const seen = { ...(state.seen || {}) };
      const cut = today(new Date(now.getTime() - 120 * 864e5));
      for (const [k, d] of Object.entries(seen)) if (d < cut) delete seen[k];
      for (const u of links || []) { const k = siteKey(u); if (k) seen[k] = today(now); }
      state.seen = seen;
      saveLibrary(lib);
      return { screened: Object.keys(seen).length };
    },

    // Agent picked: live sites straight into the library, marked, each with only the states
    // worth keeping (phone, menu open, entry or scroll clip; none by default). Only for finds with a public signal that fit the owner's taste.
    async pick(rows, { run = null, shoot, clip, log } = {}) {
      const r = await pickSites(lib, rows, { run, shoot, clip, log });
      const lb = r.picked.length && !shoot ? locate() : null;
      if (lb?.dir) measureCards(r.picked.map((id) => lib.cards.get(id)), lb, { log });
      saveLibrary(lib);
      return { ...r, cards: r.picked.map((id) => refOf(lib.cards.get(id))) };
    },

    // The parts a page is good at, cut from its full page: rows [{ id, part, top, bottom }], top and
    // bottom in percent of the page (look's slices give their top). Or from one moment of a moving
    // card: [{ id, part, at }], at in seconds as look's frames give it (top and bottom optional).
    crops(rows = []) {
      const byId = new Map();
      for (const r of rows) byId.set(String(r?.id), [...(byId.get(String(r?.id)) || []), r]);
      const out = { cropped: {}, problems: [] };
      for (const [id, rs] of byId) {
        const c = lib.cards.get(String(id));
        const clip = clipOf(String(id)) || (c?.source?.motion && existsSync(join(lib.dir, "motion", c.source.motion)) ? join(lib.dir, "motion", c.source.motion) : null);
        const r = cropParts(lib, id, rs, { parts: PARTS, clip });
        if (r.cropped?.length) out.cropped[id] = r.cropped;
        out.problems.push(...r.problems);
      }
      if (Object.keys(out.cropped).length) saveLibrary(lib);
      return { ...out, cards: Object.keys(out.cropped).map((id) => refOf(lib.cards.get(id))) };
    },

    // A run's picks (and its To review finds) as pictures: an HTML page, and Markdown for the PR.
    // dir: where the small crops go; url(file): where a crop is served once committed.
    async report({ run, dir, url = null, fetchImpl }) {
      const picks = all().filter((c) => c.source?.picked?.run === run && c.status !== "removed");
      const review = all().filter((c) => c.status === "review" && c.source?.candidate?.project === run);
      const thumbs = await saveThumbs(review, dir, { fetchImpl });
      return runReport(lib, { run, picks, review, dir, url, thumbs });
    },

    // A slice for Long Beard: { refs, board }. With dir, pictures that have no address are copied
    // into dir/refs; without, pictures go by their pin's address.
    export(filter = {}, { dir = null, root = null } = {}) {
      return exportSlice(lib, filter, { dir, urls: true, root });
    },
  };
}

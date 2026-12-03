// Taste's MCP server, without its transport: the tools and how each call is answered. bin/mcp.mjs
// speaks it over stdio on your machine; netlify/functions/mcp.mjs over HTTP on a hosted site
// (read tools only). JSON-RPC, small enough to speak directly: no dependency.
import pkg from "../package.json" with { type: "json" };
import { open } from "./api.mjs";

const VERSION = pkg.version;
const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const FILTER = {
  q: { type: "string", description: "Free words that must all be found (in why, tags, parts, kind, format). Ranks by relevance." },
  kind: { type: "string", description: "site, app, poster, print, packaging, object, type, illustration, brand; several as a,b" },
  part: { type: "string", description: "What a page or screen is good for: hero, nav, menu (shown open), footer, index, article, product, pricing, about, contact, gallery, form, cta, features, testimonial, onboarding, settings, dashboard, mobile; several as a,b (any)" },
  tag: { type: "string", description: "Tag words (taste_vocabulary lists them, with --curate); several as a,b (any)" },
  format: { type: "string", description: "web-hero, web-page, web-section, app-screens, poster, logo-mark…; several as a,b" },
  star: { type: "boolean", description: "Only starred (the owner's favourites)" },
  motion: { type: "boolean", description: "Only moving references (GIFs)" },
  site: { type: "boolean", description: "Only live websites" },
  picked: { type: "boolean", description: "true: only Agent picked (put in by the daily run, not yet kept by the owner); false: leave them out" },
  status: { type: "string", enum: ["active", "inbox", "review"], description: "inbox: new pins, not yet kept by the owner; review: candidates from a search, waiting in To review" },
  colour: { type: "string", description: "Measured colour, its ground or an accent: white, cream, grey, black, red, orange, yellow, green, teal, blue, purple, pink, brown; several as a,b" },
  ground: { type: "string", description: "Measured background colour only (same words as colour)" },
  accent: { type: "string", description: "Measured accent colour only (same words as colour)" },
  tone: { type: "string", enum: ["light", "dark"] },
  shape: { type: "string", description: "portrait, landscape, square, long (a full page)" },
  density: { type: "string", description: "airy, balanced, dense (how much is empty)" },
  lead: { type: "string", description: "pictures, type, mixed (what leads)" },
  project: { type: "string", description: "Only references the owner picked for this project" },
  layout: { type: "string", description: "split, grid, columns, centred, full-bleed, stacked, asymmetric, collage, list; several as a,b" },
  type: { type: "string", description: "What type leads: serif, sans, mono, display, script, mixed, none; several as a,b" },
};
const PICK = "Show the owner every option you weigh (its picture or link, and why it fits) and let them choose; build from a reference's measured values, not the picture alone.";
const READ = [
  { name: "taste_find", description: `Find references in the owner's library. ask: what is wanted in plain words ("playful services section", "dark serif footer"), ranked by how much of it each reference has; context: what the project is ("a bakery in Lisbon"), which only lifts the ones that fit. Filters narrow it (part, kind, star…). Returns compact references (id, kind, parts, tags, why, the one move, star, site or pin link, picture address); set pictures to see the first few. ${PICK}`, inputSchema: { type: "object", properties: { ask: { type: "string", description: "What is wanted, in plain words" }, context: { type: "string", description: "What the project is, in a few words" }, ...FILTER, limit: { type: "integer", default: 20, maximum: 200 }, offset: { type: "integer", default: 0 }, sort: { type: "string", enum: ["relevance", "new", "old"] }, pictures: { type: "integer", description: "Show the pictures of the first N results (at most 8)", default: 0, maximum: 8 } } } },
  { name: "taste_get", description: "One reference to build from: what the owner wrote (why, tags, parts, the one move), how it works (the measured values: colours, space, and from a live page its fonts, type sizes and motion with times and easing; for a clip its timeline, easing and settings) and what was not measured, its link, and its picture, or for a clip its frames in order. Build from these values, not the picture alone.", inputSchema: { type: "object", properties: { id: { type: "string" }, picture: { type: "boolean", default: true }, frames: { type: "integer", description: "For a clip: how many frames to see, evenly over its length", default: 6, maximum: 12 }, record: { type: "boolean", description: "Also the whole stored record", default: false } }, required: ["id"] } },
  { name: "taste_similar", description: "More like one reference: those that share its parts and tags, then its kind, layout, type and looks. Filters narrow them as in taste_find.", inputSchema: { type: "object", properties: { id: { type: "string" }, ...FILTER, limit: { type: "integer", default: 12, maximum: 50 }, pictures: { type: "integer", description: "Show the pictures of the first N (at most 8)", default: 0, maximum: 8 } }, required: ["id"] } },
];
const CURATE = [
  { name: "taste_info", description: "What is in the reference library: counts by kind and part, how many are new, starred, untagged.", inputSchema: { type: "object", properties: {} } },
  { name: "taste_vocabulary", description: "Every word a filter or a tag can use (kinds, formats, parts, categories, tag words), each with what it means. Read it before filtering by tag or proposing tags.", inputSchema: { type: "object", properties: {} } },
  { name: "taste_to_tag", description: "References waiting to be looked at: what 'tags' (no tags yet) or 'parts' (web pages and app screens with no parts); again: true also lists those tagged from contact sheets, to look at again; redo: true lists pages and screens whose parts were tagged under older rules. Returns ids and hints, and examples: the owner's own tagged cards, to match their style. Then taste_look each one, alone, and taste_propose.", inputSchema: { type: "object", properties: { what: { type: "string", enum: ["tags", "parts"], default: "tags" }, limit: { type: "integer", default: 12, maximum: 50 }, again: { type: "boolean", default: false }, redo: { type: "boolean", default: false } } } },
  { name: "taste_look", description: "One reference to look at closely: its whole picture at full size, a long page in slices from top to bottom (read every slice: small parts like a footer or a form sit low); a GIF also as frames with their time (a menu may open partway). With what is known and proposed about it.", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "taste_propose", description: "Write what you saw as a proposal the owner keeps or edits (never their own lines). All rows are checked first; with any problem nothing is written and the problems are returned. tags rows: { id, why (4-12 words, the move that makes it work), tags (vocabulary words, look layer then about layer, one format word required), categories (from vocabulary), layout and type (one word each from vocabulary().layouts and .types), move (the one distinctive move, a few words), sure ('low' when unsure: the owner checks those first) }. parts rows: { id, parts ('hero menu footer', or 'none': only parts someone looking for them would want, a menu shown open, a nav only when it is the move), format (a format word, only when the card's kind is wrong), sure }.", inputSchema: { type: "object", properties: { what: { type: "string", enum: ["tags", "parts"] }, rows: { type: "array", items: { type: "object", properties: { id: { type: "string" }, why: { type: "string" }, tags: { type: ["string", "array"] }, categories: { type: ["string", "array"] }, layout: { type: "string" }, type: { type: "string" }, move: { type: "string" }, parts: { type: ["string", "array"] }, format: { type: "string" }, sure: { type: "string", enum: ["high", "low"] } }, required: ["id"] } } }, required: ["what", "rows"] } },
  { name: "taste_add", description: "Add live websites: each is captured full page, measured, and becomes a reference that opens the site. Needs Chrome on this machine. Addresses already in the library are skipped.", inputSchema: { type: "object", properties: { sites: { type: "array", items: { type: "object", properties: { url: { type: "string" }, why: { type: "string" } }, required: ["url"] } } }, required: ["sites"] } },
  { name: "taste_edit", description: "Apply edits the owner asked for, in the dashboard's shape: { id, why?, tags?, parts?, categories?, star?, projects?, status? ('active' keeps a new one or likes a candidate, 'removed' drops it; nothing is deleted) }. Only on the owner's word: these are their own lines.", inputSchema: { type: "object", properties: { edits: { type: "array", items: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } } }, required: ["edits"] } },
  { name: "taste_inbox", description: "Put candidates you found elsewhere (a search, a gallery) into the owner's To review inbox, beside their library in the same dashboard. They like or no each one there; a like is brought in (its site captured full page, else its picture saved), measured and joins the project. Links already in the library, or ones they said no to, are skipped. Nothing is captured now.", inputSchema: { type: "object", properties: { project: { type: "string", description: "The project they were found for" }, candidates: { type: "array", items: { type: "object", properties: { link: { type: "string", description: "Where it was found" }, thumb: { type: "string", description: "A thumbnail address to show" }, image: { type: "string", description: "The full picture, saved on a like" }, site: { type: "string", description: "A live site to capture full page on a like" }, title: { type: "string" }, from: { type: "string", description: "Where it came from (a gallery's name)" }, kind: { type: "string" }, part: { type: "string" }, why: { type: "string", description: "Why it was found, one line" } }, required: ["link"] } } }, required: ["candidates"] } },
  { name: "taste_export", description: "A slice of the library for a design project, in Long Beard's format: { refs } (profiles.json: measured profile, tags, note, taste) and board.md. Same filters as taste_find.", inputSchema: { type: "object", properties: { ...FILTER, ids: { type: "string", description: "Exactly these ids, a,b,c" } } } },
];
export const TOOLS = { READ, CURATE };
const text = (x) => ({ type: "text", text: typeof x === "string" ? x : JSON.stringify(x, null, 1) });
const reply = (msg) => ({ jsonrpc: "2.0", ...msg });

// library: the folder (else TASTE_LIBRARY or taste.config.json); curate: every tool, not only the
// read ones; clipBase: where the library's clips are served (a hosted site), so a clip that
// cannot be read here is given as a link.
export function server({ library, curate = false, log = () => {}, clipBase = null } = {}) {
  const TOOLS = curate ? [...READ, ...CURATE] : READ;
  let taste = null;
  const lib = () => (taste ||= open(library));
  async function images(ids) {
    const out = [];
    for (const id of ids) {
      const p = await lib().picture(id);
      if (p.data) out.push(text(`picture ${id}`), { type: "image", data: p.data, mimeType: p.mime });
      else out.push(text(`picture ${id}: ${p.error}`));
    }
    return out;
  }

  async function call(name, a = {}) {
    const t = lib();
    if (name === "taste_info") return [text(t.info())];
    if (name === "taste_vocabulary") return [text(t.vocabulary())];
    if (name === "taste_find") {
      const { pictures = 0, sort, ...f } = a;
      const r = t.find({ ...f, sort: sort === "relevance" ? undefined : sort });
      return [text(r), ...(await images(r.cards.slice(0, Math.min(8, pictures)).map((c) => c.id)))];
    }
    if (name === "taste_similar") {
      const { id, pictures = 0, ...f } = a;
      const r = t.similar(id, f);
      return [text(r), ...(await images(r.cards.slice(0, Math.min(8, pictures)).map((c) => c.id)))];
    }
    if (!TOOLS.some((x) => x.name === name)) throw new Error(`unknown tool ${name}${CURATE.some((x) => x.name === name) ? " (start the server with --curate for it)" : ""}`);
    if (name === "taste_get") {
      const { record, ...ref } = t.get(a.id);
      if (ref.how?.clip && clipBase) ref.how.clip.url = `${clipBase.replace(/\/$/, "")}/${ref.how.clip.file}`;
      const out = [text(a.record ? { ...ref, record } : ref)];
      if (a.picture === false) return out;
      if (ref.how?.clip) {
        const f = t.frames(a.id, { count: a.frames || 6 });
        if (f.frames) return [...out, text(`clip ${a.id}: ${f.frames.length} frames over ${f.seconds.toFixed(1)} s, in order`), ...f.frames.flatMap((x) => [text(`at ${x.at} s`), { type: "image", data: x.data, mimeType: x.mime }])];
        out.push(text(`clip ${a.id}: ${f.error}; its still instead${ref.how.clip.url ? `, and the clip plays at ${ref.how.clip.url}` : ""}`));
      }
      return [...out, ...(await images([a.id]))];
    }
    if (name === "taste_to_tag") {
      return [text(t.toTag({ what: a.what || "tags", limit: Math.min(50, a.limit || 12), again: !!a.again, redo: !!a.redo }))];
    }
    if (name === "taste_look") {
      const { slices = [], frames = [], ...rest } = await t.look(a.id, { data: true });
      return [text(rest), ...slices.flatMap((s) => [text(`${a.id}: ${s.part}`), { type: "image", data: s.data, mimeType: s.mime }]), ...frames.flatMap((f) => [text(`${a.id}: frame at ${f.at} s`), { type: "image", data: f.data, mimeType: f.mime }])];
    }
    if (name === "taste_propose") {
      const r = t.propose({ what: a.what, rows: a.rows || [] });
      return [text(r), ...(r.problems.length ? [] : [])];
    }
    if (name === "taste_add") return [text(await t.add(a.sites || [], { log }))];
    if (name === "taste_edit") return [text(await t.edit(a.edits || [], { log }))];
    if (name === "taste_inbox") return [text(await t.inbox(a.candidates || [], { project: a.project || null }))];
    if (name === "taste_export") {
      const r = t.export(a);
      return [text({ refs: r.refs, skipped: r.skipped }), text(r.board)];
    }
    throw new Error(`unknown tool ${name}`);
  }

  async function handle(m) {
    const { id, method, params = {} } = m || {};
    if (id === undefined) return null; // a notification (initialized, cancelled): nothing to answer
    try {
      if (method === "initialize") {
        const v = VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0];
        return reply({ id, result: { protocolVersion: v, capabilities: { tools: {} }, serverInfo: { name: "taste", version: VERSION }, instructions: `A reference library the owner keeps: design references (sites, apps, posters, brands…) they chose, with a why, tags, the parts a page shows, and pictures. Their taste sets the direction. Use taste_find with what is wanted in plain words and the project as context, taste_get to look at one, taste_similar for more like it. ${PICK}${curate ? " What you see by looking goes in with taste_propose, as a proposal; the owner's own lines change only with taste_edit, on their word. Read taste_vocabulary before using tag words." : ""}` } });
      }
      if (method === "ping") return reply({ id, result: {} });
      if (method === "tools/list") return reply({ id, result: { tools: TOOLS } });
      if (method === "tools/call") {
        try {
          return reply({ id, result: { content: await call(params.name, params.arguments || {}) } });
        } catch (e) {
          return reply({ id, result: { content: [text(`error: ${e.message}`)], isError: true } });
        }
      }
      return reply({ id, error: { code: -32601, message: `method not found: ${method}` } });
    } catch (e) {
      return reply({ id, error: { code: -32603, message: e.message } });
    }
  }

  return { tools: TOOLS, handle, curate };
}

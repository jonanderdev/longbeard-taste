import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addPins, derive, needsParts, partsOf } from "../src/cards.mjs";
import { applyEdits } from "../src/edits.mjs";
import { addSites, listOf, siteKey } from "../src/sites.mjs";
import { writeFileSync } from "node:fs";
import { keyOf } from "../src/pinterest.mjs";
import { kindOf, lbTags, readCats } from "../src/vocab.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { rowOf, thumbOf, viewOf } from "../src/view.mjs";

process.env.TASTE_CACHE = mkdtempSync(join(tmpdir(), "taste-cache-"));
const NOW = new Date("2026-11-28T10:00:00Z");
const pinsOf = (list) => {
  const byKey = new Map();
  for (const p of list) byKey.set(p.key, [...(byKey.get(p.key) || []), { title: "", description: "", alt_text: "", link: "", section: "", colour: "", url: "", ...p }]);
  return { byKey, problems: [] };
};
const empty = () => ({ cards: new Map(), state: { schema: 1, next: null } });
const card = (id, extra = {}) => ({ id, key: `k${id}`.padEnd(12, "0"), status: "active", mine: { why: "a why", tags: ["web-hero", "serif"], categories: ["HERO"], star: false, meta: "" }, source: { pins: [], link: "" }, dates: { added: "2026-11-21" }, ...extra });
const libOf = (cards) => ({ ...empty(), cards: new Map(cards.map((c) => [c.id, c])) });

test("pins and cards meet on the image key", () => {
  assert.equal(keyOf("https://i.pinimg.com/originals/a1/b2/c3/a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6.png"), "a1b2c3d4e5f6");
});

test("a pin on no card becomes a new card in New; a known pin is linked; a pin gone from the export is marked", () => {
  const lib = libOf([card("0001", { key: "aaaaaaaaaaaa" }), card("0002", { key: "bbbbbbbbbbbb", source: { pins: [{ id: "old" }], link: "" } })]);
  const r = addPins({ library: lib, pins: pinsOf([{ id: "p1", key: "aaaaaaaaaaaa", image_url: "u1" }, { id: "p2", key: "cccccccccccc", image_url: "u2" }]), now: NOW });
  assert.deepEqual(r.changes.new_pins, ["0003"]);
  assert.equal(r.cards.get("0003").status, "inbox");
  assert.equal(r.cards.get("0003").dates.added, "2026-11-28");
  assert.deepEqual(r.changes.linked, ["0001"]);
  assert.deepEqual(r.changes.pin_gone, ["0002"]);
  assert.equal(r.state.next, 4);
  assert.equal(lib.cards.has("0003"), false, "the library passed in is not changed");
});

test("a card you dropped stays dropped: its pin is not added again", () => {
  const lib = libOf([card("0001", { key: "aaaaaaaaaaaa", status: "removed" })]);
  const r = addPins({ library: lib, pins: pinsOf([{ id: "p1", key: "aaaaaaaaaaaa", image_url: "u" }]), now: NOW });
  assert.deepEqual(r.changes.new_pins, []);
  assert.equal(r.cards.get("0001").status, "removed");
});

test("tags proposed by looking fill a card with none; your own tags win as soon as there are any", () => {
  const c = { id: "0001", status: "inbox", mine: null, source: { pins: [] }, proposed: { board: { why: "dark split, red serif", tags: ["poster", "film", "split-screen", "serif-display", "dark-mode", "red"], categories: ["IMAGERY", "TYPE"], by: "eye" } } };
  derive(c);
  assert.deepEqual(c.kind, { value: "poster", by: "proposed" });
  assert.equal(c.proposed.tags_by, "proposed");
  assert.deepEqual(c.proposed.tags.layout, ["split"]);
  c.mine = { why: "", tags: ["web-hero", "quiet-sans"], categories: [], star: false };
  derive(c);
  assert.deepEqual(c.kind, { value: "site", by: "tags" });
  assert.equal(c.proposed.tags_by, "board", "board: your own tags");
  assert.equal(c.proposed.board.why, "dark split, red serif", "the proposal is kept");
});

test("edits: why, tags, categories, parts and star change; a new word is kept and named", () => {
  const lib = libOf([card("0001")]);
  const r = applyEdits(lib, [{ id: "0001", why: " big serif ", tags: ["web-hero", "serif", "brutalistt"], categories: ["type", "hero"], parts: "hero, Footer, sidebar", star: true }], { now: NOW });
  const c = lib.cards.get("0001");
  assert.deepEqual(r.cards, ["0001"]);
  assert.equal(c.mine.why, "big serif");
  assert.deepEqual(c.mine.tags, ["web-hero", "serif", "brutalistt"]);
  assert.deepEqual(c.mine.categories, ["TYPE", "HERO"]);
  assert.equal(c.mine.star, true);
  assert.deepEqual(c.mine.parts, ["hero", "footer", "sidebar"]);
  assert.match(r.warnings.join(), /parts not in the list, kept: sidebar/);
  assert.equal(c.dates.edited, "2026-11-28");
  assert.match(r.warnings.join(), /brutalistt/);
});

test("edits: the first edit of a New card takes its proposed lines as its own; keep and drop set the status", () => {
  const n = { id: "0002", status: "inbox", mine: null, source: { pins: [] }, dates: { added: "2026-11-28" }, proposed: { board: { why: "red serif", tags: ["poster", "serif"], categories: ["TYPE"] } } };
  const d = { ...card("0003"), status: "inbox" };
  const lib = libOf([n, d]);
  applyEdits(lib, [{ id: "0002", status: "active" }, { id: "0003", status: "removed" }], { now: NOW });
  assert.equal(lib.cards.get("0002").status, "active");
  assert.deepEqual(lib.cards.get("0002").mine, { why: "red serif", tags: ["poster", "serif"], categories: ["TYPE"], star: false, meta: "" });
  assert.equal(lib.cards.get("0003").status, "removed");
  assert.equal(lib.cards.get("0003").dates.removed, "2026-11-28");
  applyEdits(lib, [{ id: "0003", status: "active" }], { now: NOW });
  assert.equal(lib.cards.get("0003").dates.removed, undefined, "nothing is deleted: a removed card can come back");
});

test("edits: an unknown card is skipped; a website to add is handed on, not applied", () => {
  const lib = libOf([card("0001")]);
  const r = applyEdits(lib, [{ id: "9999", star: true }, { add: "https://example.org/", why: "quiet nav" }, { family: "F01", name: "old" }], { now: NOW });
  assert.deepEqual(r.skipped, ["9999: no such card"]);
  assert.deepEqual(r.adds, [{ url: "https://example.org/", why: "quiet nav" }]);
  assert.deepEqual(r.cards, []);
});

test("parts: proposed by looking until you set them; a web hero shows a hero; web pages and screens without parts are listed", () => {
  const hero = derive(card("0001"));
  assert.deepEqual(partsOf(hero), ["hero"], "web-hero proposes the hero part");
  assert.equal(needsParts(hero), false);
  const page = derive(card("0002", { mine: { why: "", tags: ["web-page", "serif"], categories: [], star: false, meta: "" } }));
  assert.equal(page.kind.value, "site");
  assert.equal(needsParts(page), true);
  page.proposed.parts = ["nav", "footer"];
  assert.deepEqual(partsOf(page), ["nav", "footer"]);
  const lib = libOf([page]);
  applyEdits(lib, [{ id: "0002", parts: [] }], { now: NOW });
  assert.deepEqual(partsOf(lib.cards.get("0002")), [], "clearing your parts wins over the proposal");
  assert.equal(needsParts(derive(card("0003", { mine: { why: "", tags: ["poster"], categories: [], star: false, meta: "" } }))), false, "a poster has no parts to tag");
});

test("live websites: captured into a new active card of kind site; the same site twice is one card; a failed capture leaves nothing", async () => {
  assert.equal(siteKey("https://www.Example.org/work/#top"), siteKey("http://example.org/work"));
  assert.equal(siteKey("ftp://example.org"), null);
  const dir = mkdtempSync(join(tmpdir(), "taste-sites-"));
  const lib = { ...libOf([card("0007")]), dir, state: { schema: 1, next: 8 } };
  const capture = async (url, file) => (url.includes("broken") ? "timed out" : (writeFileSync(file, "jpg"), null));
  const r = await addSites(lib, [{ url: "https://example.org/", why: "big type" }, { url: "https://www.example.org" }, { url: "https://broken.example" }, { url: "not a url" }], { now: NOW, capture });
  assert.deepEqual(r.added, ["0008"]);
  assert.equal(r.known.length, 1);
  assert.equal(r.failed.length, 2);
  const c = lib.cards.get("0008");
  assert.equal(c.status, "active");
  assert.equal(c.kind.value, "site");
  assert.equal(c.mine.why, "big type");
  assert.deepEqual(c.source, { site: "https://example.org/", captured: "2026-11-28" });
  assert.equal(lib.cards.size, 2, "the failed capture made no card");
  assert.equal(rowOf(c).site, "https://example.org/");
});

test("a list of websites: one per line, a why after a tab or a dash, comments and blanks skipped", () => {
  assert.deepEqual(listOf("# from the search run\nhttps://a.example\tbig serif\n\nhttps://b.example - quiet nav\nhttps://c.example\n"), [
    { url: "https://a.example", why: "big serif" },
    { url: "https://b.example", why: "quiet nav" },
    { url: "https://c.example", why: "" },
  ]);
});

test("the dashboard's view: Pinterest's 236 px JPEG as the picture, removed cards left out, saved and read back", () => {
  assert.equal(thumbOf("https://i.pinimg.com/originals/f6/e5/d4/f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1.png"), "https://i.pinimg.com/236x/f6/e5/d4/f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1.jpg");
  assert.equal(thumbOf(undefined), null);
  const dir = mkdtempSync(join(tmpdir(), "taste-lib-"));
  const lib = { ...libOf([card("0001", { source: { pins: [{ url: "https://www.pinterest.com/pin/1/", image_url: "https://i.pinimg.com/originals/aa/bb/cc/aabbcc.jpg", width: 800, height: 600 }] } }), card("0002", { status: "removed" })]), dir };
  saveLibrary(lib);
  const v = viewOf(loadLibrary(dir), { name: "test" });
  assert.equal(v.format, "taste-library");
  assert.deepEqual(v.cards.map((r) => r.id), ["0001"]);
  assert.equal(v.cards[0].thumb, "https://i.pinimg.com/236x/aa/bb/cc/aabbcc.jpg");
  assert.equal(v.cards[0].link, "https://www.pinterest.com/pin/1/");
  assert.equal(v.families, undefined);
  assert.ok(v.parts.hero && v.parts.footer);
  assert.equal(rowOf({ id: "x", status: "inbox", mine: null, proposed: { board: { why: "w", tags: ["poster"] } } }).yours, false);
});

test("vocabulary: old words read into a kind, star, categories and Long Beard's tag fields", () => {
  assert.deepEqual(readCats("★  TYPE  ·  IMAGERY"), { star: true, categories: ["TYPE", "IMAGERY"] });
  assert.deepEqual(kindOf({ tags: ["logo-mark"] }), { kind: "brand", by: "tags" });
  assert.deepEqual(kindOf({ tags: [], text: "Mobile app onboarding" }), { kind: "app", by: "text" });
  assert.deepEqual(lbTags(["web-hero", "split-screen", "serif-display", "warm-neutrals", "portrait"]), { picture: ["photo"], type: ["serif"], layout: ["split"], colour: ["muted"], photo: ["colour"] });
});

test("a tags line is read by Long Beard's own parser: old words, new words and a mix read the same", async () => {
  const { readTags, lineOf, hasParser, vocabulary } = await import("../src/tagline.mjs");
  assert.ok(hasParser(), "the installed Long Beard has parseTagLine");
  const old = readTags(["poster", "film", "split-screen", "serif-display", "dark-mode", "red", "editorial", "portrait"]);
  const fresh = readTags(lineOf(old).split(" "));
  assert.deepEqual(fresh.tags, old.tags);
  assert.deepEqual(fresh.about, old.about);
  assert.deepEqual(old.about.mood, ["editorial"], "editorial beside another format word is the mood");
  assert.deepEqual(readTags(["poster", "serif-dispaly"]).unknown, ["serif-dispaly"]);
  const words = vocabulary().map((v) => v.word);
  assert.ok(words.includes("serif") && words.includes("web-hero"));
  assert.ok(words.includes("type:mono") && !words.includes("mono"), "a word in two fields is offered as field:word");
});

test("parts under the new rules: a menu is its own part, a search for it leads with its picture, a wrong kind is fixed in place", async () => {
  const { open, PART_RULES } = await import("../src/api.mjs");
  const dir = mkdtempSync(join(tmpdir(), "taste-api-"));
  const a = derive(card("0001", { mine: { why: "outlined words over a photo", tags: ["web-hero", "sans"], categories: [], star: false, meta: "" }, source: { pins: [], link: "", states: { menu: "0001-menu.jpg" } } }));
  a.proposed = { parts: ["hero", "nav"], parts_by: "look" };
  const b = derive(card("0002", { mine: { why: "two arched cards", tags: ["app-screens", "photo"], categories: [], star: false, meta: "" } }));
  const p = derive(card("0003", { mine: { why: "a poster", tags: ["poster"], categories: [], star: false, meta: "" } }));
  saveLibrary({ ...libOf([a, b, p]), dir });
  let t = open(dir);
  assert.deepEqual(t.toTag({ what: "parts", redo: true }).cards.map((r) => r.id), ["0001", "0002"], "pages and screens not seen under the current rules");
  const bad = t.propose({ what: "parts", rows: [{ id: "0001", parts: "hero menu" }, { id: "0002", parts: "none", format: "not-a-format" }] });
  assert.equal(bad.merged, 0);
  assert.match(bad.problems.join(" "), /format not-a-format/);
  const ok = t.propose({ what: "parts", rows: [{ id: "0001", parts: "hero menu" }, { id: "0002", parts: "none", format: "social-post" }] });
  assert.deepEqual(ok.problems, []);
  t = open(dir);
  assert.equal(t.toTag({ what: "parts", redo: true }).total, 0);
  const one = t.get("0001");
  assert.deepEqual(one.parts, ["hero", "menu"]);
  assert.equal(one.record.proposed.parts_rules, PART_RULES);
  const two = t.get("0002");
  assert.equal(two.kind, "print", "a social template is not an app");
  assert.deepEqual(two.record.mine.tags, ["social-post", "photo"], "the format word swapped where it was");
  assert.deepEqual(two.record.proposed.format_fixed, { from: "app-screens", to: "social-post", date: two.record.proposed.format_fixed.date });
  const m = t.find({ ask: "menu" });
  assert.deepEqual(m.cards.map((r) => r.id), ["0001"], "menu means a menu shown open, not any nav");
  assert.deepEqual(m.cards[0].part_picture, { part: "menu", picture: "library:pictures/0001-menu.jpg" });
  assert.equal(t.find({ part: "menu" }).cards[0].part_picture.part, "menu");
  assert.equal(t.find({ part: "hero" }).cards[0].part_picture, undefined, "no hero picture: the card's own picture leads");
});

test("the agent interface: find ranks by words and filters, propose checks every row first, the schema knows every part", async () => {
  const { open } = await import("../src/api.mjs");
  const { PARTS, KINDS } = await import("../src/vocab.mjs");
  const { readFileSync } = await import("node:fs");
  const dir = mkdtempSync(join(tmpdir(), "taste-api-"));
  const a = derive(card("0001", { mine: { why: "dark footer with huge serif", tags: ["web-page", "serif"], categories: ["NAV"], star: true, meta: "" } }));
  a.proposed = { ...(a.proposed || {}), parts: ["footer"], parts_by: "eye" };
  const b = derive(card("0002", { mine: { why: "light poster", tags: ["poster"], categories: ["TYPE"], star: false, meta: "" } }));
  const n = derive({ id: "0003", status: "inbox", mine: null, source: { pins: [] }, dates: { added: "2026-11-28" } });
  saveLibrary({ ...libOf([a, b, n]), dir });
  const t = open(dir);
  assert.deepEqual(t.find({ q: "serif footer" }).cards.map((r) => r.id), ["0001"]);
  assert.equal(t.find({ q: "serif nothinglikethis" }).total, 0, "every word must be found");
  assert.deepEqual(t.find({ part: "footer,nav" }).cards.map((r) => r.id), ["0001"]);
  assert.deepEqual(t.find({ kind: "poster" }).cards.map((r) => r.id), ["0002"]);
  assert.equal(t.find({ star: true }).total, 1);
  assert.deepEqual(t.find({ ask: "some dark footers for a site" }).cards.map((r) => r.id), ["0001"], "plain words: small words left out, plurals read");
  assert.deepEqual(t.find({ ask: "serif footer poster" }).cards.map((r) => r.id).slice(0, 2), ["0001", "0002"], "any asked word counts, more found ranks higher");
  assert.equal(t.find({ ask: "nothinglikethis" }).total, 0);
  assert.equal(t.find({ ask: "poster", context: "a bakery" }).cards[0].id, "0002", "context only lifts, never filters");
  assert.deepEqual(t.find({ ask: "navigation" }).cards.map((r) => r.id), t.find({ ask: "nav" }).cards.map((r) => r.id), "a part's other name reads as the part");
  const near = t.similar("0001");
  assert.equal(near.of.id, "0001");
  assert.ok(!near.cards.some((r) => r.id === "0001"), "never itself");
  assert.equal(t.get("0001").record.id, "0001");
  assert.equal(t.get("0001").how.from, "nothing measured yet");
  assert.match(t.frames("0001").error, /no clip/);
  assert.equal(t.toTag().total, 1, "the new card with no tags waits to be looked at");
  const bad = t.propose({ what: "parts", rows: [{ id: "0001", parts: "hero" }, { id: "0002", parts: "sidebar" }] });
  assert.equal(bad.merged, 0);
  assert.match(bad.problems.join(), /sidebar/);
  assert.deepEqual(open(dir).get("0001").parts, ["footer"], "nothing written when any row is wrong");
  assert.equal(t.propose({ what: "parts", rows: [{ id: "0001", parts: "footer cta" }] }).merged, 1);
  assert.deepEqual(open(dir).get("0001").parts, ["footer", "cta"]);
  const schema = JSON.parse(readFileSync(new URL("../schema/card.schema.json", import.meta.url)));
  assert.deepEqual(schema.properties.mine.properties.parts.items.enum, Object.keys(PARTS));
  assert.deepEqual(schema.properties.kind.properties.value.enum.filter(Boolean), KINDS);
});

test("the MCP server answers initialize, lists its tools and calls one", async () => {
  const { spawn } = await import("node:child_process");
  const dir = mkdtempSync(join(tmpdir(), "taste-mcp-"));
  saveLibrary({ ...libOf([derive(card("0001"))]), dir });
  const talk = async (args, calls) => {
    const p = spawn(process.execPath, [new URL("../bin/mcp.mjs", import.meta.url).pathname, "--library", dir, ...args], { stdio: ["pipe", "pipe", "ignore"], env: { ...process.env, TASTE_CURATE: "" } });
    const replies = [];
    let buf = "";
    const got = new Promise((ok) => p.stdout.on("data", (d) => { buf += d; const lines = buf.split("\n"); buf = lines.pop(); replies.push(...lines.map((l) => JSON.parse(l))); if (replies.length >= calls.length) ok(); }));
    calls.forEach(([method, params], i) => p.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: i + 1, method, params })}\n`));
    await got;
    p.kill();
    return replies.sort((a, b) => a.id - b.id);
  };
  const read = await talk([], [["initialize", { protocolVersion: "2025-06-18" }], ["tools/list", {}], ["tools/call", { name: "taste_find", arguments: { ask: "serif hero" } }], ["tools/call", { name: "taste_propose", arguments: { what: "parts", rows: [] } }], ["tools/call", { name: "taste_get", arguments: { id: "0001", picture: false } }]]);
  assert.equal(read[0].result.serverInfo.name, "taste");
  assert.deepEqual(read[1].result.tools.map((t) => t.name), ["taste_find", "taste_get", "taste_similar"], "by default, only what an agent building something needs");
  assert.equal(JSON.parse(read[2].result.content[0].text).cards[0].id, "0001");
  assert.ok(read[3].result.isError && /--curate/.test(read[3].result.content[0].text), "a curation tool says how to get it");
  const got = JSON.parse(read[4].result.content[0].text);
  assert.ok(got.how && !got.record, "get gives how it works; the whole record only when asked");
  const all = await talk(["--curate"], [["tools/list", {}]]);
  assert.ok(all[0].result.tools.some((t) => t.name === "taste_propose"), "--curate adds every tool");
});

test("the To review inbox: candidates wait apart from the library; a like brings one in for its project; a no is never offered again", async () => {
  const { open } = await import("../src/api.mjs");
  const { candidatesOf } = await import("../src/inbox.mjs");
  const dir = mkdtempSync(join(tmpdir(), "taste-inbox-"));
  saveLibrary({ ...libOf([derive(card("0001", { source: { pins: [], link: "", site: "https://known.example/" } }))]), dir });
  const t = open(dir);
  const rows = candidatesOf("title\tthumbnail\tlink\tsource\tmeta\nA shot\thttps://img.example/a.jpg\thttps://gallery.example/a\tgallery\t\nA site\thttps://img.example/b.jpg\thttps://gallery.example/b\tgallery\t\thttps://studio.example/\nKnown\thttps://img.example/c.jpg\thttps://www.known.example\tgallery\t\n");
  // Each new find's thumbnail is measured from its first bytes (a ranged request), so it holds its place.
  const png = (w, h) => { const b = Buffer.alloc(33); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
  const asked = [];
  const head = async (url, o) => (asked.push(o?.headers?.range), url.endsWith("a.jpg") ? new Response(png(400, 600)) : new Response("nope", { status: 404 }));
  const r = await t.inbox(rows, { project: "bakery", fetchImpl: head });
  assert.deepEqual(r.added, ["0002", "0003"]);
  assert.deepEqual(asked, ["bytes=0-98303", "bytes=0-98303"]);
  assert.equal(viewOf(t.library).cards.find((c) => c.id === "0002").q, 1.5, "its shape travels with the find");
  assert.equal(viewOf(t.library).cards.find((c) => c.id === "0003").q, undefined, "no shape when the thumbnail cannot be read");
  assert.equal(r.known.length, 1, "a link the library has is skipped");
  assert.equal(r.waiting, 2);
  assert.equal(t.find({}).total, 1, "candidates are not in the library");
  assert.equal(t.find({ status: "review" }).total, 2);
  assert.equal(t.toTag().total, 0, "nothing to tag before a like");
  assert.equal(viewOf(t.library).cards.find((c) => c.id === "0002").thumb, "https://img.example/a.jpg");
  const fetchImpl = async () => ({ ok: true, arrayBuffer: async () => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]).buffer });
  const capture = async (url, file) => (writeFileSync(file, "jpg"), null);
  const e = await t.edit([{ id: "0002", status: "active", why: "the crop" }, { id: "0003", status: "removed" }], { fetchImpl, capture });
  assert.deepEqual(e.brought_in, ["0002"]);
  const liked = open(dir).get("0002");
  assert.equal(liked.status, "active");
  assert.deepEqual(liked.projects, ["bakery"]);
  assert.equal(liked.why, "the crop");
  assert.equal(open(dir).find({ project: "bakery" }).total, 1);
  assert.equal((await open(dir).inbox(rows)).added.length, 0, "a no, a like and a known link are never offered again");
  assert.match((await open(dir).inbox(rows)).known.join(), /you said no/);
});

test("recapture: a website's picture is captured again and its measures dropped; the owner's words stay; crops and non-sites are skipped", async () => {
  const { open } = await import("../src/api.mjs");
  const dir = mkdtempSync(join(tmpdir(), "taste-recapture-"));
  mkdirSync(join(dir, "pictures"), { recursive: true });
  writeFileSync(join(dir, "pictures", "0001.jpg"), "old");
  saveLibrary({ ...libOf([
    derive(card("0001", { source: { pins: [], link: "", site: "https://site.example/", captured: "2026-11-01" }, measured_from: { from: "site", ref: "2026-11-01", page: true } })),
    derive(card("0002", { source: { pins: [], link: "", site: "https://crops.example/", states: { hero: "0002-hero.jpg" } } })),
    derive(card("0003")),
  ]), dir });
  const asked = [];
  const capture = async (url, file) => (asked.push(url), writeFileSync(file, "new"), null);
  const r = await open(dir).recapture(["0001", "0002", "0003", "0404"], { capture });
  assert.deepEqual(r.recaptured, ["0001"]);
  assert.equal(r.skipped.length, 3);
  assert.deepEqual(asked, ["https://site.example/"]);
  assert.equal(readFileSync(join(dir, "pictures", "0001.jpg"), "utf8"), "new");
  assert.deepEqual(readdirSync(join(dir, "pictures")), ["0001.jpg"], "no leftover file");
  const c = open(dir).library.cards.get("0001");
  assert.notEqual(c.source.captured, "2026-11-01");
  assert.equal(c.measured_from, undefined, "measured again");
  assert.equal(c.mine.why, "a why");
});

test("shapes: older finds in To review get their thumbnail's shape once; measured ones are skipped", async () => {
  const { open } = await import("../src/api.mjs");
  const dir = mkdtempSync(join(tmpdir(), "taste-shapes-"));
  const find = (id, cand, status = "review") => derive(card(id, { status, mine: null, source: { pins: [], link: cand.link, candidate: cand } }));
  saveLibrary({ ...libOf([
    find("0001", { link: "https://gallery.example/a", thumb: "https://img.example/a.gif" }),
    find("0002", { link: "https://gallery.example/b", thumb: "https://img.example/b.gif", q: 2 }),
    find("0003", { link: "https://gallery.example/c", thumb: "https://img.example/c.gif" }, "removed"),
  ]), dir });
  const gif = (w, h) => { const b = Buffer.alloc(13); b.write("GIF89a", 0, "latin1"); b.writeUInt16LE(w, 6); b.writeUInt16LE(h, 8); return b; };
  const asked = [];
  const fetchImpl = async (url) => (asked.push(url), new Response(gif(300, 100)));
  assert.deepEqual(await open(dir).shapes({ fetchImpl }), { measured: ["0001"], failed: [] });
  assert.deepEqual(asked, ["https://img.example/a.gif"]);
  assert.equal(viewOf(open(dir).library).cards.find((c) => c.id === "0001").q, 0.3333);
  assert.deepEqual(await open(dir).shapes({ fetchImpl }), { measured: [], failed: [] }, "a second run has nothing to do");
});

test("looks: measured colour, tone, shape, density and what leads, as filter words", async () => {
  const { colourName, looksOf, looksMatch } = await import("../src/looks.mjs");
  assert.equal(colourName("#ffffff"), "white");
  assert.equal(colourName("#0a0a09"), "black");
  assert.equal(colourName("#f8423a"), "red");
  assert.equal(colourName("#2f6fe0"), "blue");
  assert.equal(colourName("#f3ead6"), "cream");
  const c = { profile: { image: { traits: { tone: "dark", ground: "#111111", empty: 70, pictures: 5 }, loud: [{ colour: "#f08a24", share: 3 }] } } };
  const l = looksOf(c, { width: 1000, height: 3000 });
  assert.deepEqual(l, { tone: "dark", ground: "black", accents: ["orange"], shape: "long", density: "airy", lead: "type" });
  assert.ok(looksMatch(l, { colour: "orange", tone: "dark" }));
  assert.ok(!looksMatch(l, { ground: "orange" }));
  assert.ok(looksMatch(l, { shape: "long,portrait" }));
});

test("the export is Long Beard's references format: kind, parts, tags, star; a like is only the owner's why", async () => {
  const { exportSlice } = await import("../src/export.mjs");
  const a = derive(card("0001", { mine: { why: "big serif", tags: ["web-page", "serif"], categories: [], star: true, meta: "" }, profile: { image: { traits: {} } } }));
  const b = derive(card("0002", { mine: null, proposed: { board: { why: "a proposed why", tags: ["poster"], categories: [] } }, profile: { image: { traits: {} } } }));
  const lib = { ...libOf([a, b]), dir: mkdtempSync(join(tmpdir(), "taste-export-")) };
  a.source.pins = [{ image_url: "https://i.pinimg.com/originals/aa/bb/cc/x.png", url: "https://pin/1" }];
  b.source.pins = [{ image_url: "https://i.pinimg.com/originals/aa/bb/cc/y.png", url: "https://pin/2" }];
  const { board } = exportSlice(lib, {}, { urls: true });
  assert.match(board, /### 0001\n- link: https:\/\/pin\/1\n- shot: https:\/\/i\.pinimg\.com\/.*\n- kind: site\n- tags: web-page serif\n- like: big serif\n- star: yes/);
  assert.doesNotMatch(board, /like: a proposed why/);
  assert.doesNotMatch(board, /pattern:|topic:/);
});

// test/check-refs.mjs is a copy of the references format's checker (Long Beard's skills/design/scripts/check-refs.mjs).
test("an export passes the references format's checker", async () => {
  const { mkdirSync, writeFileSync: write } = await import("node:fs");
  const { exportSlice } = await import("../src/export.mjs");
  const { check } = await import("./check-refs.mjs");
  const a = derive(card("0001", { mine: { why: "big serif", tags: ["web-page", "serif"], categories: [], star: true, meta: "", parts: ["hero", "nav"] }, profile: { image: { traits: {} } } }));
  a.source.pins = [{ image_url: "https://i.pinimg.com/originals/aa/bb/cc/x.png", url: "https://pin/1" }];
  const dir = mkdtempSync(join(tmpdir(), "taste-refs-"));
  const { board } = exportSlice({ ...libOf([a]), dir }, {}, { urls: true });
  mkdirSync(join(dir, "out"));
  write(join(dir, "out", "board.md"), board);
  const r = check(join(dir, "out"));
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.stars, 1);
});

test("tagging one at a time: look rows set parts and the fixed fields, keep tags; unsure ones are listed first for the owner", async () => {
  const { open } = await import("../src/api.mjs");
  const dir = mkdtempSync(join(tmpdir(), "taste-look-"));
  const a = derive(card("0001", { mine: { why: "big serif", tags: ["web-page", "serif"], categories: ["TYPE"], star: false, meta: "" } }));
  saveLibrary({ ...libOf([a]), dir });
  const t = open(dir);
  assert.equal(t.toTag({ what: "look" }).total, 1);
  const bad = t.propose({ what: "look", rows: [{ id: "0001", parts: "hero", layout: "zigzag", type: "serif", move: "huge word" }] });
  assert.match(bad.problems.join(), /layout zigzag/);
  const ok = t.propose({ what: "look", rows: [{ id: "0001", parts: "hero nav footer", layout: "columns", type: "serif", move: "headline cropped at the right edge", sure: "low" }] });
  assert.deepEqual(ok.problems, []);
  const r = open(dir).get("0001");
  assert.deepEqual(r.parts, ["hero", "nav", "footer"]);
  assert.equal(r.layout, "columns");
  assert.equal(r.unsure, true);
  assert.deepEqual(r.tags, ["web-page", "serif"], "the owner's tags are untouched");
  assert.equal(open(dir).toTag({ what: "look" }).total, 0, "looked at once, not listed again");
  assert.equal(open(dir).find({ layout: "columns", type: "serif" }).total, 1);
  const row = viewOf(open(dir).library).cards[0];
  assert.equal(row.face, "serif");
  assert.equal(row.unsure, true);
});

test("the library folder is configurable: TASTE_LIBRARY wins over the config, except in a TASTE_CONFIG run", async () => {
  const { loadConfig, ROOT } = await import("../src/util.mjs");
  const before = { lib: process.env.TASTE_LIBRARY, conf: process.env.TASTE_CONFIG };
  try {
    delete process.env.TASTE_CONFIG;
    process.env.TASTE_LIBRARY = "../elsewhere/library";
    assert.equal(loadConfig().library, join(ROOT, "..", "elsewhere", "library"), "relative to the app's folder");
    process.env.TASTE_LIBRARY = join(tmpdir(), "my-library");
    assert.equal(loadConfig().library, join(tmpdir(), "my-library"), "absolute as it is");
    process.env.TASTE_CONFIG = "taste.test.config.json";
    assert.equal(loadConfig().library, join(ROOT, "cache", "test", "library"), "a test config keeps its own library");
  } finally {
    for (const [k, v] of [["TASTE_LIBRARY", before.lib], ["TASTE_CONFIG", before.conf]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

test("a card with its own clip moves, and plays it from the library's motion folder", () => {
  const c = derive({ id: "0900", status: "active", mine: { why: "", tags: [], categories: [], star: false, meta: "" }, source: { motion: "0900.mp4", made_with: { tool: "example tool", preset: "Row 01" } }, dates: { added: "2026-01-01" } });
  assert.equal(c.motion, true);
  const r = rowOf(c);
  assert.equal(r.anim, "motion/0900.mp4");
  assert.equal(r.motion, true);
  const gif = rowOf(derive({ id: "0901", status: "active", mine: { gif_url: "https://example.com/a.gif", tags: [] }, source: {}, dates: {} }));
  assert.equal(gif.anim, "https://example.com/a.gif");
});

test("how a reference works: measured values in a short shape, and what was not measured", async () => {
  const { howOf } = await import("../src/how.mjs");
  const page = { ground: "#f4efe6", fonts: ["Serif 700 normal"], traits: { display: "96px", body: "18px", scale: 5.3, pictures: 0, margin: 5.6 }, texts: [{ text: "A headline", face: "Serif", size: "96px", weight: "700", style: "normal", tracking: "normal", leading: "normal", case: "none" }], motion: [{ kind: "transition", on: "a link", property: "color", ms: 300, delay: 0, easing: "ease", iteration: "once", trigger: "hover", uses: 3 }], finish: { shadow: [], blend: [] } };
  const image = { traits: { ground: "#f4efe6", ink: "#111111", empty: 70 }, common: [{ colour: "#f4efe6", share: 70 }], loud: [] };
  const live = howOf({ id: "1", profile: { image, page }, source: { site: "https://studio.example/" } });
  assert.equal(live.from, "the live page and its picture");
  assert.deepEqual(live.type.largest[0], { text: "A headline", face: "Serif", size: "96px", weight: "700", leading: "normal" }, "defaults are left out");
  assert.deepEqual(live.motion[0], { kind: "transition", on: "a link", property: "color", ms: 300, easing: "ease", repeat: "once", trigger: "hover", uses: 3 });
  assert.equal(live.finish, undefined, "an empty finish says nothing");
  assert.deepEqual(live.not_known, []);
  const notYet = howOf({ id: "2", profile: { image, page: null }, source: { site: "https://studio.example/" } });
  assert.match(notYet.not_known.join(), /not measured yet/);
  const clip = howOf({ id: "3", source: { motion: "3.mp4", made_with: { easing: "power4.inOut", loop_seconds: 8, settings: { Lanes: 2 } } } });
  assert.deepEqual(clip.clip, { file: "motion/3.mp4", loop_seconds: 8, easing: "power4.inOut", settings: { Lanes: 2 } });
});

test("the hosted MCP answers only at its secret address, with the read tools", async () => {
  const dir = mkdtempSync(join(tmpdir(), "taste-hosted-"));
  saveLibrary({ ...libOf([derive(card("0001"))]), dir });
  process.env.TASTE_PATH = "Secret-Path-For-Tests_01";
  process.env.TASTE_MCP_LIBRARY = dir;
  const { answer } = await import("../netlify/functions/mcp.mjs");
  const post = (path, body) => answer(new Request(`https://site.example${path}`, { method: "POST", body: JSON.stringify(body) }), { site: "https://site.example" });
  const list = await post("/secret-path-for-tests_01/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).result.tools.map((t) => t.name), ["taste_find", "taste_get", "taste_similar"]);
  const batch = await post("/Secret-Path-For-Tests_01/mcp", [{ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "taste_find", arguments: { ask: "serif" } } }, { jsonrpc: "2.0", method: "notifications/initialized" }]);
  const replies = await batch.json();
  assert.equal(replies.length, 1, "a notification gets no reply");
  assert.equal(JSON.parse(replies[0].result.content[0].text).cards[0].id, "0001");
  assert.equal((await post("/not-the-secret-path-at-all/mcp", { jsonrpc: "2.0", id: 3, method: "tools/list" })).status, 404);
  assert.equal((await post("/secret-path-for-tests_01/mcp", [{ jsonrpc: "2.0", method: "notifications/initialized" }])).status, 202);
  assert.equal((await answer(new Request("https://site.example/secret-path-for-tests_01/mcp"))).status, 405);
  const curate = await post("/secret-path-for-tests_01/mcp", { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "taste_edit", arguments: { edits: [] } } });
  assert.ok((await curate.json()).result.isError, "no curation over the web");
});

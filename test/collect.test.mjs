import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blueskyRows, collect, feedItems, linkItems, liveLink, metaOf, scoreOf, siteFromImage, sitemapItems, strongOf } from "../src/collect.mjs";
import { cropParts, isPick, pickSites } from "../src/picks.mjs";
import { matches } from "../src/export.mjs";
import { applyEdits } from "../src/edits.mjs";
import { rowOf } from "../src/view.mjs";

process.env.TASTE_CACHE = mkdtempSync(join(tmpdir(), "taste-cache-"));
const NOW = new Date("2026-12-02T08:00:00Z");
const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>Studio One</title><link>https://gallery.example/sites/studio-one</link><pubDate>Tue, 01 Dec 2026 00:00:00 +0000</pubDate>
<description><![CDATA[<img src='https://gallery.example/img/one.png'/> <a href="https://studio-one.example/">studio-one.example</a> <a href="https://x.com/someone">x</a>]]></description></item>
<item><title>Old Thing</title><link>https://gallery.example/sites/old</link><pubDate>Mon, 01 Jun 2026 00:00:00 +0000</pubDate><description>old</description></item>
</channel></rss>`;
const SITEMAP = `<urlset><url><loc>https://awards.example/</loc></url><url><loc>https://awards.example/w/two</loc><lastmod>2026-11-30</lastmod></url><url><loc>https://awards.example/w/three</loc><lastmod>2026-12-01</lastmod></url></urlset>`;
const PAGE = (site, extra = "") => `<html><head><meta property="og:title" content="Two by Studio — Winner"><meta property="og:image" content="https://awards.example/two.jpg"></head><body><a href="https://twitter.com/x">t</a><a href="${site}">Visit</a>${extra}</body></html>`;

test("feeds, sitemaps and pages read as rows", () => {
  const items = feedItems(RSS);
  assert.equal(items.length, 2);
  assert.deepEqual([items[0].title, items[0].date, items[0].image], ["Studio One", "2026-12-01", "https://gallery.example/img/one.png"]);
  assert.equal(liveLink(items[0].html, { not: ["gallery.example"] }), "https://studio-one.example/");
  assert.deepEqual(sitemapItems(SITEMAP, { match: "/w/" }).map((r) => r.link), ["https://awards.example/w/three", "https://awards.example/w/two"]);
  assert.equal(metaOf(PAGE("https://two.example/")).image, "https://awards.example/two.jpg");
  assert.equal(siteFromImage("https://g.example/uploads/2026/10/name-studio.com_-1440x800.jpg"), "https://name-studio.com/");
  assert.deepEqual(scoreOf("<p>Design</p> 8.1 Functionality 7.6 <b>Score</b> 7.9"), { score: 7.9, design: 8.1 });
});

test("collect keeps new items, finds live sites, dedups and marks a public signal", async () => {
  const pages = { "https://feed.example/rss": RSS, "https://awards.example/sitemap.xml": SITEMAP, "https://awards.example/w/two": PAGE("https://two.example/"), "https://awards.example/w/three": PAGE("https://studio-one.example/") };
  const fetchImpl = async (u) => ({ ok: !!pages[u], status: pages[u] ? 200 : 404, text: async () => pages[u] || "" });
  const sources = [
    { name: "Editors", type: "rss", url: "https://feed.example/rss", site: "description", signal: "editor" },
    { name: "Awards", type: "sitemap", url: "https://awards.example/sitemap.xml", match: "/w/", site: "page", signal: "award" },
  ];
  const known = new Map([["two.example", { id: "0007", status: "removed" }]]);
  const r = await collect(sources, { known, since: 5, now: NOW.getTime(), fetchImpl });
  assert.deepEqual(r.report, { Editors: { found: 1 }, Awards: { found: 2 } });
  // two.example is already in the library (removed): left out. studio-one is featured twice: one row, strong.
  assert.equal(r.candidates.length, 1);
  const c = r.candidates[0];
  assert.equal(c.site, "https://studio-one.example/");
  assert.equal(c.from, "Awards");
  assert.deepEqual(c.also, ["Editors"]);
  assert.equal(c.strong, true);
});

test("a bot check is reported and skipped, never worked around", async () => {
  const fetchImpl = async () => ({ ok: true, status: 200, text: async () => "<title>Just a moment...</title>" });
  const r = await collect([{ name: "Walled", type: "rss", url: "https://walled.example/feed", signal: "editor" }], { now: NOW.getTime(), fetchImpl });
  assert.match(r.report.Walled.error, /bot check/);
  assert.equal(r.candidates.length, 0);
});

test("Bluesky posts that link a site carry their likes", () => {
  const feed = { feed: [
    { post: { uri: "at://did:x/app.bsky.feed.post/abc", author: { handle: "maker.example" }, likeCount: 120, repostCount: 9, record: { createdAt: "2026-12-01T10:00:00Z" }, embed: { external: { uri: "https://new-site.example/", title: "New site", thumb: "https://cdn.example/t.jpg" } } } },
    { post: { uri: "at://did:x/app.bsky.feed.post/def", author: { handle: "maker.example" }, likeCount: 3, record: { createdAt: "2026-12-01T10:00:00Z" }, embed: { external: { uri: "https://youtube.com/watch?v=1" } } } },
  ] };
  const rows = blueskyRows(feed, { handle: "maker.example", since: 3, now: NOW.getTime(), minLikes: 50 });
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].signal, { type: "likes", likes: 120, reposts: 9, top: true });
  assert.equal(strongOf(rows[0]), true);
});

test("a press that changes nothing on screen is not a menu", async () => {
  const dir = mkdtempSync(join(tmpdir(), "taste-lib-"));
  const lib = { dir, cards: new Map(), state: { schema: 1, next: null } };
  const shoot = async (url, file, how) => {
    if (how.click) { mkdirSync(file, { recursive: true }); writeFileSync(join(file, "01-00000ms.jpg"), "gate"); writeFileSync(join(file, "02-01500ms.jpg"), "gate"); return null; }
    if (how.frames) return "no frames";
    writeFileSync(file, "jpg");
    return null;
  };
  const r = await pickSites(lib, [{ site: "https://gate.example/", states: ["phone", "menu"] }], { shoot, now: NOW });
  assert.deepEqual(r.states["0001"], ["phone"]);
});

test("a pick goes straight in, marked, with its states; keeping makes it yours; removed is never picked again", async () => {
  const dir = mkdtempSync(join(tmpdir(), "taste-lib-"));
  const lib = { dir, cards: new Map(), state: { schema: 1, next: null } };
  const shot = [];
  const shoot = async (url, file, how) => {
    shot.push(how);
    if (how.click && !how.click.startsWith("button[aria")) return "no visible element";
    if (how.click) { mkdirSync(file, { recursive: true }); writeFileSync(join(file, "01-00000ms.jpg"), "closed"); writeFileSync(join(file, "02-01500ms.jpg"), "menu open, a longer screen"); return null; }
    if (how.frames) return null;
    writeFileSync(file, "jpg");
    return null;
  };
  const clip = (frames, file) => { writeFileSync(file, "mp4"); return null; };
  const r = await pickSites(lib, [{ site: "https://pick.example/", link: "https://awards.example/w/pick", from: "Awards", signal: { type: "award" }, why: "type set huge over a grid", states: ["phone", "menu", "scroll"] }], { run: "daily-2026-12-02", shoot, clip, now: NOW });
  assert.deepEqual(r.picked, ["0001"]);
  const c = lib.cards.get("0001");
  assert.equal(c.status, "active");
  assert.equal(c.mine, null);
  assert.equal(c.kind.value, "site");
  assert.deepEqual(c.source.picked, { from: "Awards", link: "https://awards.example/w/pick", signal: { type: "award" }, why: "type set huge over a grid", run: "daily-2026-12-02", date: "2026-12-02" });
  assert.deepEqual(c.source.states, { phone: "0001-phone.jpg", menu: "0001-menu.jpg", scroll: "0001-scroll.mp4" });
  assert.ok(existsSync(join(dir, "motion", "0001-scroll.mp4")));
  assert.equal(isPick(c), true);
  assert.equal(matches(c, { picked: true }), true);
  assert.equal(rowOf(c).picked.signal, "award");
  assert.deepEqual(rowOf(c).states.map((s) => s.k), ["phone", "menu", "scroll"]);
  applyEdits(lib, [{ id: "0001", status: "active" }], { now: NOW });
  assert.equal(isPick(lib.cards.get("0001")), false, "kept: it is the owner's now");
  applyEdits(lib, [{ id: "0001", status: "removed" }], { now: NOW });
  const again = await pickSites(lib, [{ site: "https://pick.example" }], { shoot, clip, now: NOW });
  assert.equal(again.picked.length, 0);
  assert.match(again.known[0], /removed/);
});

test("a pick keeps only the states asked for: none by default, an entry clip only when the page moves", async () => {
  const dir = mkdtempSync(join(tmpdir(), "taste-lib-"));
  const lib = { dir, cards: new Map(), state: { schema: 1, next: null } };
  const shot = [];
  // A page that animates as it arrives on moves.example, and holds still on still.example.
  const shoot = async (url, file, how) => {
    shot.push(how);
    if (!how.frames) { writeFileSync(file, "jpg"); return null; }
    mkdirSync(file, { recursive: true });
    for (let i = 0; i < how.frames; i++) writeFileSync(join(file, `${String(i + 1).padStart(2, "0")}.jpg`), url.includes("moves") && i < 8 ? "x".repeat(100 + i * 10) : "settled");
    return null;
  };
  const kept = [];
  const clip = (frames, file) => { kept.push(readdirSync(frames).length); writeFileSync(file, "mp4"); return null; };
  const r = await pickSites(lib, [{ site: "https://plain.example/" }], { shoot, clip, now: NOW });
  assert.deepEqual(r.states["0001"], []);
  assert.equal(lib.cards.get("0001").source.states, undefined);
  assert.equal(shot.length, 1, "only the full page");
  const e = await pickSites(lib, [{ site: "https://moves.example/", states: ["entry"] }], { shoot, clip, now: NOW });
  assert.deepEqual(lib.cards.get(e.picked[0]).source.states, { entry: `${e.picked[0]}-entry.mp4` });
  assert.equal(shot.at(-1).scroll, undefined, "entry records the page arriving, no scroll");
  assert.equal(kept.at(-1), 12, "cut a beat after the last change");
  const s = await pickSites(lib, [{ site: "https://still.example/", states: ["entry"] }], { shoot, clip, now: NOW });
  assert.deepEqual(s.states[s.picked[0]], [], "a page that does not move keeps no entry clip");
});

test("a listing page gives its item links once each, in page order, and a source's part rides on its rows", async () => {
  const html = `<a href="/hero/one">1</a><a href="/hero/two?x=1">2</a><a href="/hero/one">1 again</a><a href="/hero/">all</a><a href="https://other.example/hero/x">off</a>`;
  assert.deepEqual(linkItems(html, { match: "/hero/", base: "https://heroes.example/" }).map((r) => r.link), ["https://heroes.example/hero/one", "https://heroes.example/hero/two"]);
  const fetchImpl = async (u) => ({ ok: true, status: 200, text: async () => (u === "https://heroes.example/" ? html : `<meta property="og:title" content="A hero"><a href="https://live.example/?via=heroes">live</a>`) });
  const r = await collect([{ name: "Heroes", type: "links", url: "https://heroes.example/", match: "/hero/", page: true, site: "page", signal: "editor", part: "hero" }], { fetchImpl, now: new Date("2026-12-02T08:00:00Z") });
  assert.equal(r.candidates[0].part, "hero");
  assert.equal(r.candidates[0].site, "https://live.example/");
});

test("a pick keeps the parts it is good at as crops on its one card, in page order, before its states", async () => {
  const dir = mkdtempSync(join(tmpdir(), "taste-lib-"));
  const lib = { dir, cards: new Map(), state: { schema: 1, next: null } };
  const shoot = async (url, file, how) => { if (how.frames || how.click) return "no"; writeFileSync(file, "jpg"); return null; };
  await pickSites(lib, [{ site: "https://parts.example/", states: ["phone"] }], { shoot, now: NOW });
  const cut = (src, dest) => { writeFileSync(dest, "crop"); return null; };
  const parts = { hero: "", gallery: "", footer: "", mobile: "" };
  let r = cropParts(lib, "0001", [{ part: "footer", top: 90, bottom: 100 }, { part: "hero", top: 0, bottom: 12 }, { part: "mobile", top: 0, bottom: 5 }, { part: "hero", top: 40, bottom: 30 }], { parts, cut });
  assert.deepEqual(r.cropped, ["footer", "hero"]);
  assert.equal(r.problems.length, 2);
  r = cropParts(lib, "0001", [{ part: "gallery", top: 40, bottom: 60 }], { parts, cut });
  const c = lib.cards.get("0001");
  assert.deepEqual(Object.keys(c.source.states), ["hero", "gallery", "footer", "phone"]);
  assert.equal(c.source.states.gallery, "0001-gallery.jpg");
  assert.deepEqual(c.proposed.parts, ["footer", "hero", "gallery"]);
  assert.equal(lib.cards.size, 1);
  assert.deepEqual(rowOf(c, {}).states.map((s) => s.k), ["hero", "gallery", "footer", "phone"]);
});

test("a part from one moment of a clip: a GIF's menu, open halfway, becomes the card's menu picture", async () => {
  const dir = mkdtempSync(join(tmpdir(), "taste-lib-"));
  const lib = { dir, cards: new Map([["0007", { id: "0007", status: "active", mine: { why: "w", tags: ["web-hero"], categories: [], star: false, meta: "" }, source: { pins: [] }, dates: {} }]]), state: { schema: 1, next: null } };
  const seen = [];
  const cut = (src, dest, top, bottom, at) => { seen.push({ src, top, bottom, at }); writeFileSync(dest, "frame"); return null; };
  const parts = { hero: "", menu: "" };
  let r = cropParts(lib, "0007", [{ part: "menu", at: 3.2 }], { parts, cut });
  assert.match(r.problems[0], /no clip/, "a moment needs the clip look left");
  r = cropParts(lib, "0007", [{ part: "menu", at: 3.2 }, { part: "menu", at: -1 }], { parts, cut, clip: "/clips/0007-clip.gif" });
  assert.deepEqual(r.cropped, ["menu"]);
  assert.equal(r.problems.length, 1);
  assert.deepEqual(seen, [{ src: "/clips/0007-clip.gif", top: 0, bottom: 100, at: 3.2 }], "the whole frame at that second");
  const c = lib.cards.get("0007");
  assert.deepEqual(c.source.states, { menu: "0007-menu.jpg" });
  assert.deepEqual(Object.keys(c.source.crop_tops), ["menu"]);
  assert.equal(c.mine.parts, undefined, "the owner's parts are never written");
});

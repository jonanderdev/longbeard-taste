import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addPins, derive } from "../src/cards.mjs";
import { applyEdits } from "../src/edits.mjs";
import { refreshFamilies } from "../src/families.mjs";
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
const empty = () => ({ cards: new Map(), families: { families: {} }, state: { schema: 1, next: null } });
const card = (id, extra = {}) => ({ id, key: `k${id}`.padEnd(12, "0"), status: "active", mine: { why: "a why", tags: ["web-hero", "serif"], categories: ["HERO"], star: false, meta: "" }, source: { pins: [], link: "" }, dates: { added: "2026-11-21" }, ...extra });
const libOf = (cards, families = {}) => ({ ...empty(), cards: new Map(cards.map((c) => [c.id, c])), families: { families } });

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

test("edits: why, tags, categories, star and family change; a new word is kept and named", () => {
  const lib = libOf([card("0001")], { F01: { name: "Quiet", members: [] }, F02: { name: "", members: [] } });
  const r = applyEdits(lib, [{ id: "0001", why: " big serif ", tags: ["web-hero", "serif", "brutalistt"], categories: ["type", "hero"], star: true, family: "F02" }], { now: NOW });
  const c = lib.cards.get("0001");
  assert.deepEqual(r.cards, ["0001"]);
  assert.equal(c.mine.why, "big serif");
  assert.deepEqual(c.mine.tags, ["web-hero", "serif", "brutalistt"]);
  assert.deepEqual(c.mine.categories, ["TYPE", "HERO"]);
  assert.equal(c.mine.star, true);
  assert.deepEqual(c.family, { id: "F02", status: "placed", by: "you", confidence: 1, since: "2026-11-28" });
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

test("edits: an unknown card or family is skipped, a family can be renamed, a family can be cleared", () => {
  const lib = libOf([card("0001", { family: { id: "F01", status: "proposed" } })], { F01: { name: "", members: ["0001"], proposed_name: "x" } });
  const r = applyEdits(lib, [{ id: "9999", star: true }, { family: "F09", name: "Nope" }, { family: "F01", name: " Quiet serif " }, { id: "0001", family: "F07" }], { now: NOW });
  assert.deepEqual(r.skipped, ["9999: no such card", "family F09: no such family"]);
  assert.equal(lib.families.families.F01.name, "Quiet serif");
  assert.equal(lib.families.families.F01.proposed_name, undefined);
  assert.equal(lib.cards.get("0001").family.id, "F01", "an unknown family leaves the card's family as it was");
  applyEdits(lib, [{ id: "0001", family: null }], { now: NOW });
  assert.equal(lib.cards.get("0001").family, undefined);
});

test("families follow the cards; an empty family is dropped only when it has no name", () => {
  const cards = new Map([["0001", card("0001", { family: { id: "F01" } })], ["0002", card("0002", { family: { id: "F01" }, status: "removed" })]]);
  const families = { families: { F01: { name: "A", members: [] }, F02: { name: "Kept", members: ["x"] }, F03: { name: "", members: ["y"] } } };
  refreshFamilies(families, cards);
  assert.deepEqual(families.families.F01.members, ["0001"]);
  assert.equal(families.families.F01.size, 1);
  assert.deepEqual(families.families.F02.members, []);
  assert.equal(families.families.F03, undefined);
});

test("the dashboard's view: Pinterest's 236 px JPEG as the picture, removed cards left out, saved and read back", () => {
  assert.equal(thumbOf("https://i.pinimg.com/originals/f6/e5/d4/f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1.png"), "https://i.pinimg.com/236x/f6/e5/d4/f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1.jpg");
  assert.equal(thumbOf(undefined), null);
  const dir = mkdtempSync(join(tmpdir(), "taste-lib-"));
  const lib = { ...libOf([card("0001", { source: { pins: [{ url: "https://www.pinterest.com/pin/1/", image_url: "https://i.pinimg.com/originals/aa/bb/cc/aabbcc.jpg", width: 800, height: 600 }] } }), card("0002", { status: "removed" })], { F01: { name: "Quiet", members: ["0001"] } }), dir };
  saveLibrary(lib);
  const v = viewOf(loadLibrary(dir), { name: "test" });
  assert.equal(v.format, "taste-library");
  assert.deepEqual(v.cards.map((r) => r.id), ["0001"]);
  assert.equal(v.cards[0].thumb, "https://i.pinimg.com/236x/aa/bb/cc/aabbcc.jpg");
  assert.equal(v.cards[0].link, "https://www.pinterest.com/pin/1/");
  assert.deepEqual(v.families.F01, { name: "Quiet", description: "", size: 1 });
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

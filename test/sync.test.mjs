import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reconcile } from "../src/reconcile.mjs";
import { plan, captionOf, recordOf } from "../src/desired.mjs";
import { readSection, boardOf } from "../src/board.mjs";
import { keyOf } from "../src/pinterest.mjs";
import { batches, RUNTIME } from "../src/outbox.mjs";
import { client, RateLimited } from "../src/figma-rest.mjs";
import { kindOf, lbTags, readCats } from "../src/vocab.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";

process.env.TASTE_CACHE = mkdtempSync(join(tmpdir(), "taste-cache-"));
const config = { figma: { file_key: "FILE", pages: { Library: "active", Archive: "archived" }, inbox: "00 · INBOX", family_prefix: "F" }, families: { spread: 0.52, min: 3 } };
const NOW = new Date("2026-11-21T10:00:00Z");
const LATER = new Date("2026-11-28T10:00:00Z");

// A board card as the REST API gives it.
function cardNode(num, key, { id = `8:${num}`, hash = `h${num}`, why = "a why", tags = "web-hero  serif-display  airy", cats = "HERO", meta = `#${num}`, caption, record } = {}) {
  return {
    id,
    name: `ref-${num} · ${key} [L1]`,
    type: "FRAME",
    children: [
      { id: `${id}i`, name: "image", type: "RECTANGLE", fills: [{ type: "IMAGE", imageRef: hash, scaleMode: "STRETCH", imageTransform: [[0.2, 0, 0.1], [0, 0.3, 0.2]] }] },
      { id: `${id}w`, name: "why", type: "TEXT", characters: why },
      { id: `${id}t`, name: "tags", type: "TEXT", characters: tags },
      { id: `${id}c`, name: "cats", type: "TEXT", characters: cats },
      { id: `${id}m`, name: "meta", type: "TEXT", characters: meta },
      ...(caption !== undefined ? [{ id: `${id}x`, name: "taste", type: "TEXT", characters: caption }] : []),
    ],
    ...(record ? { sharedPluginData: { taste: { record } } } : {}),
  };
}
const section = (id, name, cards) => ({ id, name, type: "SECTION", children: [{ id: `${id}c`, name: "content", type: "FRAME", children: [{ id: `${id}m`, name: "masonry", type: "FRAME", children: [{ id: `${id}k1`, name: "col 1", type: "FRAME", height: 100, children: cards }] }] }] });
const boardFrom = (sections) => boardOf(sections.map(([page, s]) => readSection(s, page)));
const pinsOf = (list) => {
  const byKey = new Map();
  for (const p of list) byKey.set(p.key, [...(byKey.get(p.key) || []), { title: "", description: "", alt_text: "", link: "", section: "", colour: "", url: "", ...p }]);
  return { byKey, problems: [] };
};
const empty = () => ({ cards: new Map(), families: { families: {} }, state: { schema: 1, next: null } });
const step = (library, board, pins, now = NOW) => {
  const r = reconcile({ library, board, pins, now, config });
  return { ...r, library: { ...library, cards: r.cards, state: r.state } };
};

test("pins and cards meet on the image key in the card's name", () => {
  assert.equal(keyOf("https://i.pinimg.com/originals/0c/1d/2e/0c1d2e3f4a5baa00bb11cc22dd33ee44.jpg"), "0c1d2e3f4a5b");
  assert.equal(keyOf("https://example.com/x.jpg"), null);
});

test("first run: every card on the board is added, and a pin with no card goes to the Inbox", () => {
  const board = boardFrom([["Library", section("1:1", "01 · HERO", [cardNode("0001", "aaaaaaaaaaaa"), cardNode("0002", "bbbbbbbbbbbb")])]]);
  const pins = pinsOf([{ id: "p1", key: "aaaaaaaaaaaa", image_url: "https://i.pinimg.com/originals/aa/aaaaaaaaaaaa1.jpg", link: "https://site.example" }, { id: "p9", key: "cccccccccccc", title: "Movie poster", image_url: "https://i.pinimg.com/originals/cc/cccccccccccc1.jpg" }]);
  const { changes, cards } = step(empty(), board, pins);
  assert.deepEqual(changes.added, ["0001", "0002"]);
  assert.deepEqual(changes.new_pins, ["0003"]);
  const c1 = cards.get("0001");
  assert.equal(c1.status, "active");
  assert.equal(c1.source.link, "https://site.example");
  assert.equal(c1.figma.image_hash, "h0001");
  assert.deepEqual(c1.mine.tags, ["web-hero", "serif-display", "airy"]);
  assert.deepEqual(c1.kind, { value: "site", by: "tags" });
  const inbox = cards.get("0003");
  assert.equal(inbox.status, "inbox");
  assert.equal(inbox.figma, null);
  assert.deepEqual(inbox.kind, { value: "poster", by: "text" });
});

test("diff: changed, moved and deleted are each found, and a deleted card is kept as removed", () => {
  const b1 = boardFrom([["Library", section("1:1", "01 · HERO", [cardNode("0001", "aaaaaaaaaaaa"), cardNode("0002", "bbbbbbbbbbbb"), cardNode("0003", "cccccccccccc")])], ["Library", section("1:2", "02 · LAYOUT", [])]]);
  const r1 = step(empty(), b1, pinsOf([]));
  r1.library.cards.get("0001").profile = { shot: "x", image: { traits: {} } };
  // 0001: new picture · 0002: moved to LAYOUT · 0003: deleted.
  const b2 = boardFrom([["Library", section("1:1", "01 · HERO", [cardNode("0001", "aaaaaaaaaaaa", { hash: "NEW" })])], ["Library", section("1:2", "02 · LAYOUT", [cardNode("0002", "bbbbbbbbbbbb")])]]);
  const r2 = step(r1.library, b2, pinsOf([]), LATER);
  assert.deepEqual(r2.changes.changed, ["0001"]);
  assert.deepEqual(r2.changes.moved, ["0002"]);
  assert.deepEqual(r2.changes.removed, ["0003"]);
  assert.equal(r2.cards.get("0003").status, "removed");
  assert.equal(r2.cards.get("0003").dates.removed, "2026-11-28");
  assert.equal(r2.cards.get("0001").profile, undefined, "a new picture is measured again");
  assert.equal(r2.cards.get("0002").figma.section, "02 · LAYOUT");
});

test("diff: a card deleted on the board is not added back from its pin", () => {
  const pins = pinsOf([{ id: "p1", key: "aaaaaaaaaaaa", image_url: "u" }]);
  const r1 = step(empty(), boardFrom([["Library", section("1:1", "01 · HERO", [cardNode("0001", "aaaaaaaaaaaa")])]]), pins);
  const r2 = step(r1.library, boardFrom([["Library", section("1:1", "01 · HERO", [])]]), pins);
  assert.deepEqual(r2.changes.removed, ["0001"]);
  assert.deepEqual(r2.changes.new_pins, []);
  const r3 = step(r2.library, boardFrom([["Library", section("1:1", "01 · HERO", [])]]), pins);
  assert.deepEqual(r3.changes.new_pins, []);
  assert.equal(r3.cards.size, 1);
});

test("diff: a renamed card is still the same card, found by its hidden record", () => {
  const r1 = step(empty(), boardFrom([["Library", section("1:1", "01 · HERO", [cardNode("0001", "aaaaaaaaaaaa")])]]), pinsOf([]));
  const renamed = cardNode("0777", "aaaaaaaaaaaa", { id: "9:9", record: JSON.stringify({ id: "0001", family: null, version: 1 }) });
  const r2 = step(r1.library, boardFrom([["Library", section("1:1", "01 · HERO", [renamed])]]), pinsOf([]));
  assert.deepEqual(r2.changes.removed, []);
  assert.deepEqual(r2.changes.added, []);
  assert.equal(r2.cards.get("0001").figma.node_id, "9:9");
});

test("ownership: your edits on the board win, and the sync never writes your text", () => {
  const r1 = step(empty(), boardFrom([["Library", section("1:1", "01 · HERO", [cardNode("0001", "aaaaaaaaaaaa")])]]), pinsOf([]));
  // The JSON's own fields are set, then you edit the why, tags and cats on the board.
  const c = r1.library.cards.get("0001");
  c.profile = { shot: "cache/images/0001.jpg", image: { traits: { tone: "light", empty: 60, loud: 2, busy: 3 } } };
  c.dates.measured = "2026-11-21";
  c.family = { id: "F01", status: "proposed", by: "assign", confidence: 0.7 };
  const edited = cardNode("0001", "aaaaaaaaaaaa", { why: "my words", tags: "poster  condensed", cats: "★  TYPE  ·  HERO" });
  const r2 = step(r1.library, boardFrom([["Library", section("1:1", "01 · HERO", [edited])]]), pinsOf([]), LATER);
  const after = r2.cards.get("0001");
  assert.equal(after.mine.why, "my words");
  assert.deepEqual(after.mine.tags, ["poster", "condensed"]);
  assert.deepEqual(after.mine.categories, ["TYPE", "HERO"]);
  assert.equal(after.mine.star, true);
  assert.deepEqual(after.kind, { value: "poster", by: "tags" });
  // The JSON's fields survive your edit.
  assert.deepEqual(after.profile, c.profile);
  assert.equal(after.dates.measured, "2026-11-21");
  assert.equal(after.family.id, "F01");
  // And the ops for the board touch only the caption and the record: never why, tags, cats or meta.
  const b = boardFrom([["Library", section("1:1", "01 · HERO", [edited])]]);
  const { ops } = plan({ cards: r2.cards, board: b, families: { families: {} }, config, date: "2026-11-28" });
  assert.deepEqual([...new Set(ops.map((o) => o.t))].sort(), ["cap", "rec"]);
  assert.ok(!/why|tags|cats|meta/.test(RUNTIME.match(/function caption[\s\S]*?\n}/)[0].replace(/name === "taste"/, "")), "the caption writer only looks for the taste node");
});

test("ownership: a card you move into a family section takes that family, placed", () => {
  const r1 = step(empty(), boardFrom([["Library", section("1:1", "00 · INBOX", [cardNode("0001", "aaaaaaaaaaaa")])]]), pinsOf([]));
  assert.equal(r1.cards.get("0001").status, "inbox");
  r1.library.cards.get("0001").family = { id: "F02", status: "proposed", by: "assign", confidence: 0.8 };
  const r2 = step(r1.library, boardFrom([["Library", section("1:5", "F07 · Quiet serif", [cardNode("0001", "aaaaaaaaaaaa")])]]), pinsOf([]));
  assert.deepEqual(r2.cards.get("0001").family, { id: "F07", status: "placed", by: "section", confidence: 1 });
  assert.equal(r2.cards.get("0001").status, "active");
});

test("idempotent: once the board shows what the plan asked for, a second run asks for nothing and writes nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "taste-"));
  try {
    const nodes = [cardNode("0001", "aaaaaaaaaaaa"), cardNode("0002", "bbbbbbbbbbbb")];
    const board1 = boardFrom([["Library", section("1:1", "01 · HERO", nodes)]]);
    const lib0 = { ...empty(), dir };
    const r1 = step(lib0, board1, pinsOf([]));
    const p1 = plan({ cards: r1.cards, board: board1, families: { families: {} }, config, date: "2026-11-21" });
    assert.equal(p1.ops.length, 4);
    saveLibrary({ ...r1.library, dir });
    // The board after the ops are applied: each card has its caption and record.
    const applied = [cardNode("0001", "aaaaaaaaaaaa", { caption: captionOf(r1.cards.get("0001")), record: recordOf(r1.cards.get("0001")) }), cardNode("0002", "bbbbbbbbbbbb", { caption: captionOf(r1.cards.get("0002")), record: recordOf(r1.cards.get("0002")) })];
    const board2 = boardFrom([["Library", section("1:1", "01 · HERO", applied)]]);
    const lib1 = loadLibrary(dir);
    const r2 = step(lib1, board2, pinsOf([]), LATER);
    const p2 = plan({ cards: r2.cards, board: board2, families: { families: {} }, config, date: "2026-11-28" });
    assert.deepEqual(p2.ops, []);
    assert.deepEqual(r2.changes.added.concat(r2.changes.changed, r2.changes.moved, r2.changes.removed, r2.changes.new_pins), []);
    assert.deepEqual(saveLibrary({ ...r2.library, dir }), [], "no file rewritten");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("place: without --place the Inbox moves are listed only; with it they are ops, from the Inbox only", () => {
  const r1 = step(empty(), boardFrom([["Library", section("1:1", "00 · INBOX", [cardNode("0001", "aaaaaaaaaaaa")])]]), pinsOf([]));
  r1.cards.get("0001").family = { id: "F03", status: "proposed", by: "assign", confidence: 0.61 };
  const board = boardFrom([["Library", section("1:1", "00 · INBOX", [cardNode("0001", "aaaaaaaaaaaa")])]]);
  const dry = plan({ cards: r1.cards, board, families: { families: { F03: { name: "Grain" } } }, config, date: "x" });
  assert.equal(dry.moves.length, 1);
  assert.ok(!dry.ops.some((o) => o.t === "mv"));
  const wet = plan({ cards: r1.cards, board, families: { families: { F03: { name: "Grain" } } }, config, place: true, date: "x" });
  assert.deepEqual(wet.ops.filter((o) => o.t === "sec" || o.t === "mv").map((o) => [o.t, o.to || o.fam, o.from]), [["sec", "F03", undefined], ["mv", "F03 ·", ["00 · INBOX"]]]);
});

test("new pins become create ops in the Inbox, with an Inbox section when there is none", () => {
  const board = boardFrom([["Library", section("1:1", "01 · HERO", [])]]);
  const r = step(empty(), board, pinsOf([{ id: "p1", key: "dddddddddddd", title: "A website", image_url: "https://i.pinimg.com/originals/dd/dddddddddddd.gif" }]));
  const { ops } = plan({ cards: r.cards, board, families: { families: {} }, config, date: "2026-11-21", imageInfo: () => ({ path: "x", width: 600, height: 900 }) });
  assert.deepEqual(ops.map((o) => o.t), ["inbox", "new"]);
  assert.equal(ops[1].h, 450);
  assert.equal(ops[1].gif, "https://i.pinimg.com/originals/dd/dddddddddddd.gif");
  assert.match(ops[1].name, /^ref-0001 · dddddddddddd/);
});

test("outbox: batches stay under the use_figma limits, one page each", () => {
  const ops = [];
  for (let i = 0; i < 700; i++) ops.push({ page: i % 2 ? "Library" : "Archive", t: "cap", n: `8:${i}`, s: "x".repeat(120) });
  const list = batches(ops, { Library: "33:20", Archive: "0:1" });
  assert.ok(list.every((b) => b.code.length < 50000 && b.ops.length <= 400));
  assert.equal(list.reduce((t, b) => t + b.ops.length, 0), 700);
  assert.ok(list.every((b) => new Set(b.ops.map(() => b.page)).size === 1));
});

test("resume: a rate limit with a long Retry-After stops the run; the sections read so far are kept", async () => {
  const { readRest } = await import("../src/read.mjs");
  const calls = [];
  let limited = true;
  const file = { version: "v1", lastModified: "2026-11-21T10:00:00Z", document: { children: [{ id: "33:20", name: "Library", children: [{ id: "1:1", type: "SECTION", name: "01" }, { id: "1:2", type: "SECTION", name: "02" }] }] } };
  const fetchImpl = async (url) => {
    calls.push(url.replace("https://api.figma.com", ""));
    const body = (x) => ({ ok: true, status: 200, headers: new Map(), text: async () => JSON.stringify(x) });
    if (url.includes("depth=2")) return body(file);
    if (url.includes("1%3A1")) return body({ nodes: { "1:1": { document: section("1:1", "01", [cardNode("0001", "aaaaaaaaaaaa")]) } } });
    if (limited) return { ok: false, status: 429, headers: new Map([["retry-after", "600"], ["x-figma-plan-tier", "pro"]]), text: async () => "" };
    return body({ nodes: { "1:2": { document: section("1:2", "02", [cardNode("0002", "bbbbbbbbbbbb")]) } } });
  };
  const rest = client({ token: "t", fetchImpl, wait: async () => {}, perMinute: { 1: 6000, 2: 6000 } });
  await assert.rejects(readRest(rest, { figma: { file_key: "K", pages: { Library: "active" } } }), (e) => e instanceof RateLimited && e.retryAfter === 600 && e.progress.read === 1);
  // The next run: section 1 comes from cache, only section 2 is asked for.
  limited = false;
  calls.length = 0;
  const rest2 = client({ token: "t", fetchImpl, wait: async () => {}, perMinute: { 1: 6000, 2: 6000 } });
  const r = await readRest(rest2, { figma: { file_key: "K", pages: { Library: "active" } } });
  assert.equal(r.fromCache, 1);
  assert.equal(calls.filter((c) => c.includes("/nodes")).length, 1);
  assert.deepEqual(r.board.cards.map((c) => c.num), ["0001", "0002"]);
});

test("throttle: requests are spaced to the tier's per-minute limit, and a short Retry-After is waited out", async () => {
  const waits = [];
  let n = 0;
  const fetchImpl = async () => (++n === 1 ? { ok: false, status: 429, headers: new Map([["retry-after", "3"]]), text: async () => "" } : { ok: true, status: 200, headers: new Map(), text: async () => "{}" });
  const rest = client({ token: "t", fetchImpl, wait: async (ms) => waits.push(ms), perMinute: { 1: 12, 2: 40 } });
  await rest.file("K");
  await rest.file("K");
  assert.ok(waits.includes(3000), "waited out the Retry-After");
  assert.ok(waits.some((ms) => ms > 4000 && ms <= 5000), "spaced to 12 a minute");
});

test("vocabulary: the board's words read into a kind, star, categories and Long Beard's tag fields", () => {
  assert.deepEqual(readCats("★  TYPE  ·  IMAGERY"), { star: true, categories: ["TYPE", "IMAGERY"] });
  assert.deepEqual(kindOf({ tags: ["logo-mark"] }), { kind: "brand", by: "tags" });
  assert.deepEqual(kindOf({ tags: [], text: "Mobile app onboarding" }), { kind: "app", by: "text" });
  const t = lbTags(["web-hero", "split-screen", "serif-display", "warm-neutrals", "portrait"]);
  assert.deepEqual(t, { picture: ["photo"], type: ["serif"], layout: ["split"], colour: ["muted"], photo: ["colour"] });
});

test("the token is never in what the client logs or throws", async () => {
  const lines = [];
  const fetchImpl = async () => ({ ok: false, status: 403, headers: new Map(), text: async () => "Invalid token" });
  const rest = client({ token: "figd_SECRET123", fetchImpl, wait: async () => {}, log: (s) => lines.push(s) });
  await assert.rejects(rest.file("K"), (e) => !String(e.message).includes("SECRET123"));
  assert.ok(!lines.join("").includes("SECRET123"));
});

test("resume: an edit to the file (lastModified moves, version does not) makes the next read start fresh", async () => {
  const { readRest } = await import("../src/read.mjs");
  let modified = "2026-11-21T11:00:00Z";
  let nodeCalls = 0;
  const fetchImpl = async (url) => {
    const body = (x) => ({ ok: true, status: 200, headers: new Map(), text: async () => JSON.stringify(x) });
    if (url.includes("depth=2")) return body({ version: "same", lastModified: modified, document: { children: [{ id: "33:20", name: "Library", children: [{ id: "7:1", type: "SECTION", name: "01" }] }] } });
    nodeCalls++;
    return body({ nodes: { "7:1": { document: section("7:1", "01", [cardNode("0001", "aaaaaaaaaaaa")]) } } });
  };
  const cfg = { figma: { file_key: "K", pages: { Library: "active" } } };
  const read = () => readRest(client({ token: "t", fetchImpl, wait: async () => {}, perMinute: { 1: 6000, 2: 6000 } }), cfg);
  await read();
  await read();
  assert.equal(nodeCalls, 1, "unchanged file: the section comes from cache");
  modified = "2026-11-21T11:05:00Z";
  await read();
  assert.equal(nodeCalls, 2, "edited file: read again");
});

test("cards with no key in their name are matched to their pin by the picture's SHA-1 (Figma's imageHash)", async () => {
  const { matchByPicture } = await import("../src/images.mjs");
  const { writeFileSync, mkdirSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  mkdirSync(join(process.env.TASTE_CACHE, "images"), { recursive: true });
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
  writeFileSync(join(process.env.TASTE_CACHE, "images", "eeeeeeeeeeee.jpg"), bytes);
  const sha = createHash("sha1").update(bytes).digest("hex");
  const board = boardFrom([["Library", section("1:1", "01 · HERO", [{ ...cardNode("n017", "x"), name: "ref-n017 · new [L1]", children: cardNode("n017", "x", { hash: sha }).children }])]]);
  assert.equal(board.cards[0].key, null);
  assert.equal(board.cards[0].num, "n017");
  assert.equal(matchByPicture(board.cards, ["eeeeeeeeeeee"]), 1);
  assert.equal(board.cards[0].key, "eeeeeeeeeeee");
  // And then the pin is that card's, not a new card for the Inbox.
  const r = step(empty(), board, pinsOf([{ id: "p1", key: "eeeeeeeeeeee", image_url: "u" }]));
  assert.deepEqual(r.changes.new_pins, []);
  assert.equal(r.cards.get("n017").source.pins[0].id, "p1");
});

test("a tag you type that is not in the dictionary is kept and named", () => {
  const r1 = step(empty(), boardFrom([["Library", section("1:1", "01 · HERO", [cardNode("0001", "aaaaaaaaaaaa")])]]), pinsOf([]));
  const r2 = step(r1.library, boardFrom([["Library", section("1:1", "01 · HERO", [cardNode("0001", "aaaaaaaaaaaa", { tags: "web-hero  serif-dispaly  brutalist" })])]]), pinsOf([]));
  assert.deepEqual(r2.cards.get("0001").mine.tags, ["web-hero", "serif-dispaly", "brutalist"]);
  assert.deepEqual(r2.changes.warnings, ["0001: tags not in the dictionary: serif-dispaly, brutalist"]);
});

test("tags proposed by looking fill a card with none; your own tags line wins as soon as it has words", () => {
  const board = boardFrom([["Library", section("1:1", "01 · HERO", [])]]);
  const r1 = step(empty(), board, pinsOf([{ id: "p1", key: "ffffffffffff", title: "Some pin", image_url: "u" }]));
  const c = r1.library.cards.get("0001");
  c.proposed = { board: { why: "dark split, red serif", tags: ["poster", "film", "split-screen", "serif-display", "dark-mode", "red"], categories: ["IMAGERY", "TYPE"], by: "eye" } };
  const r2 = step(r1.library, board, r1.library === undefined ? null : pinsOf([{ id: "p1", key: "ffffffffffff", title: "Some pin", image_url: "u" }]));
  const after = r2.cards.get("0001");
  assert.deepEqual(after.kind, { value: "poster", by: "proposed" });
  assert.equal(after.proposed.tags_by, "proposed");
  assert.deepEqual(after.proposed.tags.layout, ["split"]);
  // The card is made with those lines.
  const { ops } = plan({ cards: r2.cards, board, families: { families: {} }, config, date: "x" });
  const made = ops.find((o) => o.t === "new");
  assert.equal(made.why, "dark split, red serif");
  assert.equal(made.tags, "serif split dark · poster film red", "written in Long Beard's words by its formatTagLine");
  assert.equal(made.cats, "IMAGERY  ·  TYPE");
  // On the board, your tags line wins.
  const onBoard = boardFrom([["Library", section("1:1", "00 · INBOX", [{ ...cardNode("0001", "ffffffffffff", { tags: "web-hero  quiet-sans" }) }])]]);
  const r3 = step(r2.library, onBoard, pinsOf([{ id: "p1", key: "ffffffffffff", image_url: "u" }]));
  assert.deepEqual(r3.cards.get("0001").kind, { value: "site", by: "tags" });
  assert.equal(r3.cards.get("0001").proposed.tags_by, "board");
  assert.equal(r3.cards.get("0001").proposed.board.why, "dark split, red serif", "the proposal is kept, not shown");
});

test("auto place: a confident proposal goes straight to its family; an unsure one waits in the Inbox", () => {
  const cfg = { ...config, families: { ...config.families, auto_place: 0.5 } };
  const board = boardFrom([["Library", section("1:1", "00 · INBOX", [cardNode("0001", "aaaaaaaaaaaa"), cardNode("0002", "bbbbbbbbbbbb")])]]);
  const r = step(empty(), board, pinsOf([{ id: "p3", key: "cccccccccccc", image_url: "u" }]));
  r.cards.get("0001").family = { id: "F03", status: "proposed", by: "assign", confidence: 0.72 };
  r.cards.get("0002").family = { id: "F03", status: "proposed", by: "assign", confidence: 0.31 };
  r.cards.get("0003").family = { id: "F09", status: "proposed", by: "seed", confidence: null };
  const p = plan({ cards: r.cards, board, families: { families: {} }, config: cfg, date: "x" });
  assert.deepEqual(p.ops.filter((o) => o.t === "mv").map((o) => o.n), ["8:0001"]);
  assert.equal(p.ops.find((o) => o.t === "new").to, "F09 ·", "a new family's card is made in its section");
  assert.deepEqual(p.moves.map((m) => [m.id, m.placed]), [["0001", true], ["0002", false]]);
});

test("an approved move crosses pages; once every card has left, the old section and page are cleaned, the kept ones never", () => {
  const cfg = { ...config, figma: { ...config.figma, clean: true, keep_pages: ["Library", "Experiments"], test_page: "Taste test" } };
  const pages = { Library: "33:20", Archive: "0:1", Experiments: "67:5", "Taste test": "102:2" };
  const before = boardFrom([["Library", section("1:1", "01 · HERO", [])], ["Library", section("5:5", "F03 · Grain", [])], ["Archive", section("2:1", "01 · LAYOUT", [cardNode("0010", "abcabcabcabc")])]]);
  const r = step(empty(), before, pinsOf([]));
  assert.equal(r.cards.get("0010").status, "archived");
  r.cards.get("0010").move_to = "F03 ·";
  const p1 = plan({ cards: r.cards, board: before, families: { families: { F03: { name: "Grain", members: ["0010"] } } }, config: cfg, date: "x", pages });
  const mv = p1.ops.find((o) => o.t === "mv");
  assert.deepEqual([mv.page, mv.lp, mv.to, mv.from], ["Library", "0:1", "F03 ·", ["01 · LAYOUT"]]);
  // The empty Library section goes now; the Archive page waits for its card to leave; the test page goes.
  const dels = p1.ops.filter((o) => o.t === "del").map((o) => `${o.kind}:${o.n}`);
  assert.deepEqual(dels.sort(), ["section:1:1", "testpage:102:2"]);
  // After the move: the card is placed, its move is done, and the emptied Archive page and section go.
  const after = boardFrom([["Library", section("5:5", "F03 · Grain", [cardNode("0010", "abcabcabcabc")])], ["Archive", section("2:1", "01 · LAYOUT", [])]]);
  const r2 = step(r.library, after, pinsOf([]));
  const c = r2.cards.get("0010");
  assert.equal(c.status, "active");
  assert.equal(c.move_to, undefined);
  assert.equal(c.family.status, "placed");
  const p2 = plan({ cards: r2.cards, board: after, families: { families: { F03: { name: "Grain", members: ["0010"] } } }, config: cfg, date: "x", pages: { Library: "33:20", Archive: "0:1", Experiments: "67:5" } });
  assert.deepEqual(p2.ops.filter((o) => o.t === "del").map((o) => `${o.kind}:${o.n}`).sort(), ["page:0:1"]);
  assert.ok(!p2.ops.some((o) => o.t === "del" && o.n === "67:5"), "Experiments is kept");
});

test("a duplicate you drop: its card is removed on the board, a pin copy is never made", () => {
  const board = boardFrom([["Library", section("1:1", "F01 · X", [cardNode("0001", "aaaaaaaaaaaa")])]]);
  const r = step(empty(), board, pinsOf([{ id: "p2", key: "bbbbbbbbbbbb", image_url: "u" }]));
  r.cards.get("0001").duplicate_of = "0173";
  r.cards.get("0002").duplicate_of = "0173";
  const p = plan({ cards: r.cards, board, families: { families: {} }, config, date: "x", pages: { Library: "33:20" } });
  assert.deepEqual(p.ops.map((o) => [o.t, o.kind, o.id]), [["del", "card", "0001"]]);
});

test("during an approved re-sort, a card still in its old family's section keeps its new family until it moves", () => {
  const b1 = boardFrom([["Library", section("5:1", "F29 · Old", [cardNode("0001", "aaaaaaaaaaaa")])]]);
  const r1 = step(empty(), b1, pinsOf([]));
  assert.equal(r1.cards.get("0001").family.id, "F29");
  r1.library.cards.get("0001").family = { id: "F56", status: "proposed", by: "regroup" };
  r1.library.cards.get("0001").move_to = "F56 ·";
  const r2 = step(r1.library, b1, pinsOf([]));
  assert.equal(r2.cards.get("0001").family.id, "F56");
  assert.equal(r2.cards.get("0001").move_to, "F56 ·");
  const b3 = boardFrom([["Library", section("5:2", "F56 · New", [cardNode("0001", "aaaaaaaaaaaa")])], ["Library", section("5:1", "F29 · Old", [])]]);
  const r3 = step(r2.library, b3, pinsOf([]));
  assert.deepEqual([r3.cards.get("0001").family.id, r3.cards.get("0001").family.status, r3.cards.get("0001").move_to], ["F56", "placed", undefined]);
});

test("proposed family names go only into sections still named unnamed; your names are left", () => {
  const board = boardFrom([["Library", section("5:1", "F03 · unnamed", [cardNode("0001", "aaaaaaaaaaaa")])], ["Library", section("5:2", "F04 · My name", [cardNode("0002", "bbbbbbbbbbbb")])]]);
  const r = step(empty(), board, pinsOf([]));
  const fams = { families: { F03: { proposed_name: "Grain and glow", proposed_description: "d", members: ["0001"] }, F04: { proposed_name: "Other", members: ["0002"] } } };
  const p = plan({ cards: r.cards, board, families: fams, config, date: "x" });
  assert.deepEqual(p.ops.filter((o) => o.t === "name").map((o) => [o.n, o.was, o.name]), [["5:1", "F03 · unnamed", "F03 · Grain and glow"]]);
});

test("layout: lopsided or oversized sections are rebalanced, typical cards first; a packed, balanced page asks for nothing", () => {
  const cfg = { ...config, figma: { ...config.figma, layout: { cols: 6, gap: 240, x: 0, y: 0 } } };
  // F01: 3 cards in 6 columns, two of them empty → 2 columns. F02: 8 cards in 2 even columns → left as it is.
  const masonry = (id, cols) => ({ id: `${id}m`, name: "masonry", type: "FRAME", children: cols.map((cards, i) => ({ id: `${id}k${i}`, name: `col ${i + 1}`, type: "FRAME", height: cards.length * 400, children: cards })) });
  const sec = (id, name, cols, box) => ({ id, name, type: "SECTION", absoluteBoundingBox: box, children: [{ id: `${id}c`, name: "content", type: "FRAME", children: [masonry(id, cols)] }] });
  const a = [cardNode("0001", "aaaaaaaaaaaa"), cardNode("0002", "bbbbbbbbbbbb"), cardNode("0003", "cccccccccccc")];
  const b = Array.from({ length: 8 }, (_, i) => cardNode(`01${i}0`, `dddddddddd${i}${i}`));
  const board = boardFrom([["Library", sec("1:1", "F01 · A", [[a[0], a[1], a[2]], [], [], [], [], []], { x: 0, y: 0, width: 2080, height: 1400 })], ["Library", sec("1:2", "F02 · B", [b.slice(0, 4), b.slice(4)], { x: 2320, y: 0, width: 784, height: 1800 })]]);
  const r = step(empty(), board, pinsOf([]));
  const fams = { families: { F01: { typical: ["0003"], members: ["0001", "0002", "0003"] }, F02: { members: b.map((x) => x.name.slice(4, 8)) } } };
  const p = plan({ cards: r.cards, board, families: fams, config: cfg, date: "x" });
  const bal = p.ops.filter((o) => o.t === "bal");
  assert.deepEqual(bal.map((o) => [o.n, o.cols]), [["1:1", 2]]);
  assert.equal(bal[0].order[0], "8:0003", "the family's most typical card first");
  assert.equal(p.ops.filter((o) => o.t === "layout").length, 1);
  // Balanced and packed: nothing to do.
  const tidy = boardFrom([["Library", sec("1:1", "F01 · A", [[a[0], a[1]], [a[2]]], { x: 0, y: 0, width: 784, height: 1000 })], ["Library", sec("1:2", "F02 · B", [b.slice(0, 4), b.slice(4)], { x: 1024, y: 0, width: 784, height: 1800 })]]);
  const p2 = plan({ cards: step(empty(), tidy, pinsOf([])).cards, board: tidy, families: fams, config: cfg, date: "x" });
  assert.deepEqual(p2.ops.filter((o) => o.t === "bal" || o.t === "layout"), []);
});

test("a tags line is read by Long Beard's own parser: old words, new words and a mix read the same", async () => {
  const { readTags, lineOf, hasParser } = await import("../src/tagline.mjs");
  assert.ok(hasParser(), "the installed Long Beard has parseTagLine");
  const old = readTags(["poster", "film", "split-screen", "serif-display", "dark-mode", "red", "editorial", "portrait"]);
  const fresh = readTags(lineOf(old).split(" "));
  assert.deepEqual(fresh.tags, old.tags);
  assert.deepEqual(fresh.about, old.about);
  assert.deepEqual(old.about.format, ["poster"]);
  assert.deepEqual(old.about.mood, ["editorial"], "editorial beside another format word is the mood");
  assert.deepEqual(old.tags.layout, ["split"]);
  // A typo is named, never dropped.
  assert.deepEqual(readTags(["poster", "serif-dispaly"]).unknown, ["serif-dispaly"]);
  // A migrated line on the board gives the kind from its format word.
  const board = boardFrom([["Library", section("1:1", "F01 · X", [cardNode("0001", "aaaaaaaaaaaa", { tags: "photo serif split dark · logo-mark film" })])]]);
  const c = step(empty(), board, pinsOf([])).cards.get("0001");
  assert.deepEqual(c.kind, { value: "brand", by: "tags" });
  assert.deepEqual(c.proposed.tags.layout, ["split"]);
  assert.deepEqual(c.about.domain, ["film"]);
});

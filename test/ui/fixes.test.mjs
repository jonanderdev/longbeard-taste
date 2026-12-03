// Code-review findings on the Wall redesign: Back always reaches the wall, pictures in modes with no
// states/ folder, the selection's counts, edits made while a local Save is on its way, Why saved
// once rather than per key, a state-based row pill's empty state, the local answer toasts.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dashboard, fixture, open, playwright, serveDashboard, serveDir, settled, tmp } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";
const button = (page, name) => page.locator(".card-page .split").getByRole("button", { name, exact: true });
const star = async (page, id) => { await page.hover(`.brick[data-id='${id}']`); await page.click(`.brick[data-id='${id}'] .circle.star`); };
// A Claude page's store, counting every write.
const fakeClaude = () => {
  const docs = new Map();
  const listeners = [];
  const snap = () => ({ docs: [...docs].map(([id, v]) => ({ id, data: () => v })) });
  window.__store = docs;
  window.__sets = 0;
  const db = { collection: () => ({
    doc: (id) => ({ set: async (v) => { window.__sets++; docs.set(id, v); for (const f of listeners) f(snap()); } }),
    onSnapshot: (f) => { listeners.push(f); setTimeout(() => f(snap())); return () => {}; },
  }) };
  window.claude = { use: async (k) => (k === "db" ? db : null) };
};

describe("code-review fixes", { skip, timeout: 300000 }, () => {
  let browser, local;
  before(async () => {
    fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("Back on a card opened from its address, after More like this, reaches the wall", async () => {
    const page = await open(browser, `${local.url}#card/0001`);
    await page.waitForSelector(".card-page[data-id='0001']");
    const next = await page.$eval(".card-page .more .brick", (el) => el.dataset.id);
    await page.click(`.card-page .more .brick[data-id='${next}'] a.open`);
    await page.waitForSelector(`.card-page[data-id='${next}']`);
    await button(page, "Back").click();
    await page.waitForSelector(".card-page", { state: "detached", timeout: 5000 });
    assert.equal(await page.evaluate(() => location.hash), "");
    assert.equal(await page.isVisible("main.page"), true, "the wall");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("a library opened from a file shows the pictures of cards with crops (no states/ there)", async () => {
    // Exported from the private copy, whose cards carry their crops and their own pictures.
    const baked = tmp();
    dashboard(["--static", baked], { TASTE_PATH: "a-made-up-secret-path" });
    const copy = await serveDir(baked);
    const from = await open(browser, `${copy.url}a-made-up-secret-path/`);
    await settled(from);
    const [dl] = await Promise.all([from.waitForEvent("download"), from.getByRole("button", { name: "Export", exact: true }).click()]);
    const file = join(tmp(), "lib.json");
    await dl.saveAs(file);
    const exported = JSON.parse(readFileSync(file, "utf8")).cards.find((r) => r.id === "0026");
    assert.ok(exported.states?.length && exported.pic, "the export carries the crops and the picture");
    await from.context().close();
    copy.stop();
    const page = await open(browser, local.url);
    await settled(page);
    await page.setInputFiles("#open-file", file);
    await page.waitForSelector("main.page[data-mode=file]");
    await settled(page);
    const src = await page.$eval(".brick[data-id='0026'] img.pic", (el) => el.getAttribute("src"));
    assert.ok(src && !src.startsWith("states/"), `the brick shows a picture the file holds: ${String(src).slice(0, 30)}`);
    await page.waitForFunction(() => document.querySelector(".brick[data-id='0026'] img.pic")?.naturalWidth > 0);
    await page.click(".brick[data-id='0026'] a.open");
    await page.waitForSelector(".card-page[data-id='0026']");
    const srcs = await page.$$eval(".card-page .mat img", (els) => els.map((el) => el.getAttribute("src")));
    assert.ok(srcs.length && srcs.every((s) => s && !s.startsWith("states/")), "no picture on the card page points at states/");
    // A hosted page with no library inside: the file becomes its library, still no states/.
    const dir = tmp();
    dashboard(["--static", dir]);
    const site = await serveDir(dir);
    const hosted = await open(browser, site.url);
    await hosted.waitForSelector("main.page[data-phase=open]");
    await hosted.setInputFiles("#open-file", file);
    await settled(hosted);
    await hosted.waitForFunction(() => document.querySelector(".brick[data-id='0026'] img.pic")?.naturalWidth > 0);
    assert.deepEqual([...page.errors, ...hosted.errors], []);
    await page.context().close();
    await hosted.context().close();
    site.stop();
  });

  test("selecting counts only the selected cards still in this library; an answer that removes leaves the selection", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await context.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("taste.selected", JSON.stringify(["9999"])); } });
    const page = await open(browser, local.url, { context });
    await settled(page);
    assert.equal(await page.locator(".wall[data-selecting]").count(), 0, "an id from another library does not start selecting");
    assert.equal(await page.locator(".selbar").count(), 0);
    await page.hover(".brick[data-id='0002']");
    await page.click(".brick[data-id='0002'] .circle.select");
    assert.equal(await page.textContent(".selbar .count"), "1 selected");
    await page.click(".selbar .x");
    // A To review card selected, then answered No: out of the selection, and no bar on the wall.
    await page.goto(`${local.url}#card/0023`);
    await page.waitForSelector(".card-page[data-id='0023']");
    await button(page, "Select").click();
    await button(page, "No").click();
    await page.waitForSelector(".card-page[data-id='0024']");
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("taste.selected"))), []);
    await button(page, "Back").click();
    await page.waitForSelector(".card-page", { state: "detached", timeout: 5000 });
    assert.equal(await page.locator(".selbar").count(), 0);
    assert.equal(await page.locator(".wall[data-selecting]").count(), 0);
    assert.deepEqual(page.errors, []);
    await context.close();
  });

  test("local: answers on a card say Save brings them in", async () => {
    const page = await open(browser, `${local.url}#card/0022`);
    await page.waitForSelector(".card-page[data-id='0022']");
    await button(page, "Like").click();
    await page.waitForSelector(".card-page[data-id='0023']");
    assert.equal(await page.textContent(".toast"), "Liked. 3 left. Save to bring it in.");
    await button(page, "No").click();
    await page.waitForSelector(".card-page[data-id='0024']");
    assert.equal(await page.textContent(".toast"), "No. 2 left. Save to take it out.");
    await page.context().close();
  });

  test("the Menu pill's empty state says what it matches (menu is a part you tag, or a menu shown open)", async () => {
    const file = join(tmp(), "lib.json");
    dashboard(["--file", file]);
    const v = JSON.parse(readFileSync(file, "utf8"));
    v.cards = v.cards.filter((r) => !(r.parts || []).includes("menu") && !(r.states || []).some((s) => s.k === "menu"));
    writeFileSync(file, JSON.stringify(v));
    const page = await open(browser, local.url);
    await settled(page);
    await page.setInputFiles("#open-file", file);
    await page.waitForSelector("main.page[data-mode=file]");
    await page.locator(".row .strip .pill", { hasText: /^Menu/ }).click();
    await page.waitForSelector(".message h2");
    assert.equal(await page.textContent(".message p"), "Cards you tag with the Menu part show here.");
    await page.context().close();
  });

  test("local: an edit made while Save is on its way stays waiting", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    let release;
    const gate = new Promise((ok) => (release = ok));
    await page.route("**/api/edits*", async (route) => { await gate; await route.continue(); });
    await star(page, "0003");
    await page.locator(".savebar").getByRole("button", { name: "Save" }).click();
    await page.waitForSelector(".savebar button:has-text('Saving')");
    await star(page, "0004");
    release();
    await page.waitForSelector(".toast:has-text('Saved')");
    assert.equal(await page.textContent(".savebar .count"), "1 change, not saved");
    assert.equal(await page.$eval(".brick[data-id='0004']", (el) => el.hasAttribute("data-changed")), true);
    assert.equal(await page.$eval(".brick[data-id='0003']", (el) => el.hasAttribute("data-changed")), false);
    await page.context().close();
  });

  test("Why shows as you type and is saved once, not per key", async () => {
    const dir = tmp();
    dashboard(["--build", dir]);
    const body = readFileSync(join(dir, "index.html"), "utf8");
    writeFileSync(join(dir, "index.html"), `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`);
    const site = await serveDir(dir);
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await context.addInitScript(fakeClaude);
    const page = await open(browser, `${site.url}#card/0003`, { context });
    await page.waitForSelector(".card-page[data-id='0003'] textarea.why:not([readonly])");
    await page.fill(".card-page textarea.why", "");
    await page.type(".card-page textarea.why", "a bold mark");
    assert.equal(await page.textContent(".card-page h1"), "a bold mark", "the page follows as you type");
    await page.press(".card-page textarea.why", "Tab");
    await page.waitForFunction(() => window.__store.get("card-0003")?.edit?.why === "a bold mark");
    const sets = await page.evaluate(() => window.__sets);
    assert.ok(sets <= 2, `saved ${sets} times`);
    assert.deepEqual(page.errors, []);
    await context.close();
    site.stop();
  });
});

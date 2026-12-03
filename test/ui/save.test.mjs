// Tickets #41 and #42: saving in each mode (the local save bar, a hosted page's browser store, the
// Claude page's store), the "···" menu, Export, a library opened from a file, and Add websites.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bricks, dashboard, fixture, open, playwright, serveDashboard, serveDir, settled, shot, tmp } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";

const star = async (page, id) => { await page.hover(`.brick[data-id='${id}']`); await page.click(`.brick[data-id='${id}'] .circle.star`); };
const saveBar = (page) => page.locator(".savebar");
const menuButton = (page) => page.getByRole("button", { name: "More", exact: true });
const menu = (page) => page.locator(".menu-card, .drawer.menu");
const drawer = (page, name) => page.getByRole("dialog", { name });
const library = async (url) => (await (await fetch(`${url}api/library`)).json()).cards;

// The Claude page's runtime, made up: a store that keeps what is set (window.__store) and tells its
// listener, and downloads that keep what is saved (window.__saved).
const fakeClaude = () => {
  const docs = new Map();
  const listeners = [];
  const snap = () => ({ docs: [...docs].map(([id, v]) => ({ id, data: () => v })) });
  window.__store = docs;
  window.__saved = [];
  const db = { collection: () => ({
    doc: (id) => ({ set: async (v) => { docs.set(id, v); for (const f of listeners) f(snap()); } }),
    onSnapshot: (f) => { listeners.push(f); setTimeout(() => f(snap())); return () => {}; },
  }) };
  window.claude = { use: async (k) => (k === "db" ? db : k === "downloads" ? { save: async (x) => { window.__saved.push({ filename: x.filename, text: await x.data.text() }); } } : null) };
};
async function cloudSite() {
  const dir = tmp();
  dashboard(["--build", dir]);
  const body = readFileSync(join(dir, "index.html"), "utf8");
  writeFileSync(join(dir, "index.html"), `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`);
  return serveDir(dir);
}
async function staticSite() {
  const dir = tmp();
  dashboard(["--static", dir]);
  const file = join(tmp(), "lib.json");
  dashboard(["--file", file]);
  return { site: await serveDir(dir), file };
}

describe("saving, the ··· menu, Export and Add websites", { skip, timeout: 300000 }, () => {
  let browser, local, fx;
  before(async () => {
    fx = fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("local: changes wait in the save bar; Save writes the library, Discard drops them", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    assert.equal(await saveBar(page).count(), 0, "nothing to save: no bar");
    await star(page, "0011");
    await saveBar(page).waitFor();
    assert.equal(await saveBar(page).locator(".count").textContent(), "1 change, not saved");
    await star(page, "0012");
    assert.equal(await saveBar(page).locator(".count").textContent(), "2 changes, not saved");
    await shot(page, "savebar-1440-light");
    await saveBar(page).getByRole("button", { name: "Save" }).click();
    await saveBar(page).waitFor({ state: "detached" });
    assert.match(await page.textContent(".toast"), /Saved 2 cards to the library/);
    const saved = await library(local.url);
    assert.equal(saved.find((r) => r.id === "0011").star, true);
    assert.equal(saved.find((r) => r.id === "0012").star, true);
    await star(page, "0011");
    await saveBar(page).getByRole("button", { name: "Discard" }).click();
    await saveBar(page).waitFor({ state: "detached" });
    assert.equal(await page.getAttribute(".brick[data-id='0011'] .circle.star", "aria-pressed"), "true", "back as saved");
    assert.equal((await library(local.url)).find((r) => r.id === "0011").star, true);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("local: the save bar stacks above the selection bar, the toast above both", async () => {
    for (const [width, height, dark] of [[1440, 900, false], [1440, 900, true], [390, 844, false], [390, 844, true]]) {
      const page = await open(browser, local.url, { width, height, dark });
      await settled(page);
      // A selection kept from before: the selection bar shows from the start.
      await page.evaluate(() => localStorage.setItem("taste.selected", JSON.stringify(["0001"])));
      await page.reload();
      await settled(page);
      if (width === 390) {
        await page.goto(`${local.url}#card/0012`);
        await page.waitForSelector(".card-page");
        await page.click(".card-page .actions .pill:has-text('Star')");
        await page.goBack();
        await settled(page);
      } else await star(page, "0012");
      await saveBar(page).waitFor();
      await page.waitForSelector(".selbar:not([hidden])");
      await page.waitForTimeout(300);
      if (width === 1440) {
        await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export", exact: true }).click()]);
        await page.waitForSelector(".toast");
      }
      const r = await page.evaluate(() => {
        const box = (s) => document.querySelector(s)?.getBoundingClientRect();
        return { save: box(".savebar"), sel: box(".selbar"), toast: box(".toast") };
      });
      assert.ok(r.save.bottom <= r.sel.top - 6, `${width}: the save bar sits above the selection bar: ${r.save.bottom} vs ${r.sel.top}`);
      if (r.toast) assert.ok(r.toast.bottom <= r.save.top - 6, `${width}: the toast sits above both: ${r.toast.bottom} vs ${r.save.top}`);
      await shot(page, `savebar-selbar-${width}-${dark ? "dark" : "light"}`);
      await saveBar(page).getByRole("button", { name: "Discard" }).click();
      await page.evaluate(() => localStorage.removeItem("taste.selected"));
      await page.context().close();
    }
  });

  test("the ··· menu on desktop: Switch library, Open a file; Esc and a click outside close it", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await menuButton(page).click();
    await page.waitForSelector(".menu-card");
    const items = await page.$$eval(".menu-card [role=menuitem]", (els) => els.map((el) => el.querySelector(".w").textContent));
    assert.deepEqual(items, ["Switch library", "Open a file"], "no Export edits with nothing kept");
    const box = await page.$eval(".menu-card", (el) => { const b = el.getBoundingClientRect(); return { w: b.width, right: innerWidth - b.right }; });
    assert.equal(box.w, 272);
    assert.equal(box.right, 20);
    await page.waitForTimeout(250);
    // While open, the ··· button is pressed: ink, as its frame draws it.
    const pressed = await menuButton(page).evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]);
    assert.deepEqual(pressed, ["rgb(15, 15, 15)", "rgb(255, 255, 255)"]);
    await shot(page, "menu-1440-light");
    await page.getByRole("menuitem", { name: /Switch library/ }).click();
    await page.waitForSelector(".menu-card .libs");
    assert.match(await page.textContent(".menu-card .libs"), /library · 26/i);
    await page.keyboard.press("Escape");
    await page.waitForSelector(".menu-card", { state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "More", "focus back on ···");
    await menuButton(page).click();
    await page.mouse.click(300, 600);
    await page.waitForSelector(".menu-card", { state: "detached" });
    await menuButton(page).click();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: "Open a file" }).click()]);
    assert.ok(chooser, "Open a file opens the file picker");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("the ··· menu on a phone: a sheet with Add websites, Export, Sort, Switch library, Open a file", async () => {
    for (const dark of [false, true]) {
      const page = await open(browser, local.url, { width: 390, height: 844, dark });
      await settled(page);
      await menuButton(page).click();
      await drawer(page, "More").waitFor();
      await page.waitForTimeout(400);
      const items = await page.$$eval(".drawer.menu [role=menuitem] .w, .drawer.menu .sortrow .w", (els) => els.map((el) => el.textContent));
      assert.deepEqual(items, ["Add websites", "Export", "Sort", "Switch library", "Open a file"]);
      await shot(page, `menu-390-${dark ? "dark" : "light"}`);
      if (!dark) {
        await page.selectOption(".drawer.menu select", "old");
        await page.keyboard.press("Escape");
        const oldest = (await library(local.url)).filter((r) => r.status !== "review").sort((a, b) => a.added.localeCompare(b.added) || a.id.localeCompare(b.id))[0].id;
        assert.equal((await bricks(page))[0].id, oldest, "Sort applies");
        await menuButton(page).click();
        await page.getByRole("menuitem", { name: "Add websites" }).click();
        await drawer(page, "Add websites").waitFor();
      }
      await page.context().close();
    }
  });

  test("Export: one press downloads what the wall shows, as before, with a toast", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.locator(".row .strip .pill", { hasText: /^Starred/ }).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export", exact: true }).click()]);
    const file = join(tmp(), "out.json");
    await dl.saveAs(file);
    const out = JSON.parse(readFileSync(file, "utf8"));
    const view = await (await fetch(`${local.url}api/library`)).json();
    const want = view.cards.filter((r) => r.star && r.status !== "review").map((r) => r.id).sort();
    assert.match(dl.suggestedFilename(), new RegExp(`-${want.length}\\.json$`));
    assert.deepEqual(Object.keys(out), ["format", "version", "name", "made", "cards", "vocabulary", "parts", "categories"]);
    assert.equal(out.format, "taste-library");
    assert.equal(out.version, 1);
    assert.equal(out.name, `${view.name} (filtered)`);
    assert.deepEqual(out.cards.map((r) => r.id).sort(), want);
    assert.deepEqual(out.cards.find((r) => r.id === want[0]), view.cards.find((r) => r.id === want[0]), "each card as the view has it");
    assert.deepEqual([out.vocabulary, out.parts, out.categories], [view.vocabulary, view.parts, view.categories]);
    assert.match(await page.textContent(".toast"), new RegExp(`Exported ${want.length} references`));
    await page.context().close();
  });

  test("static: edits are kept at once (no save bar), survive a reload, and Export edits applies with --apply", async () => {
    const { site, file } = await staticSite();
    const page = await open(browser, site.url);
    await page.waitForSelector("main.page[data-phase=open]");
    await page.setInputFiles("#open-file", file);
    await settled(page);
    await star(page, "0003");
    await page.waitForTimeout(300);
    assert.equal(await saveBar(page).count(), 0, "nothing to save here");
    await page.reload();
    await settled(page);
    assert.equal(await page.getAttribute(".brick[data-id='0003'] .circle.star", "aria-pressed"), "true", "kept after a reload");
    await menuButton(page).click();
    const item = page.getByRole("menuitem", { name: /Export edits/ });
    assert.equal(await item.locator(".n").textContent(), "1");
    const [dl] = await Promise.all([page.waitForEvent("download"), item.click()]);
    const edits = join(tmp(), dl.suggestedFilename());
    await dl.saveAs(edits);
    assert.equal(JSON.parse(readFileSync(edits, "utf8")).format, "taste-edits");
    assert.equal((await library(local.url)).find((r) => r.id === "0003").star, false);
    dashboard(["--apply", edits]);
    assert.equal((await library(local.url)).find((r) => r.id === "0003").star, true, "--apply brought the edit in");
    assert.deepEqual(page.errors, []);
    site.stop();
    await page.context().close();
  });

  test("cloud: each edit is saved to the page's store as it is made", async () => {
    const site = await cloudSite();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await context.addInitScript(fakeClaude);
    const page = await open(browser, site.url, { context });
    await settled(page);
    await star(page, "0008");
    await page.waitForFunction(() => window.__store.has("card-0008"));
    assert.deepEqual(await page.evaluate(() => window.__store.get("card-0008").edit), { id: "0008", star: true });
    assert.equal(await saveBar(page).count(), 0);
    assert.match(await page.textContent(".countline"), /1 edit saved in this page/);
    await menuButton(page).click();
    assert.equal(await page.getByRole("menuitem", { name: /Export edits/ }).count(), 0, "a Claude page hands edits over through its store");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.waitForFunction(() => window.__saved.length === 1);
    assert.match(await page.textContent(".toast"), new RegExp(`Exported ${fx.counts.library} references`));
    assert.deepEqual(page.errors, []);
    site.stop();
    await context.close();
  });

  test("a library opened from a file is read only: the edit controls say so", async () => {
    const file = join(tmp(), "lib.json");
    dashboard(["--file", file]);
    const page = await open(browser, local.url);
    await settled(page);
    await page.setInputFiles("#open-file", file);
    await page.waitForSelector("main.page[data-mode=file]");
    await settled(page);
    await star(page, "0008");
    assert.match(await page.textContent(".toast"), /opened from a file: it can be read and exported, not edited/);
    assert.equal(await page.getAttribute(".brick[data-id='0008'] .circle.star", "aria-pressed"), "false");
    await page.getByRole("button", { name: "Add websites" }).click();
    await drawer(page, "Add websites").waitFor();
    assert.match(await page.textContent(".drawer.add"), /opened from a file/);
    assert.equal(await page.$(".drawer.add textarea"), null, "nothing to type into");
    await page.keyboard.press("Escape");
    await menuButton(page).click();
    await page.getByRole("menuitem", { name: /Switch library/ }).click();
    await page.getByRole("menuitemradio", { name: /library/i }).first().click();
    await page.waitForSelector("main.page[data-mode=local]");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("Add websites, local: the count and the next step follow what you type; Add N sites captures them", async () => {
    const page = await open(browser, null);
    let posted = null;
    await page.route("**/api/edits*", async (route) => {
      posted = JSON.parse(route.request().postData());
      const view = await (await fetch(`${local.url}api/library`)).json();
      route.fulfill({ json: { result: { cards: [], added: ["0001", "0003"], failed: [], warnings: [], skipped: [] }, view } });
    });
    await page.goto(local.url);
    await settled(page);
    await page.getByRole("button", { name: "Add websites" }).click();
    const d = drawer(page, "Add websites");
    await d.waitFor();
    assert.match(await page.textContent(".drawer.add .intro"), /Live sites you want to keep/);
    await page.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");
    assert.equal(await page.evaluate(() => document.activeElement.labels[0].textContent), "Addresses, one per line (a why after a tab, if you like)");
    await page.getByLabel("Addresses, one per line (a why after a tab, if you like)").fill("https://studio.example.com\nhttps://example.org/work\tthe grid\nnot an address\nhttps://studio-one.example.com");
    await page.getByLabel("Why, for all of them").fill("The move that makes it work");
    assert.match(await page.textContent(".drawer.add .next"), /^2 sites\. They are captured now, on this machine/);
    assert.match(await page.textContent(".drawer.add .next"), /1 already in your library/);
    assert.match(await page.textContent(".drawer.add .next"), /1 is not an address/);
    await page.waitForTimeout(400);
    await shot(page, "add-1440-light");
    await d.getByRole("button", { name: "Add 2 sites" }).click();
    await d.waitFor({ state: "detached" });
    assert.deepEqual(posted, { edits: [{ add: "https://studio.example.com", why: "The move that makes it work" }, { add: "https://example.org/work", why: "the grid" }] });
    assert.match(await page.textContent(".toast"), /Added 2/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("Add websites, static: kept in this browser for Export edits; cloud: kept in the page's store", async () => {
    const { site, file } = await staticSite();
    const page = await open(browser, site.url);
    await page.waitForSelector("main.page[data-phase=open]");
    await page.setInputFiles("#open-file", file);
    await settled(page);
    await page.getByRole("button", { name: "Add websites" }).click();
    await page.getByLabel("Addresses, one per line (a why after a tab, if you like)").fill("https://studio.example.com");
    assert.match(await page.textContent(".drawer.add .next"), /^1 site\. It is kept in this browser and captured when an agent brings in your exported edits/);
    await page.getByRole("button", { name: "Add 1 site" }).click();
    await drawer(page, "Add websites").waitFor({ state: "detached" });
    await page.reload();
    await settled(page);
    await menuButton(page).click();
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: /Export edits/ }).click()]);
    const out = join(tmp(), "edits.json");
    await dl.saveAs(out);
    assert.deepEqual(JSON.parse(readFileSync(out, "utf8")).edits, [{ add: "https://studio.example.com", why: "" }]);
    site.stop();
    await page.context().close();

    const cloud = await cloudSite();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: "dark" });
    await context.addInitScript(fakeClaude);
    const cp = await open(browser, cloud.url, { context });
    await settled(cp);
    await cp.getByRole("button", { name: "Add websites" }).click();
    await cp.getByLabel("Addresses, one per line (a why after a tab, if you like)").fill("https://studio.example.com\nhttps://shop.example.net");
    assert.match(await cp.textContent(".drawer.add .next"), /^2 sites\. They are kept in this page and captured when an agent brings in your library edits/);
    await cp.waitForTimeout(400);
    await shot(cp, "add-1440-dark");
    await cp.getByRole("button", { name: "Add 2 sites" }).click();
    await cp.waitForFunction(() => window.__store.size === 2);
    assert.deepEqual(await cp.evaluate(() => [...window.__store.values()].map((d) => d.edit.add)), ["https://studio.example.com", "https://shop.example.net"]);
    assert.deepEqual(cp.errors, []);
    cloud.stop();
    await context.close();
  });
});

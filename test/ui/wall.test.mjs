// Ticket #32, the Wall: the page shell, the top bar, the wall, Empty / Loading / Error, in every mode.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bricks, dashboard, fixture, open, playwright, serveDashboard, serveDir, settled, shot, tmp } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";
const ids = (list) => list.map((b) => b.id).sort();
const tabCount = (page, tab) => page.$eval(`.tab[data-tab=${tab}] .n`, (el) => el.textContent);

describe("the wall", { skip, timeout: 120000 }, () => {
  let browser, local, fx;
  before(async () => {
    fx = fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("local: the library loads; tabs show their counts and only their cards", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    assert.equal(await tabCount(page, "library"), String(fx.counts.library));
    assert.equal(await tabCount(page, "review"), String(fx.counts.review));
    assert.equal(await tabCount(page, "picked"), String(fx.counts.picked));
    assert.equal(await page.$eval(".tab[aria-current]", (el) => el.dataset.tab), "library");
    const lib = await bricks(page);
    assert.equal(lib.length, fx.counts.library);
    assert.match(await page.textContent(".countline"), new RegExp(`^${fx.counts.library} references`));
    await page.click(".tab[data-tab=review]");
    assert.deepEqual(ids(await bricks(page)), ["0022", "0023", "0024", "0025"]);
    await page.click(".tab[data-tab=picked]");
    assert.deepEqual(ids(await bricks(page)), ["0019", "0020", "0021"]);
    assert.ok(lib.every((b) => !["0022", "0023", "0024", "0025"].includes(b.id)), "To review cards stay out of the library");
    assert.deepEqual(page.errors, []);
  });

  test("bricks keep their picture's shape; a website's page taller than 2:1 shows its first screen (1440 by 900), any other its top at 1:2; a part crop leads at its own shape; the picture overscans 2px", async () => {
    const page = await open(browser, local.url, { height: 3000 });
    await settled(page);
    await page.waitForFunction(() => [...document.querySelectorAll(".brick img.pic")].every((i) => i.complete && i.naturalWidth));
    await page.waitForTimeout(100);
    const all = await bricks(page);
    const kinds = Object.fromEntries(await page.$$eval(".wall .brick[data-id]", (els) => els.map((el) => [el.dataset.id, el.dataset.kind])));
    let firstScreens = 0;
    for (const b of all) {
      const own = b.nh / b.nw;
      if (own > 2 && kinds[b.id] === "site") { firstScreens++; assert.ok(Math.abs(b.h / b.w - 0.625) < 0.01, `${b.id}, a website, shows its first screen: ${(b.h / b.w).toFixed(3)}`); }
      else if (own > 2) assert.ok(Math.abs(b.h / b.w - 2) < 0.01, `${b.id} shows its top at 1:2`);
      else assert.ok(Math.abs(b.h / b.w - own) < 0.02, `${b.id} keeps its shape: ${(b.h / b.w).toFixed(3)} vs ${own.toFixed(3)}`);
      assert.ok(!b.badges.some((x) => /full/i.test(x)), "no Full page badge");
    }
    const by = Object.fromEntries(all.map((b) => [b.id, b]));
    assert.ok(by["0004"].nh / by["0004"].nw > 2, "the fixture's tall page is taller than 2:1");
    assert.ok(firstScreens > 0, "the fixture has a long website");
    assert.equal(by["0007"].nh / by["0007"].nw, 2, "exactly 2:1 keeps its shape");
    const fit = await page.$eval(".brick[data-id='0004'] img.pic", (el) => [getComputedStyle(el).objectFit, getComputedStyle(el).objectPosition]);
    assert.deepEqual(fit, ["cover", "50% 0%"]);
    // The card with a hero crop leads with the crop (a wide picture), not its tall page.
    const crop = await page.$eval(".brick[data-id='0026']", (el) => ({ part: el.dataset.part, src: el.querySelector("img.pic").getAttribute("src") }));
    assert.deepEqual(crop, { part: "hero", src: "pictures/0026-hero" });
    assert.ok(Math.abs(by["0026"].h / by["0026"].w - 360 / 640) < 0.02, "the crop at its own shape");
    const o = await page.$eval(".brick[data-id='0003']", (el) => { const a = el.getBoundingClientRect(), p = el.querySelector("img.pic").getBoundingClientRect(); return [a.left - p.left, a.top - p.top, p.right - a.right, p.bottom - a.bottom]; });
    assert.deepEqual(o, [2, 2, 2, 2]);
    const edge = await page.$eval(".brick[data-id='0003'] .edge", (el) => getComputedStyle(el).boxShadow);
    assert.match(edge, /inset/);
  });

  test("badges: NEW on new cards, PICKED in NEW's place, CLIP beside; clips play muted", async () => {
    const page = await open(browser, local.url, { height: 3000 });
    await settled(page);
    const by = Object.fromEntries((await bricks(page)).map((b) => [b.id, b]));
    assert.deepEqual(by["0002"].badges, ["NEW"]);
    assert.deepEqual(by["0001"].badges, []);
    assert.deepEqual(by["0020"].badges, ["PICKED"]);
    if (fx.clips) {
      assert.deepEqual(by["0006"].badges, ["NEW", "CLIP"]);
      assert.deepEqual(by["0019"].badges, ["PICKED", "CLIP"]);
      await page.waitForSelector(".brick[data-id='0005'] video");
      const v = await page.$eval(".brick[data-id='0005'] video", (el) => ({ muted: el.muted, loop: el.loop, autoplay: el.autoplay }));
      assert.deepEqual(v, { muted: true, loop: true, autoplay: true });
    }
  });

  test("4 columns at 1440, 5 above 1700, 2 on a phone; 10px gaps, 6 on a phone", async () => {
    for (const [width, n, gap, edge] of [[1440, 4, 10, 20], [1800, 5, 10, 20], [390, 2, 6, 12]]) {
      const page = await open(browser, local.url, { width, height: 900 });
      await settled(page);
      const got = await page.$eval(".wall", (el) => { const cols = [...el.querySelectorAll(".col")].map((c) => c.getBoundingClientRect()); return { n: cols.length, gap: cols[1].left - cols[0].right, edge: cols[0].left, w: cols[0].width }; });
      assert.equal(got.n, n, `${width}: columns`);
      assert.equal(got.gap, gap, `${width}: gap`);
      assert.equal(got.edge, edge, `${width}: page edge`);
      if (width === 1440) assert.equal(got.w, 342.5);
      await page.context().close();
    }
  });

  test("top bar: mark, tabs, search, Add websites, Export and the ··· button; / goes to search", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    assert.equal(await page.$eval("header.top .bar", (el) => el.getBoundingClientRect().height), 64);
    assert.ok(await page.$("header.top .logo svg.mark"));
    assert.ok(await page.getByRole("button", { name: "Add websites" }).isVisible());
    assert.ok(await page.getByRole("button", { name: "Export" }).isVisible());
    assert.ok(await page.getByRole("button", { name: "More", exact: true }).isVisible());
    await page.keyboard.press("/");
    assert.equal(await page.evaluate(() => document.activeElement.type), "search");
    await page.keyboard.type("bakery");
    assert.equal((await bricks(page)).length, 0, "the library tab holds no To review card");
    await page.click(".tab[data-tab=review]");
    assert.deepEqual(ids(await bricks(page)), ["0022"]);
  });

  test("Export downloads what the wall shows", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.click(".tab[data-tab=picked]");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export" }).click()]);
    const file = join(tmp(), "out.json");
    await dl.saveAs(file);
    const out = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(out.format, "taste-library");
    assert.deepEqual(out.cards.map((r) => r.id).sort(), ["0019", "0020", "0021"]);
    assert.match(await page.textContent(".toast"), /Exported 3 references/);
  });

  test("empty and loading: one serif line, one sentence, one pill; the mat while loading", async () => {
    const page = await open(browser, null);
    // Loading: the mat in brick shapes while the library is on its way.
    let release;
    const held = new Promise((r) => (release = r));
    await page.route("**/api/library*", async (route) => { await held; route.continue(); });
    await page.goto(local.url);
    await page.waitForSelector(".wall.skeleton .brick");
    assert.equal(await page.textContent(".countline"), "Loading your references…");
    await shot(page, "loading-1440-light");
    release();
    await settled(page);
    await page.unroute("**/api/library*");
    // Empty: a search that matches nothing.
    await page.fill(".search input", "nothing-is-called-this");
    const msg = async () => page.$eval(".message", (el) => ({ h2: el.querySelectorAll("h2").length, font: getComputedStyle(el.querySelector("h2")).fontFamily, p: el.querySelectorAll("p").length, pills: el.querySelectorAll("button.pill").length, title: el.querySelector("h2").textContent, button: el.querySelector("button").textContent }));
    const empty = await msg();
    assert.deepEqual({ ...empty, font: /Newsreader/.test(empty.font) }, { h2: 1, font: true, p: 1, pills: 1, title: "Nothing matches", button: "Show everything" });
    await shot(page, "empty-1440-light");
    await page.click(".message button");
    assert.equal((await bricks(page)).length, fx.counts.library);
    await page.context().close();
  });

  test("empty for one part: the frame's words, naming the part; Show everything takes it off", async () => {
    const page = await open(browser, null);
    await page.addInitScript(() => localStorage.setItem("taste.row", JSON.stringify([{ key: "part", value: "pricing", label: "Pricing" }, { key: "part", value: "onboarding", label: "Onboarding" }])));
    await page.goto(local.url);
    await settled(page);
    await page.locator(".row .strip .pill", { hasText: /^Pricing/ }).click();
    await page.waitForSelector(".message");
    assert.deepEqual(await page.$eval(".message", (el) => [el.querySelector("h2").textContent, el.querySelector("p").textContent, el.querySelector("button").textContent]),
      ["Nothing with a pricing yet", "Cards you tag with the Pricing part show here.", "Show everything"]);
    await page.locator(".row .strip .pill", { hasText: /^Onboarding/ }).click();
    assert.equal(await page.textContent(".message h2"), "Nothing with an onboarding yet");
    await page.click(".message button");
    assert.equal((await bricks(page)).length, fx.counts.library);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("error: the library does not come; Try again brings it", async () => {
    const page = await open(browser, null);
    let fail = true;
    await page.route("**/api/library*", (route) => (fail ? route.abort() : route.continue()));
    await page.goto(local.url);
    await page.waitForSelector("main.page[data-phase=error]");
    const msg = async () => page.$eval(".message", (el) => ({ h2: el.querySelectorAll("h2").length, font: getComputedStyle(el.querySelector("h2")).fontFamily, p: el.querySelectorAll("p").length, pills: el.querySelectorAll("button.pill").length, title: el.querySelector("h2").textContent, button: el.querySelector("button").textContent }));
    const err = await msg();
    assert.deepEqual({ ...err, font: /Newsreader/.test(err.font) }, { h2: 1, font: true, p: 1, pills: 1, title: "Your library didn't load", button: "Try again" });
    assert.equal(await page.textContent(".countline"), "Not loaded");
    await shot(page, "error-1440-light");
    fail = false;
    await page.click(".message button");
    await settled(page);
    assert.equal((await bricks(page)).length, fx.counts.library);
  });

  test("file: a library opened from a file is shown, read only", async () => {
    const file = join(tmp(), "lib.json");
    dashboard(["--file", file]);
    const page = await open(browser, local.url);
    await settled(page);
    await page.setInputFiles("#open-file", file);
    await page.waitForSelector("main.page[data-mode=file]");
    await settled(page);
    assert.equal((await bricks(page)).length, fx.counts.library);
    assert.match(await page.textContent(".countline"), /Opened from a file/);
  });

  test("static: open a file, and a reload keeps it", async () => {
    const dir = tmp();
    dashboard(["--static", dir]);
    const site = await serveDir(dir);
    const file = join(tmp(), "lib.json");
    dashboard(["--file", file]);
    const page = await open(browser, site.url);
    await page.waitForSelector("main.page[data-phase=open]");
    assert.equal(await page.textContent(".message h2"), "Open your library to start");
    await shot(page, "static-open-1440-light");
    await page.setInputFiles("#open-file", file);
    await settled(page);
    assert.equal((await bricks(page)).length, fx.counts.library);
    assert.equal(await tabCount(page, "review"), String(fx.counts.review));
    await page.reload();
    await settled(page);
    assert.equal((await bricks(page)).length, fx.counts.library);
    assert.deepEqual(page.errors, []);
    site.stop();
  });

  test("baked static: the private copy loads the library beside it", async () => {
    const dir = tmp();
    dashboard(["--static", dir], { TASTE_PATH: "a-made-up-secret-path" });
    const site = await serveDir(dir);
    const page = await open(browser, `${site.url}a-made-up-secret-path/`);
    await settled(page);
    assert.equal((await bricks(page)).length, fx.counts.library);
    assert.equal(await tabCount(page, "picked"), String(fx.counts.picked));
    assert.deepEqual(page.errors, []);
    site.stop();
  });

  test("cloud build: the page loads its library and pictures; outside Claude it is read only", async () => {
    const dir = tmp();
    dashboard(["--build", dir]);
    // The platform adds the document around the page.
    const body = readFileSync(join(dir, "index.html"), "utf8");
    writeFileSync(join(dir, "index.html"), `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`);
    const site = await serveDir(dir);
    const page = await open(browser, site.url);
    await settled(page);
    assert.equal((await bricks(page)).length, fx.counts.library);
    await page.waitForFunction(() => document.querySelector(".brick img.pic")?.src.startsWith("data:"));
    assert.match(await page.textContent(".countline"), /Read only outside Claude/);
    assert.equal(await page.$eval(".brick[data-id='0026'] img.pic", (el) => el.getAttribute("src")), "states/0026-hero.png", "the hero crop travels with the page");
    assert.deepEqual(page.errors, []);
    site.stop();
  });

  test("screenshots: light and dark, 1440 and 390", async () => {
    for (const dark of [false, true]) for (const [width, height] of [[1440, 900], [390, 844]]) {
      const page = await open(browser, local.url, { width, height, dark });
      await settled(page);
      await page.evaluate(() => document.fonts.ready);
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert.equal(bg, dark ? "rgb(17, 17, 18)" : "rgb(255, 255, 255)");
      if (width === 390) {
        assert.equal(await page.$eval("header.top .bar", (el) => el.getBoundingClientRect().height), 58);
        assert.ok(!(await page.getByRole("button", { name: "Add websites" }).isVisible()), "Add websites moves to the phone's sheet");
      }
      await shot(page, `wall-${width}-${dark ? "dark" : "light"}`);
      await page.context().close();
    }
  });
});

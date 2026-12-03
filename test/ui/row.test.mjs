// Tickets #33, #35, #36: the filter row, search and sort; the columns switch and the bars that step
// aside; the hover caption and the star on a brick.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { bricks, dashboard, fixture, open, playwright, serveDashboard, serveDir, settled, shot, tmp } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";
const ids = (list) => list.map((b) => b.id).sort();
const pill = (page, name) => page.locator(".row .strip .pill", { hasText: new RegExp(`^${name}`) });
const pillCount = (page, name) => pill(page, name).locator(".n").count().then(async (n) => (n ? pill(page, name).locator(".n").textContent() : null));
const countLine = (page) => page.$eval(".countline .count b", (el) => el.textContent);
const firstBrick = (page) => page.$eval(".wall .col:first-child .brick", (el) => el.dataset.id);

describe("the filter row, columns, bars and the brick's caption", { skip, timeout: 180000 }, () => {
  let browser, local, fx;
  before(async () => {
    fx = fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("each pill filters and shows its count; a pill with no cards shows none", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    const names = await page.$$eval(".row .strip .pill > span:first-child", (els) => els.map((el) => el.textContent));
    assert.deepEqual(names, ["All", "Website", "App", "Motion", "Poster", "Hero", "Nav", "Menu", "Footer", "Gallery", "Starred"]);
    assert.equal(await pillCount(page, "All"), null, "All carries no count");
    assert.equal(await pillCount(page, "Hero"), "3");
    assert.equal(await pillCount(page, "Starred"), String(fx.counts.starred));
    await pill(page, "Hero").click();
    assert.deepEqual(ids(await bricks(page)), ["0001", "0004", "0026"]);
    assert.equal(await countLine(page), "3");
    assert.equal(await pill(page, "Hero").getAttribute("aria-pressed"), "true");
    await pill(page, "Menu").click();
    assert.deepEqual(ids(await bricks(page)), ["0009"], "one pill at a time");
    await pill(page, "Starred").click();
    assert.equal((await bricks(page)).length, fx.counts.starred);
    await pill(page, "All").click();
    assert.equal((await bricks(page)).length, fx.counts.library);
    // To review holds no poster, hero or starred card: those pills show no count.
    await page.click(".tab[data-tab=review]");
    assert.equal(await pillCount(page, "Hero"), null);
    assert.equal(await pillCount(page, "Website"), String(fx.counts.review));
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("pills combine with search, Parts and Colour; the count line follows", async () => {
    const page = await open(browser, null);
    // Measured looks are not in the made-up library: two cards get a colour here.
    await page.route("**/api/library*", async (route) => {
      const res = await route.fetch();
      const v = await res.json();
      for (const r of v.cards) if (["0004", "0012"].includes(r.id)) r.looks = { ground: "red", accents: [] };
      route.fulfill({ response: res, json: v });
    });
    await page.goto(local.url);
    await settled(page);
    await pill(page, "Website").click();
    assert.equal(await countLine(page), "12");
    await page.fill(".search input", "footer");
    assert.deepEqual(ids(await bricks(page)), ["0004", "0011", "0026"]);
    await page.click(".countline .drop button:has-text('Parts')");
    const parts = await page.$$eval(".drop .list [role=option]", (els) => els.map((el) => el.textContent.trim()));
    assert.ok(parts.includes("Gallery2"), `the Parts list counts with the other filters on: ${parts}`);
    await page.click(".drop .list [role=option]:has-text('Gallery')");
    assert.deepEqual(ids(await bricks(page)), ["0004", "0026"]);
    assert.equal(await countLine(page), "2");
    assert.match(await page.textContent(".countline .drop .pill.on"), /Gallery/);
    await page.fill(".search input", "");
    await page.click(".countline .drop button:has-text('Gallery')");
    await page.click(".drop .list [role=option]:has-text('Any')");
    await page.click(".countline .drop button:has-text('Colour')");
    await page.click(".drop .list [role=option]:has-text('Red')");
    assert.deepEqual(ids(await bricks(page)), ["0004", "0012"]);
    await pill(page, "Hero").click();
    assert.deepEqual(ids(await bricks(page)), ["0004"]);
    await page.waitForTimeout(200);
    await shot(page, "row-combined-1440-light");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test('"/" focuses search; sort orders change the wall', async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.click("body", { position: { x: 700, y: 140 } });
    await page.keyboard.press("/");
    assert.equal(await page.evaluate(() => document.activeElement.type), "search");
    await page.keyboard.press("Escape");
    assert.equal(await firstBrick(page), "0001", "Newest first");
    await page.selectOption(".sort select", "old");
    assert.equal(await firstBrick(page), "0026", "Oldest first");
    await page.selectOption(".sort select", "kind");
    assert.equal(await firstBrick(page), "0018", "By type: apps first");
    await page.context().close();
  });

  test("the edge: a hairline and a soft shadow while the row goes on, light and dark", async () => {
    for (const dark of [false, true]) {
      const page = await open(browser, local.url, { width: 390, height: 844, dark });
      await settled(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForSelector(".strip-wrap[data-more]");
      const edge = await page.$eval(".strip-wrap .edge", (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(), p = el.parentElement.querySelector(".pill").getBoundingClientRect(); return { w: b.width, bg: s.backgroundImage, line: s.boxShadow, o: s.opacity, top: b.top - p.top, bottom: p.bottom - b.bottom }; });
      assert.equal(edge.o, "1");
      assert.equal(edge.w, 24);
      assert.match(edge.bg, dark ? /rgba\(0, 0, 0, 0\.08\) 60%.*rgba\(0, 0, 0, 0\.2\)/ : /rgba\(0, 0, 0, 0\.03\) 60%.*rgba\(0, 0, 0, 0\.07\)/);
      assert.match(edge.line, /inset/);
      assert.ok(edge.top >= 0 && edge.bottom >= 0, "the hairline and the shadow never go past the pills");
      await shot(page, `row-edge-390-${dark ? "dark" : "light"}`);
      // More filters sits outside the scroll, the filter icon on a phone.
      const more = page.getByRole("button", { name: "More filters" });
      assert.ok(await more.isVisible());
      assert.equal(await more.textContent(), "");
      await more.click();
      assert.equal(await more.getAttribute("aria-expanded"), "true");
      await page.$eval(".strip", (el) => el.scrollTo({ left: el.scrollWidth }));
      await page.waitForSelector(".strip-wrap:not([data-more])");
      assert.equal(await page.$(".columns"), null, "the phone is always two columns");
      await page.context().close();
    }
  });

  test("columns: the switch changes the wall and survives a reload", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    assert.equal(await page.$eval(".columns [aria-pressed=true]", (el) => el.getAttribute("aria-label")), "4 columns");
    await page.click(".columns [aria-label='3 columns']");
    assert.equal(await page.$eval(".wall", (el) => el.dataset.cols), "3");
    await page.click(".columns [aria-label='2 columns']");
    assert.equal(await page.$eval(".wall", (el) => el.dataset.cols), "2");
    await page.reload();
    await settled(page);
    assert.equal(await page.$eval(".wall", (el) => el.dataset.cols), "2");
    assert.equal(await page.$eval(".columns [aria-pressed=true]", (el) => el.getAttribute("aria-label")), "2 columns");
    await page.click(".columns [aria-label='4 columns']");
    await page.context().close();
  });

  test("the bars: under them the count line; away past 220px down, back on any scroll up; put with reduced motion", async () => {
    for (const [width, height, above] of [[1440, 900, 122], [390, 844, 164]]) {
      const page = await open(browser, local.url, { width, height });
      await settled(page);
      assert.equal(await page.$eval(".bars", (el) => el.getBoundingClientRect().height), above);
      assert.equal(await page.$eval(".countline", (el) => el.getBoundingClientRect().top), above);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--above").trim()), `${above}px`);
      await page.mouse.wheel(0, 150);
      await page.waitForTimeout(100);
      assert.equal(await page.$(".bars[data-away]"), null, "not before 220px");
      await page.mouse.wheel(0, 400);
      await page.waitForSelector(".bars[data-away]");
      await page.waitForTimeout(350);
      assert.ok(await page.$eval(".bars", (el) => el.getBoundingClientRect().bottom) <= 0, "gone above the screen");
      await page.mouse.wheel(0, -20);
      await page.waitForSelector(".bars:not([data-away])");
      await page.context().close();
    }
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await open(browser, local.url, { context });
    await settled(page);
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(200);
    assert.equal(await page.$(".bars[data-away]"), null);
    assert.equal(await page.$eval(".bars", (el) => el.getBoundingClientRect().top), 0);
    await context.close();
  });

  test("hover and keyboard focus show the caption and the star", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    const look = (id) => page.$eval(`.brick[data-id='${id}']`, (el) => ({ caption: getComputedStyle(el.querySelector(".caption")).opacity, star: getComputedStyle(el.querySelector(".circle.star")).opacity, name: el.querySelector(".caption .name").textContent, meta: el.querySelector(".caption .meta").textContent }));
    assert.equal((await look("0004")).caption, "0");
    await page.hover(".brick[data-id='0004']");
    await page.waitForTimeout(260);
    assert.deepEqual(await look("0004"), { caption: "1", star: "1", name: "a long landing page, every section in one column", meta: "Website · Hero, Nav" });
    await shot(page, "brick-hover-1440-light");
    await page.mouse.move(700, 10);
    await page.waitForTimeout(260);
    assert.equal((await look("0004")).caption, "0");
    // Keyboard: the brick's link takes focus, and the star is the next stop.
    await page.focus(".brick[data-id='0011'] a.open");
    await page.waitForTimeout(260);
    assert.equal((await look("0011")).caption, "1");
    assert.equal((await look("0011")).star, "1");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.closest(".brick")?.dataset.id + " " + document.activeElement.getAttribute("aria-label")), "0011 Star");
    // A To review card has no star until it is kept.
    await page.click(".tab[data-tab=review]");
    assert.equal(await page.$$eval(".brick .circle.star", (els) => els.length), 0);
    await page.context().close();
  });

  test("local: starring from the brick is an edit: the card is marked changed and waits for Save", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    const before = Number(await pillCount(page, "Starred"));
    await page.hover(".brick[data-id='0011']");
    await page.click(".brick[data-id='0011'] .circle.star");
    assert.equal(await page.evaluate(() => location.hash), "", "starring does not open the card");
    assert.equal(await page.getAttribute(".brick[data-id='0011'] .circle.star", "aria-pressed"), "true");
    assert.equal(await page.getAttribute(".brick[data-id='0011']", "data-changed"), "true");
    assert.equal(await pillCount(page, "Starred"), String(before + 1));
    await page.mouse.move(700, 10);
    await page.waitForTimeout(200);
    assert.equal(await page.$eval(".brick[data-id='0011'] .circle.star", (el) => getComputedStyle(el).opacity), "1", "a star that is on stays");
    // Locally it waits for Save: a reload asks first, and nothing was written yet.
    const saved = await (await page.request.get(`${local.url}api/library`)).json();
    assert.equal(saved.cards.find((r) => r.id === "0011").star, false);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("static: a star from the brick is kept in this browser at once", async () => {
    const dir = tmp();
    dashboard(["--static", dir]);
    const site = await serveDir(dir);
    const file = join(tmp(), "lib.json");
    dashboard(["--file", file]);
    const page = await open(browser, site.url);
    await page.waitForSelector("main.page[data-phase=open]");
    await page.setInputFiles("#open-file", file);
    await settled(page);
    await page.hover(".brick[data-id='0011']");
    await page.click(".brick[data-id='0011'] .circle.star");
    assert.equal(await page.getAttribute(".brick[data-id='0011']", "data-changed"), "true");
    await page.waitForTimeout(300);
    await page.reload();
    await settled(page);
    assert.equal(await page.getAttribute(".brick[data-id='0011'] .circle.star", "aria-pressed"), "true");
    assert.equal(await page.getAttribute(".brick[data-id='0011']", "data-changed"), "true");
    assert.deepEqual(page.errors, []);
    site.stop();
    await page.context().close();
  });

  test("screenshots: the row and a hovered brick, light and dark, 1440 and 390", async () => {
    for (const dark of [false, true]) for (const [width, height] of [[1440, 900], [390, 844]]) {
      const page = await open(browser, local.url, { width, height, dark });
      await settled(page);
      await page.evaluate(() => document.fonts.ready);
      if (width === 1440) { await page.hover(".wall .col:nth-child(2) .brick"); await page.waitForTimeout(260); }
      await shot(page, `row-${width}-${dark ? "dark" : "light"}`);
      await page.context().close();
    }
  });
});

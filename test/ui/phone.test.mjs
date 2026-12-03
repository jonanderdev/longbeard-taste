// Feedback from the owner's phone: bigger targets, the filters picked in More filters seen on the row,
// Back kept at the top of a card's page.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { fixture, open, playwright, serveDashboard, settled } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";
const PHONE = { width: 390, height: 844 };

describe("phone feedback", { skip, timeout: 300000 }, () => {
  let browser, local;
  before(async () => {
    fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("on a phone, the row's buttons and the menu are at least 44 wide and 40 high", async () => {
    const page = await open(browser, local.url, PHONE);
    await settled(page);
    for (const name of ["More filters", "More"]) {
      const b = await page.getByRole("button", { name, exact: true }).boundingBox();
      assert.ok(b.width >= 44 && b.height >= 44, `${name}: ${b.width}x${b.height}`);
    }
    const pill = await page.locator(".strip .pill").first().boundingBox();
    assert.ok(pill.height >= 40, `pill ${pill.height}`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("a filter picked in More filters shows on the row, and its × takes it off", async () => {
    const page = await open(browser, local.url, PHONE);
    await settled(page);
    const all = await page.locator(".brick").count();
    await page.getByRole("button", { name: "More filters", exact: true }).click();
    const first = page.locator(".drawer .group:not(.yours) .chips .fp .w").first();
    const label = (await first.locator("span").first().textContent()).trim();
    await first.click();
    await page.keyboard.press("Escape");
    await page.waitForSelector(".drawer", { state: "detached" });
    const on = page.getByRole("button", { name: `Take off ${label}`, exact: true });
    assert.equal(await on.isVisible(), true, "the picked filter is on the row");
    assert.match(await page.getByRole("button", { name: /^More filters, 1 on$/ }).textContent(), /1/);
    assert.ok((await page.locator(".brick").count()) < all);
    await on.click();
    assert.equal(await on.count(), 0);
    assert.equal(await page.locator(".brick").count(), all);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("on a phone, a card's page keeps Back at the top as you scroll", async () => {
    const page = await open(browser, `${local.url}#card/0001`, PHONE);
    await page.waitForSelector(".card-page[data-id='0001']");
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(500);
    const back = page.getByRole("button", { name: "Back to the wall", exact: true });
    const b = await back.boundingBox();
    assert.ok(b && b.y >= 0 && b.y < 80, `Back at ${b?.y}`);
    await back.click();
    await page.waitForSelector(".card-page", { state: "detached", timeout: 5000 });
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("on a phone, a website's full page shows its first screen, the hero, not a slice of empty page", async () => {
    const page = await open(browser, local.url, PHONE);
    await settled(page);
    const id = await page.$eval(".wall .brick[aria-label*='a long landing page']", (el) => el.dataset.id).catch(() => "0004");
    await page.goto(`${local.url}#card/${id}`);
    await page.waitForSelector(`.card-page[data-id='${id}'] .mat.long .view`);
    const q = await page.$eval(".mat .view", (el) => { const b = el.getBoundingClientRect(); return b.height / b.width; });
    assert.ok(Math.abs(q - 0.625) < 0.02, `the first screen, 1440 by 900: ${q}`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("on a phone, no field is under 16px, so the iPhone does not zoom in on focus", async () => {
    for (const url of [local.url, `${local.url}#card/0026`]) {
      const page = await open(browser, url, PHONE);
      if (url.includes("#card")) await page.waitForSelector(".card-page"); else await settled(page);
      const small = await page.$$eval("input:not([type=file]),select,textarea", (els) => els.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.outerHTML.slice(0, 80)));
      assert.deepEqual(small, []);
      await page.context().close();
    }
  });
  test("the ··· menu switches the theme: Dark, kept after a reload, then System again", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const light = await bg();
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
    assert.notEqual(await bg(), light);
    await page.reload();
    await settled(page);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "System", exact: true }).click();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), undefined);
    assert.equal(await bg(), light);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("a phone's sheet closes when dragged down by its handle, and goes back after a short drag", async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    const page = await open(browser, local.url, { context });
    await settled(page);
    const cdp = await context.newCDPSession(page);
    const drag = async (dy) => {
      const b = await page.locator(".drawer .grip").boundingBox();
      const x = Math.round(b.x + b.width / 2), y = Math.round(b.y + b.height / 2);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let i = 1; i <= 6; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + (dy * i) / 6 }] }); await page.waitForTimeout(40); }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(400);
    };
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.waitForSelector(".drawer.menu");
    await drag(30);
    assert.ok(await page.$(".drawer.menu"), "a short drag leaves it open");
    assert.equal(await page.$eval(".drawer.menu", (el) => el.style.transform), "");
    await drag(200);
    await page.waitForSelector(".drawer.menu", { state: "detached", timeout: 3000 });
    assert.deepEqual(page.errors, []);
    await context.close();
  });
});

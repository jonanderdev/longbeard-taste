// Pictures hold their place before they load (the library sends each one's shape), then fade in.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { fixture, open, playwright, serveDashboard } from "./harness.mjs";
import { REMOTE, remoteThumb } from "../fixtures/library.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";

describe("pictures", { skip, timeout: 300000 }, () => {
  let browser, local;
  before(async () => {
    fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("every brick keeps its shape from before its picture loads to after", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    let hold = true;
    const waiting = [];
    await context.route(/\/pictures\//, async (route) => {
      if (!hold) return route.continue();
      await new Promise((ok) => waiting.push(ok));
      return route.continue();
    });
    const page = await open(browser, local.url, { context });
    await page.waitForSelector("main.page:not([data-phase=loading]) .wall .brick");
    await page.waitForTimeout(300);
    const sizes = () => page.$$eval(".wall .brick", (els) => els.map((el) => `${el.dataset.id}:${Math.round(el.getBoundingClientRect().height)}`));
    const before = await sizes();
    assert.equal(await page.locator(".wall .brick img.pic.in").count(), 0, "nothing shown before it loads");
    hold = false;
    waiting.splice(0).forEach((ok) => ok());
    await page.waitForFunction(() => [...document.querySelectorAll(".wall .brick img.pic")].every((i) => i.complete));
    await page.waitForTimeout(300);
    assert.deepEqual(await sizes(), before);
    const pics = await page.locator(".wall .brick img.pic").count();
    assert.ok(pics > 0);
    assert.equal(await page.locator(".wall .brick img.pic.in").count(), pics, "each fades in once loaded");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("To review: a find whose thumbnail is hosted elsewhere keeps its shape from before it loads to after", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    let hold = true;
    const waiting = [];
    await context.route(/\/pictures\//, (route) => route.continue());
    await context.route(`${REMOTE}**`, async (route) => {
      if (hold) await new Promise((ok) => waiting.push(ok));
      return route.fulfill({ contentType: "image/png", body: remoteThumb() });
    });
    const page = await open(browser, local.url, { context });
    await page.waitForSelector("main.page:not([data-phase=loading]) .wall .brick");
    await page.click(".tab[data-tab=review]");
    await page.waitForFunction(() => document.querySelectorAll(".wall .brick img.pic").length && [...document.querySelectorAll(".wall .brick img.pic")].every((i) => !/^https:/.test(i.src) ? i.complete : true));
    await page.waitForTimeout(300);
    const remote = await page.$$eval(".wall .brick", (els) => els.filter((el) => el.querySelector("img.pic")?.src.startsWith("https://thumbs.example.org/")).map((el) => el.dataset.id));
    assert.equal(remote.length, 1, "the fixture has one find with a remote thumbnail");
    const sizes = () => page.$$eval(".wall .brick", (els) => els.map((el) => `${el.dataset.id}:${Math.round(el.getBoundingClientRect().height)}`));
    const before = await sizes();
    hold = false;
    waiting.splice(0).forEach((ok) => ok());
    await page.waitForFunction(() => [...document.querySelectorAll(".wall .brick img.pic")].every((i) => i.complete));
    await page.waitForTimeout(300);
    assert.deepEqual(await sizes(), before);
    assert.deepEqual(page.errors, []);
    await context.close();
  });
  test("with a part filter on, or a part named in the search, a card leads with its picture of that part, else its usual one", async () => {
    const page = await open(browser, local.url, { width: 1440, height: 900 });
    await page.waitForSelector("main.page:not([data-phase=loading]) .wall .brick");
    const lead = () => page.$eval(".brick[data-id='0026']", (el) => ({ part: el.dataset.part, src: el.querySelector("img.pic").getAttribute("src") }));
    assert.equal((await lead()).part, "hero");
    await page.locator(".strip").getByRole("button", { name: /^Footer/ }).click();
    await page.waitForSelector(".brick[data-id='0026'][data-part='footer']");
    assert.match((await lead()).src, /footer/);
    await page.locator(".strip").getByRole("button", { name: /^Footer/ }).click();
    await page.waitForSelector(".brick[data-id='0026'][data-part='hero']");
    // A part named in the search leads too.
    await page.fill("input[type=search]", "footer");
    await page.waitForSelector(".brick[data-id='0026'][data-part='footer']");
    await page.fill("input[type=search]", "");
    await page.waitForSelector(".brick[data-id='0026'][data-part='hero']");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
  test("a card's page holds its picture's or clip's box before it loads, desktop and phone", async () => {
    for (const [width, height] of [[1440, 900], [390, 844]]) for (const id of ["0026", "0005"]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
      let hold = true;
      const waiting = [];
      await context.route(/\/(pictures|motion)\//, async (route) => {
        if (hold) await new Promise((ok) => waiting.push(ok));
        return route.continue();
      });
      const page = await open(browser, null, { context });
      await page.goto(`${local.url}#card/${id}`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(`.card-page[data-id='${id}'] .mat .pic`);
      await page.waitForTimeout(300);
      const box = () => page.$eval(".mat .view .pic", (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
      const before = await box();
      assert.ok(before[0] > 50 && before[1] > 50, `${width} ${id}: a box before loading, ${before}`);
      hold = false;
      waiting.splice(0).forEach((ok) => ok());
      await page.waitForFunction(() => { const el = document.querySelector(".mat .view .pic"); return el.tagName === "VIDEO" ? el.readyState >= 1 : el.complete; });
      await page.waitForTimeout(300);
      const after = await box();
      assert.ok(Math.abs(after[0] - before[0]) <= 2 && Math.abs(after[1] - before[1]) <= 2, `${width} ${id}: ${before} then ${after}`);
      assert.deepEqual(page.errors, []);
      await context.close();
    }
  });
});

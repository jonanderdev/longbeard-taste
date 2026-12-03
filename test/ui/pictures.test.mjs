// Pictures hold their place before they load (the library sends each one's shape), then fade in.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { fixture, open, playwright, serveDashboard } from "./harness.mjs";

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
  test("with a part filter on, a card leads with its picture of that part, else its usual one", async () => {
    const page = await open(browser, local.url, { width: 1440, height: 900 });
    await page.waitForSelector("main.page:not([data-phase=loading]) .wall .brick");
    const lead = () => page.$eval(".brick[data-id='0026']", (el) => ({ part: el.dataset.part, src: el.querySelector("img.pic").getAttribute("src") }));
    assert.equal((await lead()).part, "hero");
    await page.locator(".strip").getByRole("button", { name: /^Footer/ }).click();
    await page.waitForSelector(".brick[data-id='0026'][data-part='footer']");
    assert.match((await lead()).src, /footer/);
    await page.locator(".strip").getByRole("button", { name: /^Footer/ }).click();
    await page.waitForSelector(".brick[data-id='0026'][data-part='hero']");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
});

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
});

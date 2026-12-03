// Tickets #37 and #38: a card's own page at #card/<id> (the picture on its mat, the panel, More like
// this), stepping and going back; and the To review / Agent picked card page, answering as you go.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bricks, dashboard, fixture, open, playwright, serveDashboard, serveDir, settled, shot, tmp } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";
const pill = (page, name) => page.locator(".row .strip .pill", { hasText: new RegExp(`^${name}`) });
const hashId = (page) => page.evaluate(() => (location.hash.match(/^#card\/(.+)$/) || [])[1] || null);
const card = (page) => page.locator(".card-page");
const shown = (page) => page.$eval(".card-page", (el) => el.dataset.id);
const matSrc = (page) => page.$eval(".card-page .mat .view .pic", (el) => el.getAttribute("src"));
const button = (page, name) => page.locator(".card-page .split").getByRole("button", { name, exact: true });
const actions = (page) => page.$$eval(".card-page .actions > *", (els) => els.map((el) => el.textContent.trim()));
async function openCard(page, url, id) {
  await page.goto(`${url}#card/${id}`);
  await page.waitForSelector(`.card-page[data-id='${id}']`);
}

describe("a card's own page", { skip, timeout: 240000 }, () => {
  let browser, local;
  before(async () => {
    fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("a brick opens #card/<id>; the address opens it directly, also after a reload", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.click(".brick[data-id='0001'] a.open");
    await page.waitForSelector(".card-page[data-id='0001']");
    assert.equal(await hashId(page), "0001");
    assert.equal(await page.isVisible("main.page"), false, "the wall steps out of the way");
    assert.equal(await page.textContent(".card-page h1"), "calm serif hero over a warm photo");
    assert.match(await page.textContent(".card-page .meta"), /^Website · added 2026-11-\d\d · #0001$/);
    assert.equal(await card(page).getByRole("link", { name: /Open the site/ }).getAttribute("href"), "https://studio-one.example.com");
    assert.equal(await page.$(".row .strip"), null, "no filter row on a card page");
    await page.reload();
    await page.waitForSelector(".card-page[data-id='0001']");
    const other = await open(browser, `${local.url}#card/0011`);
    await other.waitForSelector(".card-page[data-id='0011']");
    assert.equal(await other.textContent(".card-page h1"), "footer with a giant wordmark");
    // An address with no such card says so, with a way back.
    await other.goto(`${local.url}#card/9999`);
    await other.waitForSelector(".message h2");
    assert.match(await other.textContent(".message"), /No card 9999/);
    assert.deepEqual([...page.errors, ...other.errors], []);
    await page.context().close();
    await other.context().close();
  });

  test("Back, the browser's back and Esc return to the wall at the same scroll, filters on", async () => {
    const page = await open(browser, local.url, { width: 1440, height: 700 });
    await settled(page);
    await pill(page, "Website").click();
    await page.evaluate(() => window.scrollTo(0, 400));
    await page.waitForTimeout(100);
    const y = await page.evaluate(() => scrollY);
    assert.ok(y > 300, `the wall scrolls: ${y}`);
    const id = await page.evaluate(() => [...document.querySelectorAll(".wall .brick")].find((b) => b.getBoundingClientRect().top > 150 && b.getBoundingClientRect().bottom < innerHeight).dataset.id);
    const count = await page.textContent(".countline .count b");
    for (const how of ["Back", "browser", "Esc"]) {
      await page.click(`.brick[data-id='${id}'] a.open`);
      await page.waitForSelector(".card-page");
      assert.equal(await page.evaluate(() => scrollY), 0, "a card page starts at its top");
      if (how === "Back") await button(page, "Back").click();
      else if (how === "browser") await page.goBack();
      else await page.keyboard.press("Escape");
      await page.waitForSelector(".card-page", { state: "detached" });
      assert.equal(await hashId(page), null, how);
      assert.equal(Math.round(await page.evaluate(() => scrollY)), Math.round(y), `${how}: the same scroll`);
      assert.equal(await pill(page, "Website").getAttribute("aria-pressed"), "true", `${how}: the filter stays on`);
      assert.equal(await page.textContent(".countline .count b"), count);
    }
    // Opened straight from its address, Back still goes to the wall.
    await page.goto(`${local.url}#card/0003`);
    await page.waitForSelector(".card-page[data-id='0003']");
    await button(page, "Back").click();
    await page.waitForSelector("main.page .wall");
    assert.equal(await hashId(page), null);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("‹ › step through the wall's current order", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await pill(page, "Hero").click();
    const order = await page.$$eval(".wall .brick", (els) => els.map((el) => el.dataset.id));
    assert.deepEqual([...order].sort(), ["0001", "0004", "0026"]);
    await page.click(".brick[data-id='0001'] a.open");
    await page.waitForSelector(".card-page[data-id='0001']");
    const prev = card(page).getByRole("button", { name: "Previous card" });
    const next = card(page).getByRole("button", { name: "Next card" });
    assert.equal(await prev.isDisabled(), true, "the first has no previous");
    await next.click();
    await page.waitForSelector(".card-page[data-id='0004']");
    assert.equal(await hashId(page), "0004");
    await next.click();
    await page.waitForSelector(".card-page[data-id='0026']");
    assert.equal(await next.isDisabled(), true, "the last has no next");
    await prev.click();
    await page.waitForSelector(".card-page[data-id='0004']");
    // Stepping does not pile up history: one Back is the wall.
    await page.goBack();
    await page.waitForSelector(".card-page", { state: "detached" });
    assert.equal(await pill(page, "Hero").getAttribute("aria-pressed"), "true");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("every field edits the card and marks it changed; kept in this browser on a hosted page", async () => {
    const dir = tmp();
    dashboard(["--static", dir], { TASTE_PATH: "a-made-up-secret-path" });
    const site = await serveDir(dir);
    const url = `${site.url}a-made-up-secret-path/`;
    const page = await open(browser, url);
    await settled(page);
    await openCard(page, url, "0003");
    assert.equal(await button(page, "Star").getAttribute("aria-pressed"), "false");
    await button(page, "Star").click();
    assert.equal(await button(page, "Starred").getAttribute("aria-pressed"), "true");
    await page.fill(".card-page textarea.why", "a mark that holds its own on a flat ground");
    await page.fill(".card-page .addtag input", "logo");
    await page.keyboard.press("Enter");
    await page.fill(".card-page .addtag input", "flat-colour");
    await page.keyboard.press("Enter");
    await card(page).getByRole("button", { name: "Remove logo-mark" }).click();
    await page.click(".card-page .parts button:has-text('hero')");
    const layouts = await page.$$eval(".card-page select.layout option", (els) => els.map((el) => el.value).filter(Boolean));
    const types = await page.$$eval(".card-page select.type option", (els) => els.map((el) => el.value).filter(Boolean));
    assert.ok(layouts.length && types.length, "layouts and type styles to choose from");
    await page.selectOption(".card-page select.layout", layouts[0]);
    await page.selectOption(".card-page select.type", types[0]);
    await page.fill(".card-page input.move", "one shape, centred");
    await page.press(".card-page input.move", "Tab");
    await page.fill(".card-page input.projects", "Sample one, Sample two");
    await page.press(".card-page input.projects", "Tab");
    await button(page, "Select").click();
    assert.equal(await button(page, "Selected").getAttribute("aria-pressed"), "true");
    // The page keeps each edit in IndexedDB as it is made: wait for the last one to land, not a fixed time.
    await page.waitForFunction(() => new Promise((ok) => {
      const q = indexedDB.open("taste", 1);
      q.onerror = () => ok(false);
      q.onsuccess = () => { const g = q.result.transaction("kv").objectStore("kv").get("edits"); g.onsuccess = () => ok(!!g.result?.edits?.some((e) => e.id === "0003" && e.projects?.length === 2)); g.onerror = () => ok(false); };
    }));
    await page.reload();
    await page.waitForSelector(".card-page[data-id='0003']");
    const look = await page.evaluate(() => {
      const c = document.querySelector(".card-page");
      return {
        why: c.querySelector("textarea.why").value,
        tags: [...c.querySelectorAll(".tags .pill .w")].map((el) => el.textContent),
        parts: [...c.querySelectorAll(".parts button[aria-pressed=true]")].map((el) => el.textContent),
        layout: c.querySelector("select.layout").value, type: c.querySelector("select.type").value,
        move: c.querySelector("input.move").value, projects: c.querySelector("input.projects").value,
      };
    });
    assert.deepEqual(look, { why: "a mark that holds its own on a flat ground", tags: ["logo", "flat-colour"], parts: ["hero"], layout: layouts[0], type: types[0], move: "one shape, centred", projects: "Sample one, Sample two" });
    assert.equal(await button(page, "Starred").getAttribute("aria-pressed"), "true");
    assert.equal(await button(page, "Selected").getAttribute("aria-pressed"), "true", "the selection is kept too");
    await button(page, "Back").click();
    await page.waitForSelector(".brick[data-id='0003'][data-changed]");
    assert.deepEqual(page.errors, []);
    await page.context().close();
    site.stop();
  });

  test("a library opened from a file is read only on the card page", async () => {
    const dir = tmp();
    dashboard(["--build", dir]);
    const body = readFileSync(join(dir, "index.html"), "utf8");
    writeFileSync(join(dir, "index.html"), `<!doctype html><html><head><meta charset="utf-8"></head><body>${body}</body></html>`);
    const site = await serveDir(dir);
    const page = await open(browser, `${site.url}#card/0001`);
    await page.waitForSelector(".card-page[data-id='0001']");
    await page.waitForSelector(".card-page textarea.why[readonly]");
    assert.equal(await page.$eval(".card-page select.layout", (el) => el.disabled), true);
    assert.equal(await page.$(".card-page .addtag input"), null, "no Add a tag");
    assert.equal(await card(page).getByRole("button", { name: /Remove / }).count(), 0, "no × on the tags");
    assert.equal(await page.$eval(".card-page .parts button", (el) => el.disabled), true);
    assert.deepEqual(page.errors, []);
    await page.context().close();
    site.stop();
  });

  test("the picture: crops lead, the strip switches to each, the full page last; a tall page fills the mat's width", async () => {
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const page = await open(browser, null, { width, height });
      await openCard(page, local.url, "0026");
      assert.equal(await matSrc(page), "pictures/0026-hero");
      await page.waitForFunction(() => document.querySelector(".card-page .mat .view .pic")?.complete);
      const lead = await page.$eval(".card-page .mat .view .pic", (el) => el.getBoundingClientRect().width);
      assert.ok(lead > width * 0.3, `the lead crop shows large on the mat: ${lead}`);
      const strip = await page.$$eval(".card-page .pics button", (els) => els.map((el) => el.dataset.k));
      assert.deepEqual(strip, ["hero", "footer", "gallery", "phone", "page"], "the lead crop, the other crops in the parts' order, the phone, the full page last");
      assert.equal(await page.$eval(".card-page .pics button[data-k=hero]", (el) => el.getAttribute("aria-pressed")), "true");
      for (const k of ["gallery", "footer", "phone"]) {
        await page.click(`.card-page .pics button[data-k=${k}]`);
        assert.equal(await matSrc(page), `pictures/0026-${k}`);
      }
      await page.click(".card-page .pics button[data-k=page]");
      assert.equal(await matSrc(page), "pictures/0026");
      // A tall page with no crops: its first screen at the mat's full width, never shrunk.
      await openCard(page, local.url, "0004");
      assert.equal(await page.$(".card-page .pics"), null, "one picture: no strip");
      await page.waitForFunction(() => document.querySelector(".card-page .mat .view .pic")?.naturalWidth);
      const fit = await page.$eval(".card-page .mat", (m) => { const p = m.querySelector(".view .pic").getBoundingClientRect(), b = m.getBoundingClientRect(); return { mw: b.width, pw: p.width, ph: p.height, q: m.querySelector(".pic").naturalHeight / m.querySelector(".pic").naturalWidth, top: p.top - b.top }; });
      assert.ok(Math.abs(fit.pw - fit.mw) <= 2, `${width}: the page at the mat's width: ${fit.pw} vs ${fit.mw}`);
      assert.ok(Math.abs(fit.ph / fit.pw - fit.q) < 0.02, `${width}: at its own shape, not squeezed`);
      assert.ok(Math.abs(fit.top) <= 1, `${width}: from its top`);
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  });

  test("desktop: the mat stays pinned under the bars while the panel scrolls, then lets go; phone: picture, panel, More like this", async () => {
    const page = await open(browser, null, { width: 1440, height: 700 });
    await openCard(page, local.url, "0001");
    const top = () => page.$eval(".card-page .mat", (el) => el.getBoundingClientRect().top);
    assert.equal(await top(), 68);
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(400);
    const pinned = await top();
    assert.ok(pinned === 68 || pinned === 4, `pinned under the bars: ${pinned}`);
    await page.mouse.wheel(0, -10);
    await page.waitForTimeout(400);
    assert.equal(await top(), 68, "under the bars when they come back");
    // Past the panel's end, the mat goes up with the page and More like this follows.
    await page.evaluate(() => window.scrollTo(0, document.querySelector(".card-page .more").offsetTop - 200));
    await page.waitForTimeout(400);
    assert.ok(await top() < 0, "let go when the panel ends");
    const more = await page.$$eval(".card-page .more .brick", (els) => els.map((el) => el.dataset.id));
    assert.ok(more.length > 2, "More like this as a wall");
    assert.ok(!more.includes("0001"), "not the card itself");
    assert.equal(await page.$eval(".card-page .more h2", (el) => el.textContent), "More like this");
    await page.context().close();

    const phone = await open(browser, null, { width: 390, height: 844 });
    await openCard(phone, local.url, "0001");
    const ys = await phone.$eval(".card-page", (c) => [".mat", ".panel", ".more"].map((s) => c.querySelector(s).getBoundingClientRect().top));
    assert.ok(ys[0] < ys[1] && ys[1] < ys[2], `picture, panel, More like this: ${ys}`);
    assert.equal(await phone.$eval(".card-page .mat", (el) => getComputedStyle(el).position), "relative", "nothing pinned on a phone");
    assert.equal(await phone.$eval(".card-page .more .wall", (el) => el.dataset.cols), "2");
    assert.deepEqual(phone.errors, []);
    await phone.context().close();
  });

  test("To review: Like and No first, no star; the found line; answering moves on and says how many are left", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.click(".tab[data-tab=review]");
    const order = await page.$$eval(".wall .brick", (els) => els.map((el) => el.dataset.id).sort());
    assert.deepEqual(order, ["0022", "0023", "0024", "0025"]);
    await page.click(".brick[data-id='0022'] a.open");
    await page.waitForSelector(".card-page[data-id='0022']");
    const a = await actions(page);
    assert.deepEqual(a.slice(0, 2), ["Like", "No"]);
    assert.ok(!a.some((x) => /Star/.test(x)), "no star until it is kept");
    assert.match(await page.$eval(".card-page .actions > :first-child", (el) => el.className), /black/);
    assert.match(await page.$eval(".card-page .actions > :nth-child(2)", (el) => el.className), /outline/);
    assert.equal(await page.textContent(".card-page .found"), "Found on Example Finds, for Sample project: close to the starred heroes");
    await shot(page, "card-review-1440-light");
    // A tag added before Like is kept.
    await page.fill(".card-page .addtag input", "warm");
    await page.keyboard.press("Enter");
    await button(page, "Like").click();
    await page.waitForSelector(".card-page[data-id='0023']");
    assert.equal(await page.textContent(".toast"), "Liked. 3 left. Save to bring it in.");
    await button(page, "No").click();
    await page.waitForSelector(".card-page[data-id='0024']");
    assert.equal(await page.textContent(".toast"), "No. 2 left. Save to take it out.");
    await button(page, "No").click();
    await page.waitForSelector(".card-page[data-id='0025']");
    // The last one: back to the tab.
    await button(page, "Like").click();
    await page.waitForSelector(".card-page", { state: "detached" });
    assert.equal(await page.textContent(".toast"), "Liked. 0 left. Save to bring it in.");
    assert.equal(await page.$eval(".tab[aria-current]", (el) => el.dataset.tab), "review");
    assert.equal(await page.$eval(".tab[data-tab=review] .n", (el) => el.textContent), "0");
    // Liked ones are in the library, with the tag; the noes are in no tab (kept, marked removed).
    await page.click(".tab[data-tab=library]");
    const lib = (await bricks(page)).map((b) => b.id);
    assert.ok(lib.includes("0022") && lib.includes("0025"));
    assert.ok(!lib.includes("0023") && !lib.includes("0024"));
    await openCard(page, local.url, "0022");
    assert.deepEqual(await page.$$eval(".card-page .tags .pill .w", (els) => els.map((el) => el.textContent)), ["warm"]);
    assert.ok((await actions(page)).includes("Star"), "kept: the star is back");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("a To review card opened from its address marks To review; a tab on a card page goes to that tab's wall", async () => {
    const page = await open(browser, null);
    await openCard(page, local.url, "0022");
    assert.equal(await page.$eval(".tab[aria-current]", (el) => el.dataset.tab), "review");
    await page.click(".tab[data-tab=picked]");
    await page.waitForSelector(".card-page", { state: "detached" });
    await settled(page);
    assert.equal(await hashId(page), null);
    assert.equal(await page.$eval(".tab[aria-current]", (el) => el.dataset.tab), "picked");
    assert.deepEqual((await bricks(page)).map((b) => b.id).sort(), ["0019", "0020", "0021"]);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("Agent picked: Keep and Remove first; the found line; answering moves on", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.click(".tab[data-tab=picked]");
    await page.click(".brick[data-id='0019'] a.open");
    await page.waitForSelector(".card-page[data-id='0019']");
    const a = await actions(page);
    assert.deepEqual(a.slice(0, 2), ["Keep", "Remove"]);
    assert.ok(!a.some((x) => /Star/.test(x)));
    assert.equal(await page.textContent(".card-page .found"), "Found on Example Gallery, award: matches the starred cards");
    await button(page, "Keep").click();
    await page.waitForSelector(".card-page[data-id='0020']");
    assert.equal(await page.textContent(".toast"), "Kept. 2 left. Save to bring it in.");
    await button(page, "Remove").click();
    await page.waitForSelector(".card-page[data-id='0021']");
    assert.equal(await page.textContent(".toast"), "Removed. 1 left. Save to take it out.");
    await button(page, "Back").click();
    await page.waitForSelector(".card-page", { state: "detached" });
    assert.deepEqual((await bricks(page)).map((b) => b.id), ["0021"]);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("screenshots: light and dark, 1440 and 390", async () => {
    for (const dark of [false, true]) for (const [width, height] of [[1440, 900], [390, 844]]) {
      const page = await open(browser, null, { width, height, dark });
      for (const id of ["0001", "0026", "0024"]) {
        await openCard(page, local.url, id);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForFunction(() => [...document.querySelectorAll(".card-page img")].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete));
        await shot(page, `card-${id}-${width}-${dark ? "dark" : "light"}`);
      }
      await page.evaluate(() => window.scrollTo(0, document.querySelector(".card-page .more").offsetTop - 500));
      await page.waitForTimeout(300);
      await shot(page, `card-more-${width}-${dark ? "dark" : "light"}`);
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  });
});

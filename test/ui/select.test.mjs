// Tickets #39 and #40: selecting cards (the select circle, shift-click, the keyboard, a long press on
// a phone) and the selection bar; the Edit several drawer. And the card page's carry-overs from the
// old drawer: categories, Looks right, Keep / Drop on a new card, Remove from library.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LIBRARY, bricks, dashboard, fixture, open, playwright, serveDashboard, serveDir, settled, shot, tmp } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";
const circle = (id) => `.brick[data-id='${id}'] .circle.select`;
const pressed = (page) => page.$$eval(".brick[data-id] .circle.select[aria-pressed=true]", (els) => els.map((el) => el.closest(".brick").dataset.id).sort());
const count = (page) => page.textContent(".selbar .count");
const hash = (page) => page.evaluate(() => location.hash);
const opacity = (page, sel) => page.$eval(sel, (el) => getComputedStyle(el).opacity);
const bar = (page, name) => page.locator(".selbar").getByRole("button", { name, exact: true });
const drawer = (page) => page.locator(".drawer");
const inDrawer = (page, name) => drawer(page).getByRole("button", { name, exact: true });
const tagRows = (page) => page.$$eval(".drawer .tags .pill", (els) => els.map((el) => [el.querySelector(".w").textContent, el.querySelector(".n").textContent]));
const partState = (page, p) => page.$eval(`.drawer .parts .pill[data-p='${p}']`, (el) => el.dataset.state);
const tabCount = (page, tab) => page.$eval(`.tab[data-tab=${tab}] .n`, (el) => el.textContent);
const actions = (page) => page.$$eval(".card-page .actions > *", (els) => els.map((el) => el.textContent.trim()));
const cardButton = (page, name) => page.locator(".card-page .split").getByRole("button", { name, exact: true });
async function centre(page, sel) {
  await page.locator(sel).scrollIntoViewIfNeeded();
  const b = await page.locator(sel).boundingBox();
  return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
}
// A real touch, through the browser's own input: held for `ms`, moved by `dy` on the way.
async function touch(page, cdp, sel, { ms = 600, dy = 0 } = {}) {
  const { x, y } = await centre(page, sel);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  if (dy) {
    await page.waitForTimeout(100);
    for (let i = 1; i <= 4; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + (dy * i) / 4 }] });
  }
  await page.waitForTimeout(ms);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(150);
}

describe("selecting cards and Edit several", { skip, timeout: 240000 }, () => {
  let browser, local;
  before(async () => {
    fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("desktop: the circle shows on hover or focus; click, shift-click, keyboard; while selecting a click selects; Esc clears", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    assert.equal(await opacity(page, circle("0003")), "0", "hidden at rest");
    assert.equal(await page.$(".selbar"), null, "no bar before a selection");
    await page.hover(".brick[data-id='0003']");
    await page.waitForTimeout(250);
    assert.equal(await opacity(page, circle("0003")), "1", "shown on hover");
    await page.mouse.move(700, 10);
    await page.focus(circle("0001"));
    await page.waitForTimeout(250);
    assert.equal(await opacity(page, circle("0001")), "1", "shown on focus");

    await page.hover(".brick[data-id='0003']");
    await page.click(circle("0003"));
    assert.equal(await hash(page), "", "selecting does not open the card");
    assert.deepEqual(await pressed(page), ["0003"]);
    assert.equal(await count(page), "1 selected");
    // While selecting every brick shows its circle, and a click on the picture selects.
    await page.mouse.move(700, 10);
    await page.waitForTimeout(250);
    assert.equal(await opacity(page, circle("0007")), "1", "every circle shows while selecting");
    await page.click(".brick[data-id='0005'] a.open");
    assert.equal(await hash(page), "");
    assert.deepEqual(await pressed(page), ["0003", "0005"]);
    // Shift-click picks the run from the last one picked, in the wall's order.
    await page.click(circle("0008"), { modifiers: ["Shift"] });
    assert.deepEqual(await pressed(page), ["0003", "0005", "0006", "0007", "0008"]);
    await page.click(".brick[data-id='0005'] a.open");
    assert.deepEqual(await pressed(page), ["0003", "0006", "0007", "0008"]);
    // The keyboard: the circle is a button.
    await page.focus(circle("0010"));
    await page.keyboard.press("Space");
    assert.deepEqual(await pressed(page), ["0003", "0006", "0007", "0008", "0010"]);
    assert.equal(await count(page), "5 selected");

    // Selected: a 3px ink ring, the picture eased to 94% with an 8 radius.
    await page.waitForTimeout(300);
    const look = (id) => page.$eval(`.brick[data-id='${id}']`, (el) => {
      const b = el.getBoundingClientRect(), p = el.querySelector("img.pic").getBoundingClientRect();
      return { ring: getComputedStyle(el.querySelector(".edge")).boxShadow, scale: p.width / b.width, radius: getComputedStyle(el.querySelector("img.pic")).borderRadius };
    });
    const on = await look("0003"), off = await look("0004");
    assert.match(on.ring, /3px/);
    assert.ok(on.scale > 0.93 && on.scale < 0.96, `the picture eases to 94% (${on.scale})`);
    assert.ok(off.scale > 1, "an unselected picture overscans");
    assert.doesNotMatch(off.ring, /3px/);
    await shot(page, "selecting-1440-light");

    // Kept in this browser, as today.
    await page.reload();
    await settled(page);
    assert.equal(await count(page), "5 selected");
    await page.keyboard.press("Escape");
    assert.equal(await page.$(".selbar"), null, "Esc ends selecting");
    assert.deepEqual(await pressed(page), []);
    await page.reload();
    await settled(page);
    assert.deepEqual(await pressed(page), []);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("phone: a long press starts selecting, a move cancels it, then a tap selects; the bar fits the phone", async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    const page = await open(browser, local.url, { context });
    await settled(page);
    const cdp = await context.newCDPSession(page);
    assert.equal(await page.$eval(circle("0003"), (el) => getComputedStyle(el).display), "none", "no circle on a phone until selecting");
    await touch(page, cdp, ".brick[data-id='0003']", { dy: 60 });
    assert.deepEqual(await pressed(page), [], "a move cancels the long press");
    assert.equal(await page.$(".selbar"), null);
    await touch(page, cdp, ".brick[data-id='0003']");
    assert.deepEqual(await pressed(page), ["0003"], "a long press selects");
    assert.equal(await hash(page), "", "and does not open the card");
    assert.equal(await page.$eval(circle("0004"), (el) => [getComputedStyle(el).display, el.getBoundingClientRect().width].join(" ")), "grid 28");
    const { x, y } = await centre(page, ".brick[data-id='0004']");
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(150);
    assert.deepEqual(await pressed(page), ["0003", "0004"], "a tap selects while selecting");
    assert.equal(await hash(page), "");
    assert.equal(await count(page), "2", "a phone shows the number alone");
    assert.equal(await page.getAttribute(".selbar .count", "aria-label"), "2 selected");
    assert.ok((await page.$$eval(".selbar button", (els) => els.map((el) => el.getBoundingClientRect().height))).every((h) => h >= 38), "buttons a thumb can press");
    const b = await page.locator(".selbar").boundingBox();
    assert.deepEqual([b.x, Math.round(b.x + b.width), Math.round(b.y + b.height)], [12, 378, 832], "full width, 12 from the edges");
    assert.deepEqual(await page.$$eval(".selbar button", (els) => els.map((el) => el.textContent.trim() || el.getAttribute("aria-label"))), ["Select all", "Edit", "Copy for Claude", "Clear the selection"]);
    await shot(page, "selecting-390-light");
    assert.deepEqual(page.errors, []);
    await context.close();
  });

  test("Select all shown; Copy for Claude gives the links, whys and the Taste ids line, as today", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await open(browser, local.url, { context });
    await settled(page);
    await page.locator(".row .strip .pill", { hasText: /^Poster/ }).click();
    const shown = (await bricks(page)).map((x) => x.id);
    await page.hover(`.brick[data-id='${shown[0]}']`);
    await page.click(circle(shown[0]));
    await bar(page, `Select all ${shown.length} shown`).click();
    assert.deepEqual(await pressed(page), shown.slice().sort());
    assert.equal(await count(page), `${shown.length} selected`);
    await bar(page, "Clear the selection").click();
    assert.equal(await page.$(".selbar"), null);

    await page.locator(".row .strip .pill", { hasText: /^All/ }).click();
    for (const id of ["0001", "0003"]) { await page.hover(`.brick[data-id='${id}']`); await page.click(circle(id)); }
    await bar(page, "Copy for Claude").click();
    await page.waitForSelector(".toast");
    assert.equal(await page.textContent(".toast"), "Copied 2 references. Paste them to Claude.");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), [
      "References I picked from my Taste library (2):",
      "- https://studio-one.example.com — calm serif hero over a warm photo [0001]",
      "- (no link) — square brand mark on a flat ground [0003]",
      "",
      "Taste ids: 0001,0003",
      "(With Taste: taste_export with these ids, or npm run -s taste -- export --ids 0001,0003 --out <dir>)",
    ].join("\n"));
    assert.deepEqual(page.errors, []);
    await context.close();
  });

  test("Remove asks twice and marks the cards removed (a hosted page keeps it after a reload)", async () => {
    const dir = tmp();
    dashboard(["--static", dir], { TASTE_PATH: "a-made-up-secret-path" });
    const site = await serveDir(dir);
    const url = `${site.url}a-made-up-secret-path/`;
    const page = await open(browser, url);
    await settled(page);
    const before = Number(await tabCount(page, "library"));
    for (const id of ["0003", "0008"]) { await page.hover(`.brick[data-id='${id}']`); await page.click(circle(id)); }
    await bar(page, "Remove").click();
    assert.equal(await page.$$eval(".brick[data-id='0003'], .brick[data-id='0008']", (els) => els.length), 2, "nothing removed on the first press");
    await bar(page, "Press again to remove 2").click();
    await page.waitForSelector(".brick[data-id='0003']", { state: "detached" });
    assert.equal(await page.$(".brick[data-id='0008']"), null);
    assert.equal(await page.$(".selbar"), null, "the removed cards leave the selection");
    assert.equal(await tabCount(page, "library"), String(before - 2));
    assert.match(await page.textContent(".toast"), /^Removed 2/);
    await page.waitForTimeout(300);
    await page.reload();
    await settled(page);
    assert.equal(await page.$(".brick[data-id='0003']"), null, "still removed after a reload");
    assert.equal(await tabCount(page, "library"), String(before - 2));
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("Edit several: every control changes every selected card; Esc and close close it; focus returns", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    for (const id of ["0001", "0002", "0004", "0009"]) { await page.hover(`.brick[data-id='${id}']`); await page.click(circle(id)); }
    await bar(page, "Edit").click();
    await page.waitForSelector(".drawer");
    assert.equal(await page.textContent(".drawer h2"), "Edit 4 cards");
    assert.equal(await page.getAttribute(".drawer", "role"), "dialog");
    assert.ok(await page.evaluate(() => !!document.activeElement.closest(".drawer")), "focus moves into the drawer");
    await page.waitForTimeout(400);
    const box = await drawer(page).boundingBox();
    assert.deepEqual([box.x, box.width, box.height], [1000, 440, 900]);
    assert.equal(await page.$eval(".shade", (el) => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0.18)");

    // Tags with how many carry each; press one to put it on all, × takes one off all, add one to all.
    assert.deepEqual(await tagRows(page), [["web-page", "2/4"], ["big-type", "1/4"], ["poster", "1/4"], ["serif-display", "1/4"], ["web-hero", "1/4"]]);
    await drawer(page).locator(".tags .pill", { hasText: "web-page" }).locator(".w").click();
    await drawer(page).getByRole("button", { name: "Take big-type off all" }).click();
    await page.fill(".drawer .addtag input", "warm");
    await page.keyboard.press("Enter");
    assert.deepEqual(await tagRows(page), [["warm", "4/4"], ["web-page", "4/4"], ["poster", "1/4"], ["serif-display", "1/4"], ["web-hero", "1/4"]]);
    assert.match(await page.$eval(".drawer .tags .pill:first-child", (el) => el.className), /\bpill\b(?!.*outline)/, "on all: a pill at rest");
    assert.match(await page.$eval(".drawer .tags .pill:nth-child(3)", (el) => el.className), /outline/, "on some: an outline pill");

    // Parts: on (all), some (dashed ink), none.
    assert.deepEqual([await partState(page, "hero"), await partState(page, "nav"), await partState(page, "article")], ["some", "some", "none"]);
    assert.equal(await page.$eval(".drawer .parts .pill[data-p='nav']", (el) => getComputedStyle(el).outlineStyle + " " + getComputedStyle(el).borderStyle).then((s) => /dashed/.test(s)), true, "some is a dashed outline");
    await drawer(page).locator(".parts .pill[data-p='nav']").click();
    assert.equal(await partState(page, "nav"), "on");
    await drawer(page).locator(".parts .pill[data-p='hero']").click();
    assert.equal(await partState(page, "hero"), "on");
    await drawer(page).locator(".parts .pill[data-p='hero']").click();
    assert.equal(await partState(page, "hero"), "none", "pressing one on all takes it off all");

    // Star all / Unstar all.
    await inDrawer(page, "Star all").click();
    for (const id of ["0001", "0002", "0004", "0009"]) assert.equal(await page.getAttribute(`.brick[data-id='${id}'] .circle.star`, "aria-pressed"), "true");
    await inDrawer(page, "Unstar all").click();
    for (const id of ["0001", "0002", "0004", "0009"]) assert.equal(await page.getAttribute(`.brick[data-id='${id}'] .circle.star`, "aria-pressed"), "false");
    await inDrawer(page, "Star all").click();

    // Projects.
    await inDrawer(page, "Add to a project").click();
    await page.fill(".drawer .projects input", "Sample site");
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.$$eval(".drawer .projects .pill .w", (els) => els.map((el) => el.textContent)), ["Sample site"]);
    assert.equal(await page.textContent(".drawer .projects .pill .n"), "4/4");
    await drawer(page).getByRole("button", { name: "Take Sample site off all" }).click();
    assert.deepEqual(await page.$$eval(".drawer .projects .pill .w", (els) => els.map((el) => el.textContent)), []);
    await inDrawer(page, "Add to a project").click();
    await page.fill(".drawer .projects input", "Bakery");
    await page.keyboard.press("Enter");

    // Keep them: the new one becomes the library's own.
    assert.equal(await page.textContent(".drawer .fresh p"), "1 new, picked or to review.");
    await inDrawer(page, "Keep it").click();
    assert.equal(await page.$(".drawer .fresh"), null);
    assert.deepEqual((await bricks(page)).find((b) => b.id === "0002").badges, [], "no longer NEW");
    await shot(page, "edit-several-1440-light");

    // Esc closes it, and focus goes back to Edit; so does the close button.
    await page.keyboard.press("Escape");
    await page.waitForSelector(".drawer", { state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Edit");
    assert.equal(await count(page), "4 selected", "Esc in the drawer leaves the selection");
    await bar(page, "Edit").click();
    await inDrawer(page, "Close").click();
    await page.waitForSelector(".drawer", { state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Edit");

    // What the cards now hold.
    await page.goto(`${local.url}#card/0009`);
    await page.waitForSelector(".card-page[data-id='0009']");
    assert.deepEqual(await page.$$eval(".card-page .tags .pill .w", (els) => els.map((el) => el.textContent)), ["web-page", "warm"]);
    assert.deepEqual(await page.$$eval(".card-page .parts .pill.on", (els) => els.map((el) => el.textContent)), ["nav", "menu"], "nav put on all; its own menu kept");
    assert.equal(await cardButton(page, "Starred").getAttribute("aria-pressed"), "true");
    assert.equal(await page.inputValue(".card-page input.projects"), "Bakery");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("Edit several: Remove N from library asks twice; a sheet on a phone; light and dark", async () => {
    for (const dark of [false, true]) for (const [width, height] of [[1440, 900], [390, 844]]) {
      const page = await open(browser, local.url, { width, height, dark });
      await settled(page);
      await page.evaluate(() => localStorage.setItem("taste.selected", JSON.stringify(["0001", "0004", "0009"])));
      await page.reload();
      await settled(page);
      await bar(page, "Edit").click();
      await page.waitForSelector(".drawer");
      await page.waitForTimeout(400);
      const b = await drawer(page).boundingBox();
      if (width === 390) assert.ok(b.x === 0 && b.width === 390 && Math.round(b.y + b.height) === 844, "a bottom sheet on a phone");
      await shot(page, `edit-several-${width}-${dark ? "dark" : "light"}`);
      if (width === 1440 && !dark) {
        await inDrawer(page, "Remove 3 from library").click();
        assert.equal(await page.$$eval(".brick[data-id='0001'], .brick[data-id='0004'], .brick[data-id='0009']", (els) => els.length), 3);
        await inDrawer(page, "Press again to remove 3").click();
        await page.waitForSelector(".drawer", { state: "detached" });
        assert.equal(await page.$(".brick[data-id='0004']"), null);
        assert.equal(await page.$(".selbar"), null);
      }
      assert.deepEqual(page.errors, []);
      await page.context().close();
    }
  });

  test("card page: categories, Keep / Drop on a new card, Remove from library, Looks right", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    // Categories: what a designer comes to it for.
    await page.goto(`${local.url}#card/0003`);
    await page.waitForSelector(".card-page[data-id='0003']");
    const cats = page.locator(".card-page .cats .pill");
    assert.ok((await cats.count()) > 3, "the library's categories");
    assert.equal(await page.locator(".card-page .field", { hasText: "What a designer comes to it for" }).count(), 1);
    await cats.first().click();
    assert.equal(await cats.first().getAttribute("aria-pressed"), "true");
    await shot(page, "card-categories-1440-light");

    // A new card: Keep and Drop first, then the next new one in the wall's order.
    await page.keyboard.press("Escape");
    await page.waitForSelector(".card-page", { state: "detached" });
    await page.click(".brick[data-id='0002'] a.open");
    await page.waitForSelector(".card-page[data-id='0002']");
    assert.deepEqual((await actions(page)).slice(0, 2), ["Keep", "Drop"]);
    await cardButton(page, "Keep").click();
    await page.waitForSelector(".card-page[data-id='0006']");
    assert.equal(await page.textContent(".toast"), "Kept. 2 new left. Save to bring it in.");
    await cardButton(page, "Drop").click();
    await page.waitForSelector(".card-page[data-id='0010']");
    assert.equal(await page.textContent(".toast"), "Dropped. 1 new left. Save to take it out.");
    await cardButton(page, "Keep").click();
    await page.waitForSelector(".card-page", { state: "detached" });
    assert.equal(await page.textContent(".toast"), "Kept. 0 new left. Save to bring it in.");
    const wall = await bricks(page);
    assert.deepEqual(wall.find((b) => b.id === "0002").badges, []);
    assert.equal(wall.find((b) => b.id === "0006"), undefined, "dropped: marked removed");

    // Remove from library: a quiet link at the foot, asking twice.
    await page.click(".brick[data-id='0011'] a.open");
    await page.waitForSelector(".card-page[data-id='0011']");
    await cardButton(page, "Remove from library").click();
    assert.equal(await page.$(".card-page[data-id='0011']") !== null, true, "nothing on the first press");
    await cardButton(page, "Press again to remove").click();
    await page.waitForSelector(".card-page", { state: "detached" });
    assert.equal(await page.$(".brick[data-id='0011']"), null);
    assert.match(await page.textContent(".toast"), /^Removed/);
    assert.deepEqual(page.errors, []);
    await page.context().close();

    // An unsure card (parts proposed by looking, unsure): Looks right accepts what was proposed.
    const f = join(LIBRARY, "cards", "0012.json");
    const c = JSON.parse(readFileSync(f, "utf8"));
    const parts = c.mine.parts;
    delete c.mine.parts;
    c.proposed = { ...c.proposed, parts, parts_sure: "low" };
    writeFileSync(f, JSON.stringify(c));
    try {
      const p2 = await open(browser, `${local.url}#card/0012`);
      await p2.waitForSelector(".card-page[data-id='0012']");
      assert.match(await p2.textContent(".card-page .field.parts-field .lab"), /proposed by looking/);
      await cardButton(p2, "Looks right").click();
      assert.equal(await p2.locator(".card-page").getByRole("button", { name: "Looks right" }).count(), 0);
      assert.doesNotMatch(await p2.textContent(".card-page .field.parts-field .lab"), /proposed by looking/);
      assert.match(await p2.textContent(".toast"), /^Kept as it is/);
      assert.equal(await p2.getAttribute(".brick[data-id='0012']", "data-changed"), "true");
      assert.deepEqual(p2.errors, []);
      await p2.context().close();
    } finally { fixture(); }
  });
});

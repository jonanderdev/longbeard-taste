// Ticket #34: More filters, a drawer (a bottom sheet on a phone) with your own row first, then every
// other facet as pills with counts; a hovered pill pins to the row.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { bricks, fixture, open, playwright, serveDashboard, settled, shot } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";
const ids = (list) => list.map((b) => b.id).sort();
const DEFAULT_ROW = ["Website", "App", "Motion", "Poster", "Hero", "Nav", "Menu", "Footer", "Gallery", "Starred"];

// Measured looks, layout, type, projects and "check these" are not in the made-up library: a few
// cards get them here, the same way every time.
const LOOKS = {
  "0001": { layout: "split", face: "serif", looks: { tone: "light", shape: "landscape", density: "airy", lead: "pictures" }, projects: ["Sample project"] },
  "0004": { layout: "stacked", face: "sans", looks: { tone: "light", shape: "long", density: "dense", lead: "type" }, unsure: true },
  "0009": { layout: "split", face: "sans", looks: { tone: "dark", shape: "landscape", density: "balanced", lead: "type" }, projects: ["Sample project"] },
  "0011": { layout: "grid", face: "mono", looks: { tone: "dark", shape: "landscape", density: "dense", lead: "type" }, unsure: true },
  "0016": { face: "serif", looks: { tone: "light", shape: "square", density: "airy", lead: "type" }, projects: ["Other project"] },
};
const dress = (v) => { for (const r of v.cards) Object.assign(r, LOOKS[r.id] || {}); return v; };
async function withLooks(page) {
  await page.route("**/api/library*", async (route) => {
    const res = await route.fetch();
    route.fulfill({ response: res, json: dress(await res.json()) });
  });
}

// What each facet means, written out apart from the app: one test per facet, all of them on at once.
function facetHas(r, key, v) {
  switch (key) {
    case "show": return v === "new" ? r.status === "inbox" : v === "unsure" ? !!r.unsure : v === "untagged" ? !r.tags.length : v === "edited" ? false : true;
    case "kind": return r.kind === v;
    case "format": return r.format.includes(v) || r.tags.includes(v);
    case "tag": return r.tags.includes(v);
    case "layout": return r.layout === v;
    case "face": return r.face === v;
    case "project": return (r.projects || []).includes(v);
    default: return r.looks?.[key] === v;
  }
}
const facetShows = (cards, on) => cards.filter((r) => r.status !== "review" && on.every(([k, v]) => facetHas(r, k, v))).map((r) => r.id).sort();

const drawer = (page) => page.getByRole("dialog", { name: "More filters" });
const openFilters = async (page) => { await page.getByRole("button", { name: "More filters" }).click(); await drawer(page).waitFor(); };
const yourRow = (page) => page.$$eval(".drawer .yours .pill .w", (els) => els.map((el) => el.dataset.label));
const shownRow = (page) => page.$$eval(".row .strip .pill > span:first-child", (els) => els.map((el) => el.textContent).slice(1));
const facetPill = (page, facet, value) => page.locator(`.drawer .fp[data-facet="${facet}"][data-v="${value}"]`);

describe("More filters and your own row", { skip, timeout: 240000 }, () => {
  let browser, local, fx, cards;
  before(async () => {
    fx = fixture();
    browser = await pw.chromium.launch();
    local = await serveDashboard();
    cards = dress(await (await fetch(`${local.url}api/library`)).json()).cards;
  });
  after(async () => { local?.stop(); await browser?.close(); });

  test("the drawer: your row first, then Show and every facet with counts; the foot counts and shows", async () => {
    const page = await open(browser, null);
    await withLooks(page);
    await page.goto(local.url);
    await settled(page);
    await openFilters(page);
    assert.deepEqual(await yourRow(page), DEFAULT_ROW);
    assert.equal(await page.locator(".drawer .yours .pill .x").count(), 10, "each pinned pill has its ×");
    await drawer(page).getByRole("button", { name: "Reset row" }).waitFor();
    const groups = await page.$$eval(".drawer .group > .lab", (els) => els.map((el) => el.textContent.split(" · ")[0]));
    assert.deepEqual(groups, ["Your row", "Show", "Kind", "Format", "Layout", "Type style", "Light or dark", "Shape", "Density", "Led by", "Project", "Tags"]);
    const show = await page.$$eval(".drawer .fp[data-facet=show] .w > span:first-child", (els) => els.map((el) => el.textContent));
    assert.deepEqual(show, ["New", "Check these", "Changed", "No tags"]);
    assert.equal(await facetPill(page, "show", "new").locator(".n").textContent(), String(fx.counts.new));
    assert.equal(await facetPill(page, "layout", "split").locator(".n").textContent(), "2");
    assert.match(await page.textContent(".drawer-foot p"), new RegExp(`^${fx.counts.library} references`));
    await facetPill(page, "show", "new").locator(".w").click();
    assert.equal(await facetPill(page, "show", "new").locator(".w").getAttribute("aria-pressed"), "true");
    assert.match(await page.textContent(".drawer-foot p"), new RegExp(`^${fx.counts.new} references`));
    assert.equal((await bricks(page)).length, fx.counts.new, "filters apply as tapped");
    await shot(page, "filters-1440-light");
    await drawer(page).getByRole("button", { name: `Show ${fx.counts.new}` }).click();
    await drawer(page).waitFor({ state: "detached" });
    assert.equal((await bricks(page)).length, fx.counts.new);
    await openFilters(page);
    await drawer(page).getByRole("button", { name: "Clear" }).click();
    assert.equal((await bricks(page)).length, fx.counts.library);
    assert.equal(await facetPill(page, "show", "new").locator(".w").getAttribute("aria-pressed"), "false");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("every facet filters as it means, alone and together, and counts with the others on", async () => {
    const page = await open(browser, null);
    await withLooks(page);
    await page.goto(local.url);
    await settled(page);
    await openFilters(page);
    const tries = [["show", "new"], ["show", "unsure"], ["show", "untagged"], ["kind", "poster"], ["format", "web-page"], ["layout", "split"], ["face", "sans"], ["tone", "dark"], ["shape", "landscape"], ["density", "airy"], ["lead", "type"], ["project", "Sample project"], ["tag", "poster"]];
    for (const [k, v] of tries) {
      await facetPill(page, k, v).locator(".w").click();
      assert.deepEqual(ids(await bricks(page)), facetShows(cards, [[k, v]]), `${k} ${v}`);
      await facetPill(page, k, v).locator(".w").click();
      assert.equal((await bricks(page)).length, fx.counts.library, `${k} ${v} comes off`);
    }
    // Several at once: each facet adds to the others, and a facet's counts follow the rest.
    await facetPill(page, "lead", "type").locator(".w").click();
    await facetPill(page, "shape", "landscape").locator(".w").click();
    assert.deepEqual(ids(await bricks(page)), facetShows(cards, [["lead", "type"], ["shape", "landscape"]]));
    assert.equal(await facetPill(page, "tone", "dark").locator(".n").textContent(), String(facetShows(cards, [["lead", "type"], ["shape", "landscape"], ["tone", "dark"]]).length));
    assert.equal(await facetPill(page, "tone", "light").locator(".n").count(), 0, "a value no card shown has stays, with no count");
    await facetPill(page, "tone", "dark").locator(".w").click();
    await facetPill(page, "tag", "web-page").locator(".w").click();
    assert.deepEqual(ids(await bricks(page)), facetShows(cards, [["lead", "type"], ["shape", "landscape"], ["tone", "dark"], ["tag", "web-page"]]));
    assert.deepEqual(ids(await bricks(page)), ["0009", "0011"]);
    // A single-value facet: another value takes the place of the first.
    await facetPill(page, "tone", "light").locator(".w").click();
    assert.equal(await facetPill(page, "tone", "dark").locator(".w").getAttribute("aria-pressed"), "false");
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("pin, unpin, reorder by mouse and by keys, Reset row: the row changes and survives a reload", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.evaluate(() => localStorage.removeItem("taste.row"));
    await page.reload();
    await settled(page);
    await openFilters(page);
    // A hovered pill shows + to pin it; a pinned one has none.
    const kinetic = facetPill(page, "tag", "kinetic");
    assert.equal(await kinetic.locator(".pin").isVisible(), false);
    await kinetic.hover();
    assert.equal(await kinetic.locator(".pin").isVisible(), true);
    await kinetic.locator(".pin").click();
    assert.deepEqual(await yourRow(page), [...DEFAULT_ROW, "kinetic"]);
    assert.deepEqual(await shownRow(page), [...DEFAULT_ROW, "kinetic"]);
    assert.equal(await kinetic.locator(".pin").count(), 0, "pinned: no +");
    // ×: off the row.
    await page.getByRole("button", { name: "Take Poster off your row" }).click();
    const unpinned = DEFAULT_ROW.filter((x) => x !== "Poster");
    assert.deepEqual(await yourRow(page), [...unpinned, "kinetic"]);
    // Keys: the focused pill moves with the arrows.
    await page.locator(".drawer .yours .pill .w[data-label=App]").focus();
    await page.keyboard.press("ArrowLeft");
    assert.deepEqual((await yourRow(page)).slice(0, 2), ["App", "Website"]);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.label), "App", "focus stays on the moved pill");
    await page.keyboard.press("End");
    assert.equal((await yourRow(page)).at(-1), "App");
    // Mouse: drag Gallery onto the first place.
    const from = await page.locator(".drawer .yours .pill[data-label=Gallery]").boundingBox();
    const to = await page.locator(".drawer .yours .pill[data-label=Website]").boundingBox();
    await page.mouse.move(from.x + 10, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x - 20, from.y + 10, { steps: 4 });
    await page.mouse.move(to.x + 4, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    const moved = await yourRow(page);
    assert.equal(moved[0], "Gallery", `dragged first: ${moved}`);
    await page.keyboard.press("Escape");
    assert.deepEqual(await shownRow(page), moved);
    await page.reload();
    await settled(page);
    assert.deepEqual(await shownRow(page), moved, "kept after a reload");
    await openFilters(page);
    await drawer(page).getByRole("button", { name: "Reset row" }).click();
    assert.deepEqual(await yourRow(page), DEFAULT_ROW);
    await page.reload();
    await settled(page);
    assert.deepEqual(await shownRow(page), DEFAULT_ROW);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test("a pinned pill filters from the row; a pinned facet with no cards shows no count", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.evaluate(() => localStorage.removeItem("taste.row"));
    await openFilters(page);
    await facetPill(page, "show", "new").hover();
    await facetPill(page, "show", "new").locator(".pin").click();
    await facetPill(page, "show", "edited").hover();
    await facetPill(page, "show", "edited").locator(".pin").click();
    await page.keyboard.press("Escape");
    await page.locator(".row .strip .pill", { hasText: /^New/ }).click();
    assert.equal((await bricks(page)).length, fx.counts.new);
    assert.equal(await page.locator(".row .strip .pill", { hasText: /^Changed/ }).locator(".n").count(), 0);
    await page.evaluate(() => localStorage.removeItem("taste.row"));
    await page.context().close();
  });

  test("blocked storage loses the row for the visit only, with no error", async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await context.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } }); });
    const page = await open(browser, local.url, { context });
    await settled(page);
    assert.deepEqual(await shownRow(page), DEFAULT_ROW);
    await openFilters(page);
    await page.getByRole("button", { name: "Take Hero off your row" }).click();
    await page.keyboard.press("Escape");
    assert.deepEqual(await shownRow(page), DEFAULT_ROW.filter((x) => x !== "Hero"), "changed for this visit");
    await page.reload();
    await settled(page);
    assert.deepEqual(await shownRow(page), DEFAULT_ROW, "and back to the defaults after");
    assert.deepEqual(page.errors, []);
    await context.close();
  });

  test("Esc closes and focus returns to More filters; on a phone it is a sheet from the filter icon", async () => {
    const page = await open(browser, local.url);
    await settled(page);
    await page.getByRole("button", { name: "More filters" }).focus();
    await page.keyboard.press("Enter");
    await drawer(page).waitFor();
    await page.keyboard.press("Escape");
    await drawer(page).waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "More filters");
    await page.context().close();
    for (const dark of [false, true]) {
      const phone = await open(browser, local.url, { width: 390, height: 844, dark });
      await settled(phone);
      await phone.locator(".row .round[aria-label='More filters']").click();
      await drawer(phone).waitFor();
      await phone.waitForTimeout(400);
      const box = await phone.$eval(".drawer", (el) => { const b = el.getBoundingClientRect(); return { left: b.left, width: b.width, bottom: b.bottom }; });
      assert.deepEqual(box, { left: 0, width: 390, bottom: 844 }, "a bottom sheet");
      await shot(phone, `filters-390-${dark ? "dark" : "light"}`);
      await phone.context().close();
    }
    const darkDesk = await open(browser, local.url, { dark: true });
    await settled(darkDesk);
    await openFilters(darkDesk);
    await facetPill(darkDesk, "show", "unsure").hover();
    await darkDesk.waitForTimeout(400);
    await shot(darkDesk, "filters-1440-dark");
    await darkDesk.context().close();
  });
});

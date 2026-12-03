// The browser test harness: the made-up library, the dashboard in each of its modes, and a
// Chromium page through Playwright. Every UI test file starts from here.
//   npm run test:ui                       all of test/ui/*.test.mjs
//   TASTE_SHOTS=<dir> npm run test:ui     also writes the screenshots the tests take
import { spawn, spawnSync } from "node:child_process";
import { after } from "node:test";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { makeLibrary, REMOTE, remoteThumb } from "../fixtures/library.mjs";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const LIBRARY = join(ROOT, "cache/test/library");
const ENV = { ...process.env, TASTE_CONFIG: "taste.test.config.json" };
delete ENV.TASTE_LIBRARY;

// Playwright is not a dependency of the app: it is found where the machine has it (NODE_PATH, or a global install).
export function playwright() {
  const req = createRequire(import.meta.url);
  for (const p of ["playwright", "playwright-core", "@playwright/test"]) { try { return req(p); } catch { /* next */ } }
  return null;
}

// A fresh made-up library where TASTE_CONFIG=taste.test.config.json looks for it.
export const fixture = () => makeLibrary(LIBRARY);
export const tmp = (name = "taste-ui-") => mkdtempSync(join(tmpdir(), name));

// Every server and dashboard the harness starts is stopped when the file's tests end, also when a
// test fails before its own stop(): an open server keeps the file's process alive and `node --test`
// would wait on it for ever.
const open_ = new Set();
const track = (stop) => { const s = () => { open_.delete(s); stop(); }; open_.add(s); return s; };
after(() => { for (const s of [...open_]) s(); });
process.on("exit", () => { for (const s of [...open_]) { try { s(); } catch { /* exiting */ } } });

let nextPort = 4400 + Math.floor(Math.random() * 400);
// `npm run dashboard` on a free port; resolves once it listens.
export function serveDashboard(args = []) {
  const port = nextPort++;
  const p = spawn(process.execPath, ["bin/dashboard.mjs", "--port", String(port), ...args], { cwd: ROOT, env: ENV, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  return new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error(`dashboard did not start: ${out}`)), 15000);
    const seen = (d) => { out += d; if (out.includes("Taste dashboard:")) { clearTimeout(t); ok({ url: `http://127.0.0.1:${port}/`, stop: track(() => p.kill()), log: () => out }); } };
    p.stdout.on("data", seen);
    p.stderr.on("data", (d) => (out += d));
    p.on("exit", (c) => { clearTimeout(t); no(new Error(`dashboard exited ${c}: ${out}`)); });
  });
}
// A one-shot dashboard command (--build, --static, --file); throws with its output when it fails.
export function dashboard(args, env = {}) {
  const r = spawnSync(process.execPath, ["bin/dashboard.mjs", ...args], { cwd: ROOT, env: { ...ENV, ...env }, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`dashboard ${args.join(" ")} failed: ${r.stdout}${r.stderr}`);
  return r.stdout;
}

const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".txt": "text/plain" };
// A folder served as a static site, as Netlify or the Claude page would.
export function serveDir(dir) {
  const server = createServer((req, res) => {
    let f = join(dir, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
    if (!resolve(f).startsWith(resolve(dir)) || !existsSync(f)) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "content-type": TYPES[extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(f));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}/`, stop: track(() => { server.close(); server.closeAllConnections(); }) })));
}

// A page at a size and colour scheme; collects page errors so a test can assert there are none.
export async function open(browser, url, { width = 1440, height = 900, dark = false, context: ctx } = {}) {
  const context = ctx || await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? "dark" : "light", acceptDownloads: true });
  // A find's thumbnail hosted elsewhere: served here, so no test reaches the network.
  if (!ctx) await context.route(`${REMOTE}**`, (route) => route.fulfill({ contentType: "image/png", body: remoteThumb() }));
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.g|Failed to load resource/.test(m.text())) page.errors.push(m.text()); });
  if (url) await page.goto(url);
  return page;
}
// Waits for the wall to show its bricks (or a message), the pictures on screen loaded.
export async function settled(page) {
  await page.waitForSelector("main.page:not([data-phase=loading])");
  await page.waitForFunction(() => [...document.querySelectorAll(".brick img.pic")].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete));
}
export async function shot(page, name) {
  const dir = process.env.TASTE_SHOTS;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`) });
}
// What the wall shows: each brick's id, its size, its badges, and its picture's own size.
export const bricks = (page) => page.$$eval(".wall .brick[data-id]", (els) => els.map((el) => {
  const b = el.getBoundingClientRect();
  const img = el.querySelector("img.pic");
  return { id: el.dataset.id, w: b.width, h: b.height, x: b.left, y: b.top, badges: [...el.querySelectorAll(".badge")].map((x) => x.textContent), nw: img?.naturalWidth || 0, nh: img?.naturalHeight || 0, video: !!el.querySelector("video") };
}));

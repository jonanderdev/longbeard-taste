// The full-page capture of a page that builds itself as it scrolls: sections shown only while they
// are on screen come back blank in a full-page shot, so the capture keeps the page as scrolled.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { ROOT, playwright, tmp } from "./harness.mjs";

const pw = playwright();
const skip = pw ? false : "Playwright is not installed here";

const COLOURS = ["#c8553d", "#1f3b73", "#2f6f4f", "#e4572e"];
const section = (c, i, reveal) => `<section style="height:900px;display:flex;align-items:center;justify-content:center">
  <div class="${reveal && i ? "reveal" : ""}" style="width:1200px;height:700px;background:${c}"></div></section>`;
// reveal: each block after the first shows only while it is on screen, and hides again when it leaves.
const pageOf = (reveal) => `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#fff}.reveal{visibility:hidden}.reveal.on{visibility:visible}</style>
${COLOURS.map((c, i) => section(c, i, reveal)).join("")}
<script>const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("on", e.isIntersecting)));
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));</script>`;

// A local page is reached directly, never through a proxy the machine may have set.
const quiet = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(https?|all|no)_proxy$/i.test(k)));

describe("capture", { skip, timeout: 300000 }, () => {
  let browser, server, base, dir, chrome;
  before(async () => {
    browser = await pw.chromium.launch();
    dir = tmp("taste-capture-");
    // Chrome as root needs --no-sandbox.
    chrome = join(dir, "chrome");
    writeFileSync(chrome, `#!/bin/sh\nexec "${pw.chromium.executablePath()}" --no-sandbox "$@"\n`);
    chmodSync(chrome, 0o755);
    server = createServer((req, res) => { res.setHeader("content-type", "text/html"); res.end(pageOf(req.url.includes("reveal"))); });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => { server?.close(); await browser?.close(); });

  // Run apart (not spawnSync): the page is served from this process.
  const capture = (path, out) => new Promise((done) => {
    const p = spawn(process.execPath, [join(ROOT, "scripts/capture.mjs"), `${base}${path}`, "--out", out, "--wait", "2000"], { env: { ...quiet, CHROME_PATH: chrome } });
    let stderr = "";
    p.stderr.on("data", (d) => (stderr += d));
    p.on("close", (status) => done({ status, stderr }));
  });
  // The colour at the middle of each 900px screen of a PNG, read in the browser.
  const middles = async (file) => {
    const page = await browser.newPage();
    const data = `data:image/png;base64,${readFileSync(file).toString("base64")}`;
    const out = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const at = [];
      for (let y = 450; y < img.height; y += 900) { const [r, gg, b] = g.getImageData(720, y, 1, 1).data; at.push("#" + [r, gg, b].map((v) => v.toString(16).padStart(2, "0")).join("")); }
      return { h: img.height, at };
    }, data);
    await page.close();
    return out;
  };
  const near = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) < 12);

  test("a page whose sections show only while on screen is kept as scrolled, every section in its place", async () => {
    const out = join(dir, "reveal.png");
    const r = await capture("/reveal", out);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /kept the page as scrolled/);
    const { h, at } = await middles(out);
    assert.equal(h, 3600);
    at.forEach((c, i) => assert.ok(near(c, COLOURS[i]), `screen ${i + 1}: ${c}, not ${COLOURS[i]}`));
  });

  test("a plain page is the full-page shot, as before", async () => {
    const out = join(dir, "plain.png");
    const r = await capture("/plain", out);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stderr, /kept the page as scrolled/);
    const { h, at } = await middles(out);
    assert.equal(h, 3600);
    at.forEach((c, i) => assert.ok(near(c, COLOURS[i]), `screen ${i + 1}: ${c}`));
  });
});

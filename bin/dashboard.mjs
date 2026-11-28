#!/usr/bin/env node
// npm run dashboard: browse, search, filter and edit the library in a page.
//
//   npm run dashboard                      serve it on this machine (127.0.0.1), edits saved straight into library/
//     [--port 4321] [--library <dir>]      another library folder; taste.config.json's dashboard.libraries
//                                          lists more to switch between ({ "name": "path" })
//   npm run dashboard -- --build <dir>     a folder to publish as a private Claude page, for the cloud and
//                                          your phone: index.html, library.json, thumbs-*.json (the pictures)
//   npm run dashboard -- --apply <path>    bring in the edits saved in that page: the folder its store's
//                                          "edits" collection was listed into, a listing file, or a list of edits
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, isAbsolute, join, resolve } from "node:path";
import { at, cacheAt, loadConfig, writeIfChanged } from "../src/util.mjs";
import { loadLibrary, saveLibrary } from "../src/library.mjs";
import { applyEdits } from "../src/edits.mjs";
import { refreshFamilies } from "../src/families.mjs";
import { viewOf } from "../src/view.mjs";

const config = loadConfig();
const args = process.argv.slice(2);
const flag = (name, fallback = null) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const APP = at("app");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };

// The libraries this dashboard can open: the main one, and any listed in the config.
const home = flag("library", config.library || "library");
const libraries = { "": { name: home === (config.library || "library") ? "My library" : basename(home), dir: home } };
for (const [name, dir] of Object.entries(config.dashboard?.libraries || {})) libraries[name] = { name, dir };
const dirOf = (key) => { const l = libraries[key || ""]; return l ? (isAbsolute(l.dir) ? l.dir : at(l.dir)) : null; };
const nameOf = (key) => libraries[key || ""]?.name || "Library";

// ------------------------------------------------------------------------------------ --apply
if (args.includes("--apply")) {
  const file = flag("apply");
  if (!file || !existsSync(file)) {
    console.error("usage: npm run dashboard -- --apply <folder or file of edits>");
    process.exit(2);
  }
  // A folder of the store's documents (ArtifactData list with out_dir writes one JSON file each), a
  // store listing ({ docs: [{ id, data: { edit } }] } or a bare list of them), or a plain list of edits.
  let docs;
  if (statSync(file).isDirectory()) {
    const files = [];
    const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : f.name.endsWith(".json") && files.push(join(d, f.name)); };
    walk(file);
    docs = files.sort().map((f) => JSON.parse(readFileSync(f, "utf8")));
  } else {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    docs = Array.isArray(raw) ? raw : raw.docs || raw.documents || raw.items || [];
  }
  const edits = docs.map((d) => d?.data?.edit || d?.edit || d).filter((e) => e && (e.id !== undefined || e.family !== undefined));
  const lib = loadLibrary(dirOf(""));
  const r = applyEdits(lib, edits);
  refreshFamilies(lib.families, lib.cards);
  const written = saveLibrary(lib);
  console.log(`applied ${r.cards.length} card edits and ${r.families.length} family edits; ${written.length} files written`);
  for (const s of r.skipped) console.log(`  skipped: ${s}`);
  for (const w of r.warnings) console.log(`  note: ${w}`);
  console.log("Next: commit library/, delete these rows from the page's store, and rebuild the page (--build) so it shows them as saved.");
  process.exit(r.skipped.length ? 1 : 0);
}

// ------------------------------------------------------------------------------------ --build
if (args.includes("--build")) {
  const out = resolve(flag("build") || cacheAt("dashboard"));
  mkdirSync(out, { recursive: true });
  const lib = loadLibrary(dirOf(""));
  const view = viewOf(lib, { name: nameOf("") });
  // Pictures: the page cannot load them from Pinterest, so they travel with it, a few files of data URIs.
  const dir = cacheAt("thumbs");
  mkdirSync(dir, { recursive: true });
  const todo = view.cards.filter((r) => r.thumb && !existsSync(join(dir, `${r.id}.jpg`)));
  let failed = [];
  for (let i = 0; i < todo.length; i += 12) {
    await Promise.all(todo.slice(i, i + 12).map(async (r) => {
      try {
        const res = await fetch(r.thumb);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        writeFileSync(join(dir, `${r.id}.jpg`), Buffer.from(await res.arrayBuffer()));
      } catch (e) { failed.push(`${r.id}: ${e.message}`); }
    }));
    if (process.stderr.isTTY && todo.length > 60) process.stderr.write(`\rpictures ${Math.min(i + 12, todo.length)} of ${todo.length}`);
  }
  if (process.stderr.isTTY && todo.length > 60) process.stderr.write("\n");
  const own = existsSync(at("library", "pictures")) ? readdirSync(at("library", "pictures")) : [];
  const uri = (path) => `data:${TYPES[extname(path).toLowerCase()] || "image/jpeg"};base64,${readFileSync(path).toString("base64")}`;
  const chunks = [{}];
  let size = 0;
  for (const r of view.cards) {
    const path = r.thumb ? join(dir, `${r.id}.jpg`) : own.find((f) => f.replace(/\.\w+$/, "") === r.id) && join(at("library", "pictures"), own.find((f) => f.replace(/\.\w+$/, "") === r.id));
    if (!path || !existsSync(path)) continue;
    const u = uri(path);
    if (size + u.length > 3_000_000) chunks.push({}), (size = 0);
    chunks.at(-1)[r.id] = u;
    size += u.length;
  }
  chunks.forEach((c, i) => writeFileSync(join(out, `thumbs-${i}.json`), JSON.stringify(c)));
  // GIFs play in a card's detail, so they travel too, one file each, loaded when the card opens.
  // With ffmpeg they go as small MP4s (a GIF is often 10x the size); without it, GIFs up to 4 MB.
  const gifs = [];
  const ffmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
  mkdirSync(join(out, "motion"), { recursive: true });
  mkdirSync(cacheAt("gifs"), { recursive: true });
  for (const r of view.cards.filter((r) => r.anim)) {
    const cached = cacheAt("gifs", `${r.id}.gif`);
    try {
      if (!existsSync(cached)) {
        const res = await fetch(r.anim);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        writeFileSync(cached, Buffer.from(await res.arrayBuffer()));
      }
      let file = `motion/${r.id}.gif`;
      if (ffmpeg) {
        const mp4 = cacheAt("gifs", `${r.id}.mp4`);
        if (!existsSync(mp4)) {
          const x = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", cached, "-movflags", "faststart", "-pix_fmt", "yuv420p", "-vf", "scale='min(960,iw)':-2", "-c:v", "libx264", "-crf", "28", "-an", mp4]);
          if (x.status !== 0) throw new Error(`ffmpeg: ${String(x.stderr).trim().split("\n").pop()}`);
        }
        file = `motion/${r.id}.mp4`;
        writeFileSync(join(out, file), readFileSync(mp4));
      } else {
        if (statSync(cached).size > 4_000_000) throw new Error("GIF over 4 MB and no ffmpeg to shrink it");
        writeFileSync(join(out, file), readFileSync(cached));
      }
      r.anim = file;
      gifs.push(file);
    } catch (e) {
      failed.push(`motion ${r.id}: ${e.message}`);
      r.anim = null;
    }
  }
  view.thumbs = chunks.length;
  for (const r of view.cards) delete r.big;
  writeFileSync(join(out, "library.json"), JSON.stringify(view));
  // One page, its CSS and JS inline; the platform adds the document around it.
  const page = readFileSync(join(APP, "index.html"), "utf8")
    .replace('<link rel="stylesheet" href="app.css">', () => `<style>\n${readFileSync(join(APP, "app.css"), "utf8")}</style>`)
    .replace('<script src="app.js"></script>', () => `<script>window.TASTE_MODE = "cloud";</script>\n<script>\n${readFileSync(join(APP, "app.js"), "utf8").replace(/<\/script/gi, "<\\/script")}</script>`);
  writeFileSync(join(out, "index.html"), page);
  const files = ["library.json", ...chunks.map((_, i) => `thumbs-${i}.json`), ...gifs];
  console.log(`built ${out}: ${view.cards.length} references, ${Object.values(Object.assign({}, ...chunks)).length} pictures in ${chunks.length} files, ${gifs.length} moving${failed.length ? `, ${failed.length} pictures failed (${failed.slice(0, 5).join("; ")})` : ""}`);
  console.log(`Publish it as a private Claude page: file_path ${join(out, "index.html")}, files ${JSON.stringify(Object.fromEntries(files.map((f) => [f, join(out, f)])))}, capabilities {"db": {}, "downloads": true}.`);
  process.exit(0);
}

// ------------------------------------------------------------------------------------ serve
const port = Number(flag("port", config.dashboard?.port || 4321));
const shell = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>\n${body}\n</body></html>`;
const send = (res, code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
const sendJson = (res, code, value) => send(res, code, TYPES[".json"], JSON.stringify(value));

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const key = url.searchParams.get("lib") || "";
  try {
    if (url.pathname === "/" || url.pathname === "/index.html") return send(res, 200, TYPES[".html"], shell(readFileSync(join(APP, "index.html"), "utf8")));
    if (url.pathname === "/app.js" || url.pathname === "/app.css") return send(res, 200, TYPES[extname(url.pathname)], readFileSync(join(APP, url.pathname.slice(1))));
    if (url.pathname === "/api/libraries") return sendJson(res, 200, Object.entries(libraries).map(([k, l]) => ({ key: k, name: l.name })));
    if (url.pathname === "/api/library") {
      const dir = dirOf(key);
      if (!dir || !existsSync(dir)) return sendJson(res, 404, { error: `no library ${key || "(main)"}` });
      return sendJson(res, 200, viewOf(loadLibrary(dir), { name: nameOf(key) }));
    }
    if (url.pathname === "/api/edits" && req.method === "POST") {
      const dir = dirOf(key);
      if (!dir) return sendJson(res, 404, { error: `no library ${key}` });
      let body = "";
      for await (const chunk of req) body += chunk;
      const { edits } = JSON.parse(body || "{}");
      const lib = loadLibrary(dir);
      const result = applyEdits(lib, edits);
      refreshFamilies(lib.families, lib.cards);
      saveLibrary(lib);
      console.log(`saved ${result.cards.length} cards, ${result.families.length} families${result.warnings.length ? `; ${result.warnings.join("; ")}` : ""}`);
      return sendJson(res, 200, { result, view: viewOf(lib, { name: nameOf(key) }) });
    }
    const pic = url.pathname.match(/^\/pictures\/([\w-]+)$/);
    if (pic) {
      const pdir = join(dirOf(key) || "", "pictures");
      const f = existsSync(pdir) && readdirSync(pdir).find((x) => x.replace(/\.\w+$/, "") === pic[1]);
      if (f) return send(res, 200, TYPES[extname(f).toLowerCase()] || "application/octet-stream", readFileSync(join(pdir, f)));
    }
    send(res, 404, "text/plain", "not found");
  } catch (e) {
    sendJson(res, 500, { error: e.message });
  }
});
server.listen(port, "127.0.0.1", () => {
  console.log(`Taste dashboard: http://localhost:${port}  (library: ${dirOf("")}; Ctrl+C to stop)`);
});

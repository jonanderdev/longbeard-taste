#!/usr/bin/env node
// npm run dashboard: browse, search, filter and edit the library in a page.
//
//   npm run dashboard                      serve it on this machine (127.0.0.1), edits saved straight into library/
//     [--port 4321] [--library <dir>]      another library folder; taste.config.json's dashboard.libraries
//                                          lists more to switch between ({ "name": "path" })
//   npm run dashboard -- --build <dir>     a folder to publish as a private Claude page, for the cloud and
//                                          your phone: index.html, library.json, thumbs-*.json (the pictures)
//   npm run dashboard -- --apply <path>    bring in the edits saved in that page: the folder its store's
//                                          "edits" collection was listed into, a listing file, a list of edits,
//                                          or a static page's Export edits file; websites to add are captured
//   npm run dashboard -- --static <dir>    the page alone, no library inside, to host anywhere (Netlify):
//                                          you open a library file in it, and it stays in your browser;
//                                          with TASTE_PATH set (a secret, 16+ letters, digits, - or _) and a
//                                          library here, also a private copy at <dir>/<TASTE_PATH>/ with the
//                                          library beside it
//   npm run dashboard -- --file <path>     the library as one file that page opens (pictures by address,
//                                          live sites' captures inside)
import { createServer } from "node:http";
import { shapeOfFile } from "../src/imagesize.mjs";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { at, cacheAt, loadConfig, writeIfChanged } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { viewOf } from "../src/view.mjs";
import { open as openTaste } from "../src/api.mjs";

const config = loadConfig();
const args = process.argv.slice(2);
const flag = (name, fallback = null) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const APP = at("app");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".mp4": "video/mp4" };

// The libraries this dashboard can open: the main one, and any listed in the config.
const home = flag("library", config.library);
const libraries = { "": { name: home === config.library ? "My library" : basename(home), dir: home } };
for (const [name, dir] of Object.entries(config.dashboard?.libraries || {})) libraries[name] = { name, dir };
const dirOf = (key) => { const l = libraries[key || ""]; return l ? (isAbsolute(l.dir) ? l.dir : at(l.dir)) : null; };
const nameOf = (key) => libraries[key || ""]?.name || "Library";

// The app's script: the standalone Preact + htm file, then the app's files joined in this order
// into one scope (no modules, no build step). Served as app.js, and inlined in every other mode.
const APP_FILES = ["ui.js", "store.js", "filters.js", "icons.js", "wall.js", "bars.js", "row.js", "card.js", "panels.js", "drawers.js", "menu.js", "main.js"];
const appScript = () => `${readFileSync(join(APP, "preact-htm.js"), "utf8")}\n;(function () {\n"use strict";\n${APP_FILES.map((f) => `// ----- app/${f}\n${readFileSync(join(APP, f), "utf8")}`).join("\n")}\n})();\n`;

// One page with its CSS and JS inline, for a mode that is not served by this script.
function pageOf(mode, { whole = false } = {}) {
  const body = readFileSync(join(APP, "index.html"), "utf8")
    .replace('<link rel="stylesheet" href="app.css">', () => `<style>\n${readFileSync(join(APP, "app.css"), "utf8")}</style>`)
    .replace('<script src="app.js"></script>', () => `<script>window.TASTE_MODE = "${mode}";</script>\n<script>\n${appScript().replace(/<\/script/gi, "<\\/script")}</script>`);
  return whole ? shell(body) : body;
}
// The page's leading title, meta, link and style go in the head (the icon is only read there).
const shell = (body) => {
  const head = body.match(/^(?:\s*(?:<title>[^<]*<\/title>|<meta [^>]*>|<link [^>]*>|<style>[\s\S]*?<\/style>))*/)[0];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${head}\n</head><body>\n${body.slice(head.length)}\n</body></html>`;
};

// A live site's capture is the whole page: its card shows the top, 4:5, at twice the grid's width.
const hasFfmpeg = () => spawnSync("ffmpeg", ["-version"]).status === 0;
function cardPicture(path, id, ffmpeg) {
  if (!ffmpeg) return path;
  const small = cacheAt("thumbs", `own-${id}.jpg`);
  mkdirSync(cacheAt("thumbs"), { recursive: true });
  if (!existsSync(small) || statSync(small).mtimeMs < statSync(path).mtimeMs) spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path, "-vf", "scale=472:-2,crop=472:'min(ih,590)':0:0", "-q:v", "4", small]);
  return existsSync(small) ? small : path;
}
// A card's own clip: library/motion/<file>, or null when it is not there.
const ownClip = (dir, anim) => {
  const m = String(anim || "").match(/^motion\/([\w.-]+\.mp4)$/);
  const f = m && join(dir, "motion", m[1]);
  return f && existsSync(f) ? f : null;
};
// An Agent picked card's other states (phone, menu open: pictures/; a scroll clip: motion/) go
// beside a baked page, one file each, loaded when the card opens. Pictures are made small.
function copyStates(view, out, ff) {
  let n = 0;
  const lib = dirOf("");
  for (const r of view.cards) {
    if (!r.states?.length) continue;
    r.states = r.states.filter((st) => {
      const { file } = st;
      const clip = /\.mp4$/i.test(file);
      const src = join(lib, clip ? "motion" : "pictures", file);
      if (!existsSync(src)) return false;
      const dest = join(out, clip ? "motion" : "states", file);
      mkdirSync(dirname(dest), { recursive: true });
      if (!clip && ff) spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-vf", "scale=480:-2,crop=480:'min(ih,1400)':0:0", "-q:v", "4", dest]);
      if (!existsSync(dest)) writeFileSync(dest, readFileSync(src));
      n++;
      // The shape of the copy that is served (a small copy is cut at 1400 high).
      if (!clip) st.q = shapeOfFile(dest) || st.q;
      return true;
    });
  }
  return n;
}
const dataUri = (path) => `data:${TYPES[extname(path).toLowerCase()] || "image/jpeg"};base64,${readFileSync(path).toString("base64")}`;

// The library as one view a static page opens: pictures by address, the owner's own pictures inside.
function fileView({ clips = false } = {}) {
  const view = viewOf(loadLibrary(dirOf("")), { name: nameOf("") });
  const picDir = join(dirOf(""), "pictures");
  const own = existsSync(picDir) ? readdirSync(picDir) : [];
  const ff = hasFfmpeg();
  let inside = 0;
  for (const r of view.cards) {
    // A card's own clip travels only beside a baked page; a single file can't carry it.
    if (!clips && /^motion\//.test(r.anim || "")) r.anim = null;
    if (!clips) delete r.states;
    if (r.thumb) continue;
    const f = own.find((x) => x.replace(/\.\w+$/, "") === r.id);
    if (f) { const p = cardPicture(join(picDir, f), r.id, ff); r.pic = dataUri(p); r.q = shapeOfFile(p) || r.q; inside++; }
  }
  return { view, inside };
}

// ------------------------------------------------------------------------------------ --static
if (args.includes("--static")) {
  const out = resolve(flag("static") || "dist");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "index.html"), pageOf("static", { whole: true }));
  writeFileSync(join(out, "robots.txt"), "User-agent: *\nDisallow: /\n");
  console.log(`wrote ${join(out, "index.html")}: the dashboard alone, no library inside. Host the folder anywhere (netlify.toml publishes it).`);
  const secret = process.env.TASTE_PATH || "";
  if (secret && !/^[A-Za-z0-9_-]{16,}$/.test(secret)) {
    console.error("TASTE_PATH must be 16 or more letters, digits, - or _: no private copy written.");
    process.exit(1);
  }
  if (secret && existsSync(join(dirOf(""), "cards"))) {
    const dir = join(out, secret);
    mkdirSync(dir, { recursive: true });
    const { view } = fileView({ clips: true });
    // Own clips go beside the page, one file each, played from motion/ like the cloud page.
    let clips = 0;
    for (const r of view.cards) {
      if (!/^motion\//.test(r.anim || "")) continue;
      const f = ownClip(dirOf(""), r.anim);
      if (!f) { r.anim = null; continue; }
      mkdirSync(join(dir, "motion"), { recursive: true });
      writeFileSync(join(dir, r.anim), readFileSync(f));
      clips++;
    }
    if (clips) console.log(`  with ${clips} clips`);
    const states = copyStates(view, dir, hasFfmpeg());
    if (states) console.log(`  with ${states} pictures and clips of picked sites' states`);
    // Daily runs' report pictures, so a pull request can show them on any GitHub app (a private
    // repo's own pictures don't load in every one).
    const reports = join(dirOf(""), "reports");
    let shots = 0;
    if (existsSync(reports)) for (const run of readdirSync(reports)) {
      const from = join(reports, run);
      if (!statSync(from).isDirectory()) continue;
      for (const f of readdirSync(from).filter((x) => /\.jpe?g$/i.test(x))) {
        mkdirSync(join(dir, "reports", run), { recursive: true });
        copyFileSync(join(from, f), join(dir, "reports", run, f));
        shots++;
      }
    }
    if (shots) console.log(`  with ${shots} report pictures`);
    writeFileSync(join(dir, "index.html"), pageOf("static", { whole: true }).replace('<script>window.TASTE_MODE = "static";</script>', '<script>window.TASTE_MODE = "static"; window.TASTE_BAKED = true;</script>'));
    writeFileSync(join(dir, "library.json"), JSON.stringify(view));
    console.log(`wrote the private copy: ${view.cards.length} references at /<TASTE_PATH>/ (the path is not printed).`);
  }
  process.exit(0);
}

// ------------------------------------------------------------------------------------ --file
if (args.includes("--file")) {
  const file = resolve(flag("file") || "taste-library.json");
  const { view, inside } = fileView();
  writeFileSync(file, JSON.stringify(view));
  console.log(`wrote ${file}: ${view.cards.length} references (${inside} pictures inside, the rest load from their pins), ${(statSync(file).size / 1e6).toFixed(1)} MB. Open it in the hosted dashboard.`);
  process.exit(0);
}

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
    // A file from a static page's Export edits is { format: "taste-edits", edits: [...] }.
    docs = Array.isArray(raw) ? raw : raw.edits || raw.docs || raw.documents || raw.items || [];
  }
  const edits = docs.map((d) => d?.data?.edit || d?.edit || d).filter((e) => e && (e.id !== undefined || typeof e.add === "string"));
  // The agent interface's edit: new sites captured and measured, candidates you liked brought in.
  const taste = openTaste(dirOf(""));
  const out = await taste.edit(edits, { log: (x) => console.error(x) });
  const r = { cards: out.edited, adds: edits.filter((e) => typeof e.add === "string"), skipped: out.skipped, warnings: out.warnings };
  const added = { added: out.added || [], failed: out.failed || [] };
  console.log(`applied ${r.cards.length} card edits${r.adds.length ? `, ${added.added.length} of ${r.adds.length} websites added` : ""}${out.brought_in?.length ? `, ${out.brought_in.length} liked candidates brought in` : ""}`);
  for (const f of added.failed) console.log(`  could not add: ${f}`);
  for (const f of out.not_brought_in || []) console.log(`  could not bring in: ${f}`);
  for (const s of r.skipped) console.log(`  skipped: ${s}`);
  for (const w of r.warnings) console.log(`  note: ${w}`);
  console.log(`Next: ${added.added.length ? "tag the new sites by eye (npm run tag-board -- --sheets, and --parts --sheets), " : ""}commit library/; for a Claude page, delete these rows from its store and rebuild it (--build); for the hosted page, make a new file (--file) and open it there.`);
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
  const ff = hasFfmpeg();
  const picDir = join(dirOf(""), "pictures");
  const own = existsSync(picDir) ? readdirSync(picDir) : [];
  const chunks = [{}];
  let size = 0;
  for (const r of view.cards) {
    let path = r.thumb ? join(dir, `${r.id}.jpg`) : own.find((f) => f.replace(/\.\w+$/, "") === r.id) && join(picDir, own.find((f) => f.replace(/\.\w+$/, "") === r.id));
    if (path && !r.thumb) { path = cardPicture(path, r.id, ff); r.q = shapeOfFile(path) || r.q; }
    else if (path && !(r.w && r.h)) r.q = shapeOfFile(path) || r.q;
    if (!path || !existsSync(path)) continue;
    const u = dataUri(path);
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
    if (/^motion\//.test(r.anim)) {
      const f = ownClip(dirOf(""), r.anim);
      if (f) { writeFileSync(join(out, r.anim), readFileSync(f)); gifs.push(r.anim); } else { failed.push(`motion ${r.id}: no ${r.anim}`); r.anim = null; }
      continue;
    }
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
  const stateFiles = [];
  copyStates(view, out, ff);
  for (const r of view.cards) for (const s of r.states || []) stateFiles.push(/\.mp4$/i.test(s.file) ? `motion/${s.file}` : `states/${s.file}`);
  view.thumbs = chunks.length;
  for (const r of view.cards) delete r.big;
  writeFileSync(join(out, "library.json"), JSON.stringify(view));
  // One page, its CSS and JS inline; the platform adds the document around it.
  writeFileSync(join(out, "index.html"), pageOf("cloud"));
  const files = ["library.json", ...chunks.map((_, i) => `thumbs-${i}.json`), ...gifs, ...stateFiles];
  console.log(`built ${out}: ${view.cards.length} references, ${Object.values(Object.assign({}, ...chunks)).length} pictures in ${chunks.length} files, ${gifs.length} moving${failed.length ? `, ${failed.length} pictures failed (${failed.slice(0, 5).join("; ")})` : ""}`);
  console.log(`Publish it as a private Claude page: file_path ${join(out, "index.html")}, files ${JSON.stringify(Object.fromEntries(files.map((f) => [f, join(out, f)])))}, capabilities {"db": {}, "downloads": true}.`);
  process.exit(0);
}

// ------------------------------------------------------------------------------------ serve
const port = Number(flag("port", config.dashboard?.port || 4321));
const send = (res, code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
const sendJson = (res, code, value) => send(res, code, TYPES[".json"], JSON.stringify(value));

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const key = url.searchParams.get("lib") || "";
  try {
    if (url.pathname === "/" || url.pathname === "/index.html") return send(res, 200, TYPES[".html"], shell(readFileSync(join(APP, "index.html"), "utf8")));
    if (url.pathname === "/app.js") return send(res, 200, TYPES[".js"], appScript());
    if (url.pathname === "/app.css") return send(res, 200, TYPES[".css"], readFileSync(join(APP, "app.css")));
    if (url.pathname === "/api/libraries") return sendJson(res, 200, Object.entries(libraries).map(([k, l]) => ({ key: k, name: l.name })));
    if (url.pathname === "/api/library") {
      const dir = dirOf(key);
      // Your own library opens even before it exists (empty until the first save); a listed one must exist.
      if (!dir || (key && !existsSync(dir))) return sendJson(res, 404, { error: `no library ${key}` });
      return sendJson(res, 200, viewOf(loadLibrary(dir), { name: nameOf(key) }));
    }
    if (url.pathname === "/api/edits" && req.method === "POST") {
      const dir = dirOf(key);
      if (!dir) return sendJson(res, 404, { error: `no library ${key}` });
      let body = "";
      for await (const chunk of req) body += chunk;
      const { edits } = JSON.parse(body || "{}");
      // The agent interface's edit: sites added and captured, candidates you liked brought in, measured.
      const taste = openTaste(dir);
      const r = await taste.edit(edits, { log: (x) => console.error(x) });
      const result = { cards: r.edited, skipped: r.skipped, warnings: r.warnings.slice(), added: r.added || [], failed: r.failed || [] };
      for (const f of result.failed) result.warnings.push(`could not add ${f}`);
      for (const f of r.not_brought_in || []) result.warnings.push(`could not bring in ${f}`);
      console.log(`saved ${result.cards.length} cards${result.added.length ? `, added ${result.added.join(", ")}` : ""}${r.brought_in?.length ? `, brought in ${r.brought_in.join(", ")}` : ""}${result.warnings.length ? `; ${result.warnings.join("; ")}` : ""}`);
      return sendJson(res, 200, { result, view: viewOf(taste.library, { name: nameOf(key) }) });
    }
    // A card's own clip, with ranges so the browser can loop and seek it.
    const clip = url.pathname.startsWith("/motion/") && ownClip(dirOf(key) || "", url.pathname.slice(1));
    if (clip) {
      const size = statSync(clip).size;
      const m = String(req.headers.range || "").match(/^bytes=(\d*)-(\d*)$/);
      if (!m) { res.writeHead(200, { "content-type": TYPES[".mp4"], "content-length": size, "accept-ranges": "bytes" }); return res.end(readFileSync(clip)); }
      const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
      const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      res.writeHead(206, { "content-type": TYPES[".mp4"], "content-length": end - start + 1, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes" });
      return res.end(readFileSync(clip).subarray(start, end + 1));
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

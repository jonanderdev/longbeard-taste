// A run's picks as pictures, so the owner judges them at a glance, never from a list of links:
//   an HTML page (pictures inside, each linking to its live site, its states beside it), and
//   Markdown for the pull request (small crops committed beside the library, by address).
// The crops are made with ffmpeg: the top of each page at 640 px wide, the states at 240.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { signalText, stateList } from "./view.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const host = (u) => String(u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function crop(src, dest, width, height) {
  if (existsSync(dest)) return dest;
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-vf", `scale=${width}:-2,crop=${width}:'min(ih,${height})':0:0`, "-q:v", "5", dest]);
  return r.status === 0 && existsSync(dest) ? dest : null;
}
// Three cells a row, for a Markdown table. Pictures in a PR are only ever the library's own crops
// (others' image links are not shown by every GitHub app).
const rows3 = (cells) => { const out = []; for (let i = 0; i < cells.length; i += 3) out.push(`| ${[...cells.slice(i, i + 3), "", ""].slice(0, 3).join(" | ")} |`); return out; };
const uri = (f) => `data:image/jpeg;base64,${readFileSync(f).toString("base64")}`;

// cards: the run's picks (and, optionally, what it sent to To review). dir: where crops go.
export function runReport(lib, { run, picks = [], review = [], dir, url = null, thumbs = {} }) {
  mkdirSync(dir, { recursive: true });
  const pictures = join(lib.dir, "pictures");
  const shots = [];
  for (const c of picks) {
    // The lead picture is the first part the page is good at (its crop), else the page's top.
    const st = c.source?.states || {};
    const parts = stateList(c.source).map((x) => x.k).filter((k) => !["phone", "menu", "entry", "scroll"].includes(k) && /\.jpe?g$/i.test(st[k]));
    const lead = parts[0] && existsSync(join(pictures, st[parts[0]])) ? join(pictures, st[parts[0]]) : join(pictures, `${c.id}.jpg`);
    const s = { c, main: existsSync(lead) ? crop(lead, join(dir, `${c.id}.jpg`), 640, 800) : null, states: [] };
    for (const k of [...parts.slice(1), "phone", "menu"]) {
      const f = st[k] && join(pictures, st[k]);
      const small = f && existsSync(f) && crop(f, join(dir, `${c.id}-${k}.jpg`), 240, 480);
      if (small) s.states.push({ k, f: small });
    }
    shots.push(s);
  }
  const NAMES = new Proxy({ phone: "phone", menu: "menu open" }, { get: (o, k) => o[k] || k });
  // Under each picture in the PR: why it was found, the tags and parts seen by looking.
  const cell = (t) => String(t || "").replace(/\|/g, "/").replace(/\n/g, " ");
  const tagLine = (c) => { const t = c.proposed?.board?.tags || c.proposed?.tags; const all = Array.isArray(t) ? t : Object.entries(t || {}).flatMap(([g, v]) => (v || []).filter((x) => x !== "none").map((x) => `${g}: ${x}`)); return all.length ? `Tags: ${cell(all.join(", "))}` : ""; };
  const partLine = (c) => { const p = c.proposed?.parts; return Array.isArray(p) && p.length ? `Parts: ${cell(p.join(", "))}` : ""; };
  const line = (c) => [c.source?.picked?.from, signalText(c.source?.picked?.signal)].filter(Boolean).join(" · ");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Agent picked ${esc(run.replace(/^daily-/, ""))}</title><style>
:root{--bg:#f3f3f1;--ink:#141414;--muted:#6b6b68;--line:#dcdcd8;--panel:#fff}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#111112;--ink:#ececea;--muted:#9a9a96;--line:#2e2e31;--panel:#1b1b1d}}
:root[data-theme="dark"]{--bg:#111112;--ink:#ececea;--muted:#9a9a96;--line:#2e2e31;--panel:#1b1b1d}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,sans-serif}
main{max-width:1200px;margin:0 auto;padding:24px 16px 64px}h1{font-size:22px;margin:0 0 4px}p.sub{color:var(--muted);margin:0 0 24px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:20px}
.pick{background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden}
.pick a.main img{display:block;width:100%;aspect-ratio:4/5;object-fit:cover;object-position:top}
.row{display:flex;gap:6px;padding:6px 6px 0}.row img{width:72px;height:144px;object-fit:cover;object-position:top;border-radius:4px;border:1px solid var(--line)}
.txt{padding:10px 12px 14px}.txt b{display:block}.txt a{color:inherit}.meta{color:var(--muted);font-size:13px}.why{margin-top:6px}
h2{font-size:16px;margin:40px 0 12px}.rev{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}.rev a{color:inherit;text-decoration:none;font-size:13px}.rev img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px;border:1px solid var(--line)}
</style></head><body><main><h1>Agent picked: ${shots.length}</h1><p class="sub">${esc(run)}. In your library now, under Agent picked: keep or remove each one there.${review.length ? ` ${review.length} more wait in To review.` : ""}</p>
<div class="grid">${shots.map(({ c, main, states }) => `<article class="pick"><a class="main" href="${esc(c.source.site)}" target="_blank" rel="noopener">${main ? `<img src="${uri(main)}" alt="">` : ""}</a>${states.length ? `<div class="row">${states.map((s) => `<img src="${uri(s.f)}" alt="${esc(NAMES[s.k])}" title="${esc(NAMES[s.k])}">`).join("")}</div>` : ""}<div class="txt"><b><a href="${esc(c.source.site)}" target="_blank" rel="noopener">${esc(c.source.picked?.title || host(c.source.site))}</a></b><span class="meta">${esc(host(c.source.site))} · ${esc(line(c))}${c.source.picked?.link ? ` · <a href="${esc(c.source.picked.link)}" target="_blank" rel="noopener">where</a>` : ""}</span>${c.source.picked?.why ? `<div class="why">${esc(c.source.picked.why)}</div>` : ""}</div></article>`).join("")}</div>
${review.length ? `<h2>To review: ${review.length}</h2><div class="rev">${review.map((c) => { const k = c.source?.candidate || {}; return `<a href="${esc(k.site || k.link)}" target="_blank" rel="noopener">${thumbs[c.id] ? `<img src="${uri(thumbs[c.id])}" alt="">` : ""}<div>${esc(k.title || host(k.site || k.link))}</div><div class="meta">${esc(k.from || "")}</div></a>`; }).join("")}</div>` : ""}
</main></body></html>`;
  // Markdown for the pull request: url(file) is where a crop is served once committed.
  const md = url ? [
    `**Agent picked: ${shots.length}**${review.length ? ` · ${review.length} to review` : ""}`,
    "",
    "| | |",
    "|---|---|",
    ...shots.map(({ c, main }) => `| ${main ? `<a href="${c.source.site}"><img src="${url(main)}" width="320"></a>` : ""} | ${[`**[${cell(c.source.picked?.title || host(c.source.site))}](${c.source.site})**`, cell(line(c)), c.source.picked?.why && `*${cell(c.source.picked.why)}*`, tagLine(c), partLine(c)].filter(Boolean).join("<br>")} |`),
    ...(review.length ? ["", `**To review: ${review.length}**`, "", "| | | |", "|---|---|---|", ...rows3(review.map((c) => { const k = c.source?.candidate || {}; const to = k.site || k.link; const text = [`[${cell(k.title || host(to))}](${to})`, cell([k.from, signalText(k.signal)].filter(Boolean).join(" · ")), k.why && `*${cell(k.why)}*`, tagLine(c), k.part && `Part: ${cell(k.part)}`].filter(Boolean).join("<br>"); return thumbs[c.id] ? `<a href="${to}"><img src="${url(thumbs[c.id])}" width="200"></a><br>${text}` : text; }))] : []),
  ].join("\n") : null;
  return { html, markdown: md, picks: shots.length };
}

// To review thumbnails saved beside the crops, so the page carries them (a page can't load other sites' pictures).
export async function saveThumbs(review, dir, { fetchImpl = fetch } = {}) {
  const out = {};
  mkdirSync(dir, { recursive: true });
  for (const c of review) {
    const u = c.source?.candidate?.thumb;
    if (!u) continue;
    const raw = join(dir, `review-${c.id}.src`);
    try {
      const res = await fetchImpl(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; taste-report/0.1)" } });
      if (!res.ok) continue;
      writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
      const small = crop(raw, join(dir, `review-${c.id}.jpg`), 320, 240);
      if (small) out[c.id] = small;
    } catch { /* left out */ } finally { rmSync(raw, { force: true }); }
  }
  return out;
}

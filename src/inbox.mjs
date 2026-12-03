// The To review inbox: candidates an agent found elsewhere (a search, a gallery, a list someone
// sent) wait here beside your library, in the same dashboard, until you like or no them.
//
// A candidate is a card with status "review" and source.candidate = { link, thumb, image?, title?,
// from?, site?, kind?, part?, project?, found }. Nothing is captured yet: the dashboard shows its
// thumbnail. Liking it (status "active") brings it in: its live site captured full page when it
// has one (site), else its picture downloaded (image, else thumb); then it is measured and tagged
// like any card, and it joins the project it was found for. A no is status "removed", and stays:
// the same link is never offered again.
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { derive } from "./cards.mjs";
import { siteKey } from "./sites.mjs";
import { typeOf } from "./images.mjs";
import { today } from "./util.mjs";
import { sizeOf } from "./imagesize.mjs";

const pad = (n) => String(n).padStart(4, "0");
const web = (u) => (siteKey(u) ? String(u).trim() : null);

// Every address a card already stands for, removed cards included, so a no is never offered again.
export function knownLinks(library) {
  const seen = new Map();
  for (const c of library.cards.values()) {
    const s = c.source || {};
    for (const u of [s.site, s.link, s.candidate?.link, s.candidate?.site, ...(s.pins || []).map((p) => p.url)]) {
      const k = u && siteKey(u);
      if (k && !seen.has(k)) seen.set(k, c);
    }
  }
  return seen;
}

// Rows from a candidates file: Long Beard's candidates.tsv (title, thumbnail, link, source, meta,
// and an optional sixth column: the live site to capture on a like), or a JSON list of objects.
export function candidatesOf(text) {
  const t = String(text || "").trim();
  if (t.startsWith("[") || t.startsWith("{")) {
    const raw = JSON.parse(t);
    return (Array.isArray(raw) ? raw : raw.candidates || []).map((r) => ({ ...r, thumb: r.thumb || r.thumbnail }));
  }
  return t.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#")).map((l) => {
    const [title, thumb, link, from, meta, site] = l.split("\t").map((x) => (x || "").trim());
    return { title, thumb, link, from, meta, site };
  }).filter((r) => !/^title$/i.test(r.title) || r.link);
}

export function addCandidates(library, rows, { project = null, now = new Date() } = {}) {
  const out = { added: [], known: [], failed: [] };
  const known = knownLinks(library);
  const state = library.state || (library.state = {});
  for (const r of rows || []) {
    const link = web(r.link) || web(r.site);
    if (!link) { out.failed.push(`${r.link || r.title || "a row"}: no web address`); continue; }
    if (!web(r.thumb) && !web(r.image) && !web(r.site)) { out.failed.push(`${link}: no thumbnail, picture or site to show`); continue; }
    const k = siteKey(link);
    if (known.has(k)) { out.known.push(`${link}: already card ${known.get(k).id}${known.get(k).status === "removed" ? " (you said no)" : ""}`); continue; }
    const next = Math.max(state.next || 1, ...[...library.cards.keys()].map((x) => parseInt(x, 10) + 1).filter(Number.isFinite));
    const id = pad(next);
    state.next = next + 1;
    const candidate = Object.fromEntries(Object.entries({
      link, thumb: web(r.thumb), image: web(r.image), title: r.title || null, from: r.from || r.source || null,
      site: web(r.site), kind: r.kind || null, part: r.part || null, why: r.why || null, project: r.project || project || null, found: today(now),
    }).filter(([, v]) => v));
    const card = derive({ id, status: "review", mine: null, source: { candidate }, dates: { added: today(now) } });
    library.cards.set(id, card);
    known.set(k, card);
    out.added.push(id);
  }
  return out;
}

// A remote picture's shape (height over width, four places) from its first bytes, or null: a
// ranged request, read no further than the header needs, so a find's place holds before it loads.
export async function shapeOfUrl(url, { fetchImpl = fetch, bytes = 96 * 1024 } = {}) {
  try {
    const res = await fetchImpl(url, { headers: { range: `bytes=0-${bytes - 1}` }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const parts = [];
    let n = 0;
    if (res.body?.getReader) {
      const reader = res.body.getReader();
      while (n < bytes) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(Buffer.from(value));
        n += value.length;
        const s = sizeOf(Buffer.concat(parts));
        if (s) { reader.cancel().catch(() => {}); return qOf(s); }
      }
      reader.cancel().catch(() => {});
    } else parts.push(Buffer.from(await res.arrayBuffer()));
    return qOf(sizeOf(Buffer.concat(parts)));
  } catch { return null; }
}
const qOf = (s) => (s && s.w && s.h ? Math.round((s.h / s.w) * 1e4) / 1e4 : null);

// Finds still showing the thumbnail they were found with (waiting in To review, or liked but not
// brought in yet) whose shape is not known (or only these ids): each measured from the address it
// shows, its shape kept as candidate.q. Run when finds come in, and once over older ones.
export async function measureFinds(library, ids = null, { fetchImpl = fetch } = {}) {
  const out = { measured: [], failed: [] };
  const todo = (ids ? ids.map((id) => library.cards.get(String(id))) : [...library.cards.values()])
    .filter((c) => c && c.status !== "removed" && c.source?.candidate && !c.source.candidate.in && !c.source.candidate.q && (c.source.candidate.thumb || c.source.candidate.image));
  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(todo.slice(i, i + 8).map(async (c) => {
      const cand = c.source.candidate;
      const q = await shapeOfUrl(cand.thumb || cand.image, { fetchImpl });
      if (q) { cand.q = q; out.measured.push(c.id); } else out.failed.push(c.id);
    }));
  }
  return out;
}

// After edits: each candidate you liked (now active, never brought in) gets its picture, so it can be
// measured and tagged. capture(url, file) and fetchImpl are injectable for the tests.
export async function bringIn(library, ids, { capture, fetchImpl = fetch, now = new Date(), log = () => {} } = {}) {
  const out = { brought: [], failed: [] };
  const pictures = join(library.dir, "pictures");
  for (const id of ids || []) {
    const c = library.cards.get(String(id));
    const cand = c?.source?.candidate;
    if (!c || c.status !== "active" || !cand || cand.in) continue;
    mkdirSync(pictures, { recursive: true });
    let err = null;
    if (cand.site && capture) {
      const file = join(pictures, `${c.id}.jpg`);
      log(`capturing ${cand.site} as ${c.id}`);
      err = await capture(cand.site, file);
      if (!err && existsSync(file) && statSync(file).size) {
        c.source.site = cand.site;
        c.source.captured = today(now);
      } else err ||= "no picture";
    } else {
      try {
        const res = await fetchImpl(cand.image || cand.thumb);
        if (!res.ok) throw new Error(`${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        const t = typeOf(buf);
        if (!t) throw new Error("not an image");
        writeFileSync(join(pictures, `${c.id}${t[0]}`), buf);
        c.source.link = cand.link;
      } catch (e) {
        err = e.message;
      }
    }
    if (err) { out.failed.push(`${c.id} ${cand.link}: ${err}`); continue; }
    cand.in = today(now);
    if (cand.project) {
      c.mine = c.mine || { why: "", tags: [], categories: [], star: false, meta: "" };
      c.mine.projects = [...new Set([...(c.mine.projects || []), cand.project])];
    }
    derive(c);
    out.brought.push(c.id);
  }
  return out;
}

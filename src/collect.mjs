// The daily collection: new work from the feeds and lists that allow it, as candidates an agent
// then looks at. Nothing here judges how good a site is: it reads what each source publishes
// (its feed, its sitemap, the item's own page, a public social feed), keeps what is new, and
// records the signal the source gives (an award, a jury score, likes). The agent decides.
//
//   collect(sources, { follow, known, seen, since, fetchImpl }) → { candidates, report }
//
// A source is { name, type: "rss" | "sitemap", url, match?, page?, site?, signal, min?, limit? }:
//   page    open each item's page (its og: tags, its live link, a jury score)
//   site    where the live site is: "description" (a link in the feed item), "page" (the first
//           outside link on the item's page), "image" (the domain in the picture's file name), or
//           absent (the agent finds it)
//   since   days back for this source, when its feed dates are not the award's (the run's since otherwise)
//   signal  "award" (every item won something), "score" (a jury score on the page, kept at or above
//           min), "editor" (picked by an editor, no public vote)
// follow is the owner's own list: { bluesky: [handles], feeds: [rss or sitemap urls of studios] }.
// Never a listing page, never around a bot check: a source that answers with one is reported and
// skipped for the day.
import { siteKey } from "./sites.mjs";

const UA = "Mozilla/5.0 (compatible; taste-collect/0.1; a personal reference library)";
const DAY = 24 * 60 * 60 * 1000;

const decode = (s) => String(s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i")); return m ? decode(m[1]).trim() : ""; };
const text = (html) => decode(String(html || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

// An RSS or Atom feed's items: { title, link, date, html, image, categories }.
export function feedItems(xml) {
  const blocks = [...String(xml).matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
  return blocks.map((b) => {
    const html = tag(b, "content:encoded") || tag(b, "description") || tag(b, "content") || tag(b, "summary");
    const atomLink = b.match(/<link[^>]*href="([^"]+)"/i)?.[1];
    const date = tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date");
    const image = b.match(/<(?:media:content|media:thumbnail|enclosure)[^>]*url="([^"]+)"/i)?.[1] || html.match(/<img[^>]+src=['"]([^'"]+)['"]/i)?.[1] || null;
    const categories = [...b.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map((m) => decode(m[1]).trim());
    return { title: text(tag(b, "title")), link: tag(b, "link") || atomLink || "", date: date ? new Date(date).toISOString().slice(0, 10) : null, html, image, categories };
  });
}

// A sitemap's pages, newest first: { link, date }. match keeps only paths that contain it.
export function sitemapItems(xml, { match = null } = {}) {
  return [...String(xml).matchAll(/<url>([\s\S]*?)<\/url>/gi)]
    .map((m) => ({ link: tag(m[1], "loc"), date: tag(m[1], "lastmod").slice(0, 10) || null }))
    .filter((r) => r.link && (!match || r.link.includes(match)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

// A gallery's listing page with no feed or sitemap: its links that hold match, in page order
// (newest first on the galleries that list this way), each once. No dates: what was seen before is
// left out by the screened list.
export function linkItems(html, { match, base }) {
  const out = new Map();
  for (const m of String(html).matchAll(/<a\s[^>]*href=["']([^"'#]+)["']/gi)) {
    let u;
    try { u = new URL(decode(m[1]), base); } catch { continue; }
    if (u.origin !== new URL(base).origin || !u.pathname.includes(match) || u.pathname.replace(/\/$/, "").endsWith(match.replace(/\/$/, ""))) continue;
    u.search = ""; u.hash = "";
    if (!out.has(u.href)) out.set(u.href, { link: u.href, date: null });
  }
  return [...out.values()];
}

// A page's og: and twitter: tags, and its published date when it gives one.
export function metaOf(html) {
  const out = {};
  for (const m of String(html).matchAll(/<meta\s+[^>]*>/gi)) {
    const k = m[0].match(/(?:property|name)=["']([^"']+)["']/i)?.[1];
    const v = m[0].match(/content=["']([^"']*)["']/i)?.[1];
    if (k && v !== undefined && !(k in out)) out[k] = decode(v);
  }
  const date = String(html).match(/"datePublished"\s*:\s*"([^"]+)"|dateTime=["'](\d{4}-\d\d-\d\d[^"']*)["']/i);
  return { title: out["og:title"] || out["twitter:title"] || "", image: out["og:image"] || out["twitter:image"] || null, description: out["og:description"] || "", date: date ? (date[1] || date[2]).slice(0, 10) : null };
}

// Hosts that are never the site itself: socials, shares, CDNs, font shops, comment widgets.
const NOT_A_SITE = /(^|\.)(x\.com|twitter\.com|facebook\.com|instagram\.com|linkedin\.com|pinterest\.[a-z.]+|youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|threads\.net|bsky\.app|dribbble\.com|behance\.net|github\.com|medium\.com|disqus\.com|google\.[a-z.]+|gstatic\.com|googleapis\.com|cloudflare\.com|cdn\.[\w.-]+|fonts\.[\w.-]+|apple\.com|t\.co|linktr\.ee|addtoany\.com|wa\.me|mailto)$/i;

// The first outside link in some HTML: the live site an item points to.
export function liveLink(html, { not = [] } = {}) {
  for (const m of String(html).matchAll(/<a\s[^>]*href=["'](https?:\/\/[^"'#]+)["']/gi)) {
    let u;
    try { u = new URL(decode(m[1])); } catch { continue; }
    const host = u.hostname.replace(/^www\./, "");
    if (NOT_A_SITE.test(host) || not.some((h) => host === h || host.endsWith(`.${h}`))) continue;
    u.search = [...u.searchParams.keys()].some((k) => /^(utm_|ref$|via$)/.test(k)) ? "" : u.search;
    return u.toString();
  }
  return null;
}

// The domain a gallery wrote into a picture's file name: …/uploads/2026/10/name.com_-1440x800.jpg.
export function siteFromImage(url) {
  const f = String(url || "").split("/").pop() || "";
  const m = f.match(/^((?:[a-z0-9-]+\.)+[a-z]{2,})_?(?:-\d+x\d+)?\.\w+$/i);
  return m ? `https://${m[1].toLowerCase()}/` : null;
}

// A jury score on an item's page: "Design 7.6 … Score 7.6" read as { design, score }.
export function scoreOf(html) {
  const t = text(html);
  const n = (label) => { const m = t.match(new RegExp(`\\b${label}\\s+(\\d{1,2}(?:\\.\\d{1,2})?)\\b`, "i")); return m ? Number(m[1]) : null; };
  const score = n("Score") ?? n("Overall");
  return score === null ? null : { score, design: n("Design") };
}

const fresh = (date, since, now) => !date || now - new Date(date).getTime() <= since * DAY;
const blocked = (body) => /One moment, please|Just a moment\.\.\.|cf-challenge|Attention Required|verify you are human|captcha/i.test(String(body).slice(0, 4000));

async function get(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { "user-agent": UA, accept: "*/*" }, redirect: "follow" });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (blocked(body)) throw new Error("answered with a bot check (skipped, never worked around)");
  return body;
}

// One gallery source → candidate rows.
async function fromSource(src, { since, now, fetchImpl, seen, log }) {
  const raw = await get(src.url, fetchImpl);
  let items = src.type === "sitemap" ? sitemapItems(raw, { match: src.match }) : src.type === "links" ? linkItems(raw, { match: src.match, base: src.url }) : feedItems(raw);
  items = items.filter((it) => fresh(it.date, src.since || since, now) && !seen(it.link)).slice(0, src.limit || 40);
  const host = new URL(src.url).hostname.replace(/^www\./, "").replace(/^feeds\./, "");
  const rows = [];
  for (const it of items) {
    const row = { link: it.link, title: it.title || null, thumb: it.image || null, from: src.name, date: it.date, signal: { type: src.signal }, ...(src.part ? { part: src.part } : {}) };
    if (src.site === "description") row.site = liveLink(it.html, { not: [host] });
    if (src.site === "image") row.site = siteFromImage(it.image);
    if (src.page || src.site === "page" || src.signal === "score" || !row.thumb) {
      try {
        const html = await get(it.link, fetchImpl);
        const m = metaOf(html);
        row.title ||= m.title.replace(/\s+[—–|-]\s+[^—–|-]+$/, "") || null;
        row.thumb ||= m.image;
        row.date ||= m.date;
        if (m.description) row.about = m.description.slice(0, 240);
        if (src.site === "page") row.site = liveLink(html, { not: [new URL(it.link).hostname.replace(/^www\./, ""), host, ...(src.not || [])] });
        if (src.signal === "score") row.signal = { type: "score", ...(scoreOf(html) || {}) };
        if (src.pace) await new Promise((r) => setTimeout(r, src.pace));
      } catch (e) {
        log(`${src.name}: ${it.link}: ${e.message}`);
        continue;
      }
    }
    if (src.signal === "score") {
      const s = row.signal;
      if (s.score == null) continue;
      s.top = s.score >= (src.min?.score ?? 0) && (s.design == null || s.design >= (src.min?.design ?? 0));
    }
    row.title ||= decodeURIComponent(new URL(it.link).pathname.split("/").filter(Boolean).pop() || "").replace(/[-_]+/g, " ") || null;
    if (!row.site) delete row.site;
    rows.push(row);
  }
  return rows;
}

// A Bluesky account's recent posts that link a website (a link card), with their likes.
export function blueskyRows(feed, { handle, since, now, minLikes = 50 }) {
  const out = [];
  for (const { post, reason } of feed?.feed || []) {
    if (reason) continue; // a repost: the original author's post is found through them only if followed
    const ext = post?.embed?.external || post?.embed?.media?.external;
    const date = (post?.record?.createdAt || post?.indexedAt || "").slice(0, 10);
    if (!ext?.uri || !fresh(date, since, now)) continue;
    let host;
    try { host = new URL(ext.uri).hostname.replace(/^www\./, ""); } catch { continue; }
    if (NOT_A_SITE.test(host)) continue;
    const likes = post.likeCount || 0;
    const id = post.uri.split("/").pop();
    out.push({ link: `https://bsky.app/profile/${post.author?.handle || handle}/post/${id}`, site: ext.uri, title: ext.title || null, thumb: ext.thumb || null, from: "Bluesky", by: post.author?.handle || handle, date, signal: { type: "likes", likes, reposts: post.repostCount || 0, top: likes >= minLikes } });
  }
  return out;
}

async function fromBluesky(handle, { since, now, fetchImpl, minLikes }) {
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(handle)}&limit=50&filter=posts_no_replies`;
  return blueskyRows(JSON.parse(await get(url, fetchImpl)), { handle, since, now, minLikes });
}

// A studio's own feed or sitemap: its new pages are its new work (the agent checks each is a site).
async function fromStudio(url, { since, now, fetchImpl, seen }) {
  const raw = await get(url, fetchImpl);
  const items = /<urlset/i.test(raw) ? sitemapItems(raw) : feedItems(raw);
  const host = new URL(url).hostname.replace(/^www\./, "");
  return items.filter((it) => it.date && fresh(it.date, since, now) && !seen(it.link)).slice(0, 10)
    .map((it) => ({ link: it.link, site: (it.html && liveLink(it.html, { not: [host] })) || it.link, title: it.title || null, thumb: it.image || null, from: host, date: it.date, signal: { type: "studio" } }));
}

// Everything new since the last runs, deduplicated by live site, against the library (known) and
// what earlier runs already screened (seen). A site two sources feature is marked: the agent weighs it.
export async function collect(sources, { follow = {}, known = new Map(), seen = {}, since = 3, now = Date.now(), fetchImpl = fetch, minLikes = 50, log = () => {} } = {}) {
  const report = {};
  const wasSeen = (link) => { const k = siteKey(link); return !!k && (k in seen || known.has(k)); };
  const all = [];
  const run = async (name, f) => {
    try { const rows = await f(); report[name] = { found: rows.length }; all.push(...rows); }
    catch (e) { report[name] = { error: e.message }; log(`${name}: ${e.message}`); }
  };
  for (const src of sources) await run(src.name, () => fromSource(src, { since, now, fetchImpl, seen: wasSeen, log }));
  for (const h of follow.bluesky || []) await run(`Bluesky @${h}`, () => fromBluesky(h, { since, now, fetchImpl, minLikes }));
  for (const u of follow.feeds || []) await run(u, () => fromStudio(u, { since, now, fetchImpl, seen: wasSeen }));
  // One row per live site (or per item when the site is not known yet); the strongest signal leads.
  const bySite = new Map();
  for (const r of all) {
    const k = (r.site && siteKey(r.site)) || siteKey(r.link);
    if (!k || (r.site && known.has(siteKey(r.site))) || known.has(siteKey(r.link))) continue;
    const prev = bySite.get(k);
    if (!prev) { bySite.set(k, { ...r, also: [] }); continue; }
    prev.also.push(r.from);
    if (r.signal?.top || ["award", "score"].includes(r.signal?.type)) Object.assign(prev, { ...r, also: [...prev.also.filter((f) => f !== r.from), prev.from] });
  }
  const candidates = [...bySite.values()].map((r) => ({ ...r, ...(r.also.length ? {} : { also: undefined }), strong: strongOf(r) })).map((r) => JSON.parse(JSON.stringify(r)));
  return { candidates, report };
}

// A public signal that an audience or a jury rated it: an award, a top score, many likes, or two
// sources featuring the same site. Only a strong candidate may go straight into the library.
export const strongOf = (r) => r.signal?.type === "award" || !!r.signal?.top || (r.also?.length || 0) > 0;

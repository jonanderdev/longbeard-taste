// Live websites: a card made from a real address. Long Beard's capture.mjs takes a full-page
// picture of the site, kept in the library's pictures/ as <id>.jpg; the card keeps the address
// (source.site) and opens it from the dashboard. The card is yours from the start (you added it),
// so it is active, not waiting in New; tags and parts come by eye like any other card.
import { existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { derive } from "./cards.mjs";
import { locate, run } from "./longbeard.mjs";
import { today } from "./util.mjs";

const pad = (n) => String(n).padStart(4, "0");

// The same site written two ways is one site: no scheme case, no trailing slash, no #hash.
export function siteKey(url) {
  try {
    const u = new URL(String(url).trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    u.hash = "";
    return `${u.host.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`;
  } catch {
    return null;
  }
}

export function siteCard(library, { url, why = "" }, { now = new Date() } = {}) {
  const date = today(now);
  const state = library.state || (library.state = {});
  const next = Math.max(state.next || 1, ...[...library.cards.keys()].map((k) => parseInt(k, 10) + 1).filter(Number.isFinite));
  const id = pad(next);
  state.next = next + 1;
  const card = { id, status: "active", mine: { why: why.trim(), tags: [], categories: [], star: false, meta: "" }, source: { site: url, captured: date }, dates: { added: date } };
  library.cards.set(id, derive(card));
  return card;
}

// Long Beard's capture.mjs, full page: (url, file) → null, or why it failed.
export function captureWithLongBeard() {
  let lb = null;
  return (url, file) => {
    lb ||= locate();
    if (!lb.dir) return lb.why;
    const r = run(lb, "capture", [url, "--out", file], { timeout: 3 * 60 * 1000 });
    return r.status === 0 && existsSync(file) ? null : (r.stderr || r.stdout || `exit ${r.status}`).trim().split("\n").slice(-2).join(" ");
  };
}

// Adds each address that is on no card yet. capture is injectable for the tests.
export async function addSites(library, adds, { now = new Date(), capture = null, log = () => {} } = {}) {
  const out = { added: [], failed: [], known: [] };
  if (!adds?.length) return out;
  const byKey = new Map([...library.cards.values()].filter((c) => c.source?.site).map((c) => [siteKey(c.source.site), c]));
  const shoot = capture || captureWithLongBeard();
  for (const a of adds) {
    const key = siteKey(a.url);
    if (!key) { out.failed.push(`${a.url}: not a web address`); continue; }
    if (byKey.has(key)) { out.known.push(`${a.url}: already card ${byKey.get(key).id}`); continue; }
    const pictures = join(library.dir, "pictures");
    mkdirSync(pictures, { recursive: true });
    const card = siteCard(library, a, { now });
    const file = join(pictures, `${card.id}.jpg`);
    log(`capturing ${a.url} as ${card.id}`);
    const err = await shoot(a.url, file);
    if (err || !existsSync(file) || !statSync(file).size) {
      // No picture, no card: the number is not reused, the address can be tried again.
      library.cards.delete(card.id);
      out.failed.push(`${a.url}: ${err || "no picture"}`);
      continue;
    }
    byKey.set(key, card);
    out.added.push(card.id);
  }
  return out;
}

// A pasted or saved list: one address per line, a why after a tab (or after " - "), # for comments.
export function listOf(text) {
  const out = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const m = t.match(/^(\S+)(?:\t+|\s+[-–—]\s+)(.*)$/);
    out.push({ url: m ? m[1] : t.split(/\s+/)[0], why: m ? m[2].trim() : "" });
  }
  return out;
}

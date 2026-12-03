// Agent picked: a live site an agent found, looked at, and put straight into the library, marked
// so the owner sees it as the agent's pick, not theirs. The owner said yes to this on 2026-12-02
// for finds with a public signal (an award, a jury score, likes) that fit their taste. Everything
// else an agent finds still waits in To review.
//
// A pick is an active card with source.site (captured full page, like any added site) and
// source.picked = { from, link, signal, why, run, date }. It has no mine: its why, tags and parts
// are proposals until the owner keeps it (mine is then theirs) or removes it (status "removed",
// kept, never offered again). Its other states, only those worth keeping, sit beside it:
// source.states = { phone?, menu?, entry?, scroll? }, file names in pictures/ and motion/.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { derive } from "./cards.mjs";
import { knownLinks } from "./inbox.mjs";
import { siteKey } from "./sites.mjs";
import { locate, run } from "./scripts.mjs";
import { cacheAt, today } from "./util.mjs";

const pad = (n) => String(n).padStart(4, "0");

// Menu buttons, tried in turn on a phone-width screen until one is there to press.
export const MENU_BUTTONS = [
  'button[aria-label*="menu" i]',
  '[aria-controls*="menu" i], [aria-controls*="nav" i]',
  'button[class*="burger" i], [class*="hamburger" i], button[class*="menu" i], [class*="menu-toggle" i], [class*="nav-toggle" i]',
  "header button",
];

// Taste's capture script for each state: (url, file, how) → null, or why it failed.
//   how: { width? , click?, frames?, every?, scroll? }
export function captureStates() {
  let lb = null;
  return (url, file, how = {}) => {
    lb ||= locate();
    if (!lb.dir) return lb.why;
    const args = [url, "--out", file];
    if (how.width) args.push("--width", String(how.width));
    if (how.click) args.push("--click", how.click);
    if (how.frames) args.push("--frames", String(how.frames), "--every", String(how.every || 400), ...(how.scroll ? ["--scroll"] : []));
    const r = run(lb, "capture", args, { timeout: 3 * 60 * 1000 });
    return r.status === 0 && existsSync(file) ? null : (r.stderr || r.stdout || `exit ${r.status}`).trim().split("\n").slice(-1).join(" ");
  };
}

// Two screenshots of the same screen: the same bytes, or JPEG sizes within half a percent.
export function sameScreen(a, b) {
  if (!a || !b || !existsSync(a) || !existsSync(b)) return true;
  const x = readFileSync(a), y = readFileSync(b);
  return x.equals(y) || Math.abs(x.length - y.length) / Math.max(x.length, y.length) < 0.005;
}

// An entry animation, from frames taken as the page arrives: the frames up to its last change
// (and a beat after), or null when the screen barely moves, so a still page keeps no clip.
export function entryFrames(dir) {
  const frames = existsSync(dir) ? readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)).sort().map((f) => join(dir, f)) : [];
  const changes = frames.map((f, i) => i > 0 && !sameScreen(frames[i - 1], f)).reduce((a, c, i) => (c ? [...a, i] : a), []);
  if (changes.length < 3) return null;
  return frames.slice(0, Math.min(frames.length, changes.at(-1) + 4));
}

// Frames → a small looping MP4 (ffmpeg), the way the library keeps its clips. fps is how fast
// they were taken, so the clip plays at the speed the page moved.
export function framesToClip(dir, file, { fps = 4 } = {}) {
  const frames = existsSync(dir) ? readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)).sort() : [];
  if (frames.length < 2) return "no frames";
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-pattern_type", "glob", "-i", join(dir, "*.jpg"), "-movflags", "faststart", "-pix_fmt", "yuv420p", "-vf", "scale='min(1280,iw)':-2", "-c:v", "libx264", "-crf", "28", "-an", file]);
  if (r.error || r.status !== 0) return `ffmpeg: ${String(r.stderr || r.error?.message || "").trim().split("\n").pop()}`;
  return null;
}

// Rows: [{ site, link?, from, signal?, why?, title?, menu? (a CSS selector seen when looking),
// states? (the ones worth keeping: phone, menu, entry, scroll; none when left out) }]. shoot(url, file, how) is injectable for the tests.
export async function pickSites(library, rows, { run: runName = null, shoot = null, clip = framesToClip, now = new Date(), log = () => {} } = {}) {
  const out = { picked: [], known: [], failed: [], states: {} };
  const known = knownLinks(library);
  const state = library.state || (library.state = {});
  const pictures = join(library.dir, "pictures");
  const motion = join(library.dir, "motion");
  const capture = shoot || captureStates();
  for (const r of rows || []) {
    const key = siteKey(r.site);
    if (!key) { out.failed.push(`${r.site || r.link || "a row"}: no live site`); continue; }
    const seen = known.get(key) || (r.link && known.get(siteKey(r.link)));
    if (seen) { out.known.push(`${r.site}: already card ${seen.id}${seen.status === "removed" ? " (removed)" : ""}`); continue; }
    mkdirSync(pictures, { recursive: true });
    const next = Math.max(state.next || 1, ...[...library.cards.keys()].map((x) => parseInt(x, 10) + 1).filter(Number.isFinite));
    const id = pad(next);
    const file = join(pictures, `${id}.jpg`);
    log(`capturing ${r.site} as ${id}`);
    const err = await capture(r.site, file, {});
    if (err || !existsSync(file) || !statSync(file).size) { out.failed.push(`${r.site}: ${err || "no picture"}`); continue; }
    state.next = next + 1;
    const date = today(now);
    const picked = Object.fromEntries(Object.entries({ from: r.from || null, link: r.link && r.link !== r.site ? r.link : null, signal: r.signal || null, why: r.why || null, title: r.title || null, run: runName || null, date }).filter(([, v]) => v));
    const card = { id, status: "active", mine: null, source: { site: r.site, captured: date, picked }, dates: { added: date } };
    library.cards.set(id, derive(card));
    known.set(key, card);
    out.picked.push(id);
    // Only the states worth keeping, chosen by looking (the owner, 2026-12-03): a distinctive menu,
    // motion on entry or on scroll, the page on a phone when it changes there. None by default:
    // the full page and the part crops carry most picks.
    const want = new Set(Array.isArray(r.states) ? r.states : []);
    const states = {};
    if (want.has("phone")) {
      const phone = join(pictures, `${id}-phone.jpg`);
      if (!(await capture(r.site, phone, { width: 390 }))) states.phone = `${id}-phone.jpg`;
      rmSync(join(pictures, `${id}-phone-full.jpg`), { force: true });
    }
    // Two frames, before and after the press: a press that changes nothing on screen (a gate, a
    // cookie button, the wrong button) is not a menu, and the next button is tried.
    if (want.has("menu")) {
      const menu = join(pictures, `${id}-menu.jpg`);
      for (const sel of r.menu ? [r.menu] : MENU_BUTTONS) {
        const two = cacheAt("picks", `${id}-menu`);
        rmSync(two, { recursive: true, force: true });
        const err = await capture(r.site, two, { width: 390, click: sel, frames: 2, every: 1500 });
        const [before, after] = existsSync(two) ? readdirSync(two).filter((f) => /\.jpe?g$/i.test(f)).sort().map((f) => join(two, f)) : [];
        const changed = !err && after && !sameScreen(before, after);
        if (changed) copyFileSync(after, menu);
        rmSync(two, { recursive: true, force: true });
        if (changed) { states.menu = `${id}-menu.jpg`; break; }
      }
    }
    // Motion: the page arriving (entry) or a scroll through it, each a short clip. An entry is
    // taken 10 frames a second for 5 s, and kept only when the page really moves, cut where it stops.
    for (const k of ["entry", "scroll"].filter((x) => want.has(x))) {
      const frames = cacheAt("picks", `${id}-${k}`);
      rmSync(frames, { recursive: true, force: true });
      const how = k === "scroll" ? { frames: 12, every: 400, scroll: true } : { frames: 50, every: 100 };
      if (!(await capture(r.site, frames, how))) {
        if (k === "entry") {
          const keep = entryFrames(frames);
          if (!keep) { log(`${id}: no entry animation`); rmSync(frames, { recursive: true, force: true }); continue; }
          for (const f of readdirSync(frames).map((f) => join(frames, f))) if (!keep.includes(f)) rmSync(f, { force: true });
        }
        mkdirSync(motion, { recursive: true });
        const e = clip(frames, join(motion, `${id}-${k}.mp4`), { fps: k === "entry" ? 10 : 4 });
        if (!e) states[k] = `${id}-${k}.mp4`;
        else log(`${id}: no ${k} clip: ${e}`);
      }
      rmSync(frames, { recursive: true, force: true });
    }
    if (Object.keys(states).length) card.source.states = states;
    out.states[id] = Object.keys(states);
  }
  return out;
}

// Picks the owner has not looked at yet: no mine, not removed.
export const isPick = (c) => !!c.source?.picked && !c.mine && c.status === "active";

// The parts a page is good at, cut from its full-page picture so a card leads with them, not the
// whole scroll: rows [{ part, top, bottom }], top and bottom in percent of the page's height (the
// slices `look` gives carry their top). Each crop is pictures/<id>-<part>.jpg, kept in
// source.states under the part's name, its top in source.crop_tops (saved keys are sorted, so
// stateList in view.mjs gives the order: parts top to bottom, then phone, menu and scroll). A part named
// again replaces its crop. Its parts join the proposed parts, unless the owner set the card's parts.
//
// A row with `at` (seconds) is cut from that moment of the card's clip instead (a GIF pin's menu
// opening halfway, say): clip is its file, as look leaves it; top and bottom default to the whole frame.
export function cropParts(library, id, rows, { parts: known = {}, cut = cutPicture, clip = null } = {}) {
  const c = library.cards.get(String(id));
  if (!c) return { problems: [`${id}: no such card`] };
  const page = join(library.dir, "pictures", `${c.id}.jpg`);
  const moments = (rows || []).some((r) => r?.at != null);
  if (moments && !clip) return { problems: [`${c.id}: no clip to cut a moment from (look at the card first)`] };
  if (!moments && !existsSync(page)) return { problems: [`${c.id}: no full-page picture`] };
  const problems = [], done = [];
  mkdirSync(join(library.dir, "pictures"), { recursive: true });
  const states = { ...(c.source?.states || {}) };
  const tops = { ...(c.source?.crop_tops || {}) };
  for (const r of rows || []) {
    const at = r?.at == null ? null : Number(r.at);
    const part = String(r?.part || "").trim().toLowerCase(), top = Number(r?.top ?? (at != null ? 0 : NaN)), bottom = Number(r?.bottom ?? (at != null ? 100 : NaN));
    if (at != null && !(at >= 0)) { problems.push(`${c.id} ${part}: at is seconds into the clip`); continue; }
    if (!(part in known) || part === "mobile") { problems.push(`${c.id}: ${part || "(no part)"}: not a part of a page`); continue; }
    if (!(top >= 0 && bottom <= 100 && bottom - top >= 1)) { problems.push(`${c.id} ${part}: top and bottom in percent, 0 to 100, top above bottom`); continue; }
    const file = `${c.id}-${part}.jpg`;
    const err = cut(at != null ? clip : page, join(library.dir, "pictures", file), top, bottom, at);
    if (err) { problems.push(`${c.id} ${part}: ${err}`); continue; }
    states[part] = file; tops[part] = top; done.push(part);
  }
  if (!done.length) return { problems, cropped: [] };
  const order = [...new Set([...Object.keys(tops).filter((k) => states[k]).sort((a, b) => tops[a] - tops[b]), ...["phone", "menu", "scroll"].filter((k) => states[k])])];
  c.source = { ...c.source, states: Object.fromEntries(order.map((k) => [k, states[k]])), crop_tops: Object.fromEntries(order.filter((k) => k in tops).map((k) => [k, tops[k]])) };
  if (!c.mine?.parts) {
    const p = { ...(c.proposed || {}) };
    p.parts = [...new Set([...(p.parts || []), ...done])];
    p.parts_by ||= "look";
    c.proposed = p;
  }
  library.cards.set(c.id, derive(c));
  return { problems, cropped: done };
}

// One band of a tall picture, full width (at most 1440 px), as a JPEG; with at, of the clip's frame
// at that second. → null, or why it failed.
export function cutPicture(src, dest, top, bottom, at = null) {
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, ...(at != null ? ["-ss", String(at)] : []), "-frames:v", "1", "-vf", `scale='min(1440,iw)':-2,crop=iw:trunc(ih*${(bottom - top) / 100}/2)*2:0:trunc(ih*${top / 100})`, "-q:v", "3", dest]);
  if (r.error || r.status !== 0 || !existsSync(dest)) return `ffmpeg: ${String(r.stderr || r.error?.message || "").trim().split("\n").pop() || "no picture"}`;
  return null;
}

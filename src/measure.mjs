// Measuring: Long Beard's measure.mjs --profiles over the cards' cached pictures, a batch at
// a time, so a run cut short keeps what it measured. Each card's profile is its entry in that
// profiles.json as measure.mjs wrote it: { shot, link, image: { traits, figure, common, loud,
// frame? }, page }. Long Beard reads a card's profile as one of its own.
import { mkdirSync, rmSync, symlinkSync, copyFileSync, existsSync, writeFileSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { at, readJson, today, cacheAt } from "./util.mjs";
import { run } from "./scripts.mjs";
import { imageInfo } from "./images.mjs";

export const needsMeasure = (c) => {
  if (c.status === "removed" || c.status === "review") return false;
  const info = imageInfo(c);
  // A live site is also read as a page (fonts, type, motion), once: a card measured before that was added is read again.
  return !c.profile || c.measured_from?.from !== info.from || c.measured_from?.ref !== info.ref || (!!c.source?.site && !c.measured_from?.page);
};

export function measureCards(cards, lb, { batch = 40, now = new Date(), log = () => {}, shouldStop = () => false } = {}) {
  const todo = [];
  const missing = [];
  for (const c of cards) {
    if (!needsMeasure(c)) continue;
    const info = imageInfo(c);
    if (info.path) todo.push([c, info]);
    else missing.push(c.id);
  }
  const failed = [];
  let measured = 0;
  const work = cacheAt("measure");
  for (let i = 0; i < todo.length; i += batch) {
    if (shouldStop()) break;
    const slice = todo.slice(i, i + batch);
    rmSync(work, { recursive: true, force: true });
    mkdirSync(join(work, "refs"), { recursive: true });
    // measure.mjs names a reference after its file: <id>.<ext>, so the profile key is the card id.
    for (const [c, info] of slice) {
      const to = join(work, "refs", `${c.id}${extname(info.path)}`);
      try {
        symlinkSync(info.path, to);
      } catch {
        copyFileSync(info.path, to);
      }
    }
    const profiles = join(work, "profiles.json");
    // A live site's page is read too, from its address: its fonts, type sizes, motion and finish.
    const links = slice.filter(([c]) => /^https?:\/\//.test(c.source?.site || "")).map(([c]) => `${c.id}\t${c.source.site}`);
    if (links.length) writeFileSync(join(work, "links.tsv"), `${links.join("\n")}\n`);
    const r = run(lb, "measure", ["refs", "--profiles", profiles, ...(links.length ? ["--links", "links.tsv"] : [])], { cwd: work });
    const store = existsSync(profiles) ? readJson(profiles) : { refs: {} };
    for (const [c, info] of slice) {
      const p = store.refs?.[c.id];
      if (!p?.image) {
        failed.push(`${c.id}: ${(r.stderr || "not measured").split("\n").find((l) => l.includes(c.id)) || r.stderr.split("\n")[0] || "not measured"}`);
        continue;
      }
      // The shot is where the picture is cached, from the repo root: the same on every laptop.
      c.profile = { ...p, shot: relative(at(), info.path), link: c.source?.link || null };
      c.measured_from = { from: info.from, ref: info.ref, ...(c.source?.site ? { page: true } : {}) };
      c.dates = { ...c.dates, measured: today(now) };
      measured++;
    }
    log(`  measured ${Math.min(i + batch, todo.length)}/${todo.length}`);
  }
  rmSync(work, { recursive: true, force: true });
  return { measured, failed, missing, wanted: todo.length };
}

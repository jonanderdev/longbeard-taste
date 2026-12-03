#!/usr/bin/env node
// Checks a references folder (references/references.md) before a design step
// reads it as the person's board: every card has a name and a picture that is
// there, kinds and parts are words from the list, and names are unique. No
// dependencies.
//
//   node check-refs.mjs <folder>            a summary, then each problem; exit 1 on a problem
//   node check-refs.mjs <folder> --json     { cards, kinds, parts, likes, stars, problems, warnings }
//
// A problem stops the read (no board.md, a card with no picture, a picture
// that is missing, a name twice). A warning does not (a kind or part not on
// the list, an unknown line).
import { existsSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const KINDS = ["site", "app", "poster", "print", "packaging", "object", "type", "illustration", "brand"];
export const PARTS = ["hero", "nav", "menu", "footer", "index", "article", "product", "pricing", "about", "contact", "gallery", "form", "cta", "features", "testimonial", "onboarding", "settings", "dashboard", "mobile"];
const LINES = ["link", "shot", "frames", "kind", "parts", "part", "tags", "pattern", "move", "like", "avoid", "star", "topic", "measured", "also", "screen", "why"];

// board.md → [{ name, fields }]; also is a list, every other line one value.
export function cardsOf(md) {
  return md.split(/^### /m).slice(1).map((chunk) => {
    const nl = chunk.indexOf("\n");
    const name = (nl === -1 ? chunk : chunk.slice(0, nl)).trim();
    const fields = {};
    for (const line of (nl === -1 ? "" : chunk.slice(nl + 1)).split(/^## /m)[0].split(/\r?\n/)) {
      const m = line.match(/^- ([a-z][a-z /-]*):\s*(.*)$/i);
      if (!m) continue;
      const k = m[1].toLowerCase();
      if (k === "also") (fields.also ||= []).push(m[2].trim());
      else fields[k] = m[2].trim();
    }
    return { name, fields };
  });
}

export function check(folder) {
  const out = { cards: 0, kinds: {}, parts: {}, likes: 0, stars: 0, problems: [], warnings: [] };
  const boardPath = join(folder, "board.md");
  if (!existsSync(boardPath)) {
    out.problems.push(`no board.md in ${folder}`);
    return out;
  }
  const at = (p) => (isAbsolute(p) ? p : resolve(folder, p));
  const seen = new Set();
  for (const { name, fields: f } of cardsOf(readFileSync(boardPath, "utf8"))) {
    out.cards++;
    const where = name || `card ${out.cards}`;
    if (!name) out.problems.push(`${where}: no name`);
    else if (seen.has(name)) out.problems.push(`${where}: the name is used twice`);
    seen.add(name);
    if (!f.shot && !f.frames) out.problems.push(`${where}: no shot or frames`);
    if (f.shot && !/^https?:\/\//i.test(f.shot) && !existsSync(at(f.shot))) out.problems.push(`${where}: shot ${f.shot} is not there`);
    if (f.frames && !(existsSync(at(f.frames)) && statSync(at(f.frames)).isDirectory())) out.problems.push(`${where}: frames ${f.frames} is not a folder`);
    for (const line of f.also || []) {
      const shot = line.match(/^.*?:\s*(\S.*)$/)?.[1]?.trim() || line.trim();
      if (!/^https?:\/\//i.test(shot) && !existsSync(at(shot))) out.problems.push(`${where}: also ${shot} is not there`);
    }
    if (f.kind) {
      out.kinds[f.kind] = (out.kinds[f.kind] || 0) + 1;
      if (!KINDS.includes(f.kind)) out.warnings.push(`${where}: kind "${f.kind}" is not on the list`);
    }
    for (const p of (f.parts || f.part || "").split(/[\s,]+/).filter(Boolean)) {
      out.parts[p] = (out.parts[p] || 0) + 1;
      if (!PARTS.includes(p)) out.warnings.push(`${where}: part "${p}" is not on the list`);
    }
    if (f.like) out.likes++;
    if (/^(yes|true)$/i.test(f.star || "")) out.stars++;
    for (const k of Object.keys(f)) if (!LINES.includes(k)) out.warnings.push(`${where}: unknown line "${k}"`);
  }
  if (!out.cards) out.problems.push("board.md has no cards (### <name>)");
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const folder = args.find((a) => !a.startsWith("--"));
  if (!folder) {
    console.error("usage: node check-refs.mjs <folder> [--json]");
    process.exit(2);
  }
  const r = check(resolve(folder));
  if (json) console.log(JSON.stringify(r, null, 2));
  else {
    const list = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ") || "none";
    console.log(`${r.cards} cards; ${r.likes} with a like, ${r.stars} starred`);
    console.log(`kinds: ${list(r.kinds)}`);
    console.log(`parts: ${list(r.parts)}`);
    for (const p of r.problems) console.log(`problem: ${p}`);
    const shown = r.warnings.slice(0, 20);
    for (const w of shown) console.log(`warning: ${w}`);
    if (r.warnings.length > shown.length) console.log(`… ${r.warnings.length - shown.length} more warnings`);
  }
  process.exit(r.problems.length ? 1 : 0);
}

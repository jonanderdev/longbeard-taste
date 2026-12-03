#!/usr/bin/env node
// npm run taste -- <command> [--flags | --json '{…}']: the agent interface on the command line.
// Every answer is JSON on stdout, so an agent (or a script) reads it as it is. Same calls as the
// MCP server and src/api.mjs.
//   info                                   what is in the library
//   vocabulary                             kinds, formats, parts, categories and tag words, with meanings
//   find [--q "serif menu"] [--kind site] [--part nav,footer] [--tag serif] [--format web-page]
//        [--star] [--motion] [--site] [--status inbox|review] [--limit 20] [--offset 0] [--sort new|old]
//        [--colour red] [--ground black] [--accent orange] [--tone dark] [--shape portrait|landscape|square|long]
//        [--density airy|balanced|dense] [--lead pictures|type|mixed] [--project <name>]
//   find --ask "playful services section" [--context "a bakery"]   plain words, ranked by how much fits
//   get <id>
//   similar <id> [filters as for find] [--limit 12]   more like this one
//   to-tag [--what tags|parts] [--limit 12] [--again] [--redo]   ids to look at, and the owner's own cards as examples
//        (--redo: pages and screens whose parts were tagged under older rules)
//   look <id>                              one card's picture at full size, a long page in slices (paths to read)
//   propose --what parts --json '{"rows":[{"id":"0421","parts":"hero nav"}]}'   (or --rows rows.json)
//   add <url> [<url> …] [--why "…"]
//   inbox <candidates.tsv|.json> [--project <name>]   candidates found elsewhere, into To review
//   recapture <id>…                                   capture live websites again (a capture that came out wrong), and measure them
//   shapes                                            measure found thumbnails not measured yet
//        (Long Beard's candidates.tsv: title, thumbnail, link, source, meta, and optionally a live site to capture)
//   pick <picks.json> [--run daily-<date>]   Agent picked: live sites straight in, marked, with
//        the states worth keeping ([{ site, link?, from, signal?, why?, title?, menu?, states?: [phone|menu|entry|scroll] }])
//   crops <file>      [{ id, part, top, bottom }]: cut the parts a page is good at (percent of its height);
//        [{ id, part, at }]: a part from one moment of a GIF or clip (seconds, as look's frames give it)
//   report --run daily-<date> --dir <crops dir> [--html report.html] [--md pr.md --base <url prefix of dir>]
//        the run's picks as pictures: a page, and Markdown for the pull request
//   screened <links.json>                  remember links a run looked at, so later runs skip them
//   edit --json '{"edits":[{"id":"0421","star":true}]}'                       (or --edits edits.json)
//   export [filters as for find] [--out <dir>]                              ({ refs, board }, or files in --out)
// --library <dir> for another library folder. npm run find -- … is find.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { open } from "../src/api.mjs";
import { candidatesOf } from "../src/inbox.mjs";
import { json, loadEnv } from "../src/util.mjs";

loadEnv();
const argv = process.argv.slice(2);
const cmd = argv[0] && !argv[0].startsWith("--") ? argv.shift() : "help";
const opts = {};
const rest = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith("--")) { rest.push(a); continue; }
  const k = a.slice(2);
  const v = argv[i + 1];
  if (v === undefined || v.startsWith("--")) opts[k] = true;
  else { opts[k] = v; i++; }
}
const extra = opts.json ? JSON.parse(opts.json) : {};
const fileOf = (k) => (opts[k] ? JSON.parse(readFileSync(opts[k], "utf8")) : undefined);
const out = (x) => process.stdout.write(`${JSON.stringify(x, null, 1)}\n`);
const filterOf = () => {
  const f = { ...extra };
  for (const k of ["q", "ask", "context", "kind", "part", "tag", "format", "status", "sort", "ids", "colour", "ground", "accent", "tone", "shape", "density", "lead", "project", "layout", "type"]) if (opts[k] !== undefined) f[k] = opts[k];
  for (const k of ["star", "motion", "site", "archived", "picked"]) if (opts[k]) f[k] = true;
  for (const k of ["limit", "offset"]) if (opts[k] !== undefined) f[k] = Number(opts[k]);
  return f;
};

try {
  const taste = open(opts.library);
  if (cmd === "info") out(taste.info());
  else if (cmd === "vocabulary") out(taste.vocabulary());
  else if (cmd === "find") out(taste.find(filterOf()));
  else if (cmd === "get") out(taste.get(rest[0] || extra.id));
  else if (cmd === "similar") { const { q, ask, context, offset, sort, ...f } = filterOf(); out(taste.similar(rest[0] || extra.id, f)); }
  else if (cmd === "to-tag") out(taste.toTag({ what: opts.what || extra.what || "tags", limit: Number(opts.limit || extra.limit || 12), again: !!(opts.again || extra.again), redo: !!(opts.redo || extra.redo) }));
  else if (cmd === "look") out(await taste.look(rest[0] || extra.id));
  else if (cmd === "propose") {
    const r = taste.propose({ what: opts.what || extra.what || "tags", rows: fileOf("rows") || extra.rows || [] });
    out(r);
    process.exitCode = r.problems.length ? 1 : 0;
  } else if (cmd === "add") {
    const list = [...rest.map((url) => ({ url, why: opts.why || "" })), ...(extra.sites || [])];
    const r = await taste.add(list, { log: (s) => console.error(s) });
    out(r);
    process.exitCode = r.failed.length ? 1 : 0;
  } else if (cmd === "inbox") {
    const rows = rest.length ? candidatesOf(readFileSync(rest[0], "utf8")) : extra.candidates || [];
    out(await taste.inbox(rows, { project: opts.project || extra.project || null }));
  } else if (cmd === "recapture") {
    const r = await taste.recapture([...rest, ...(extra.ids || [])], { log: (s) => console.error(s) });
    out(r);
    process.exitCode = r.failed.length ? 1 : 0;
  } else if (cmd === "shapes") {
    out(await taste.shapes());
  } else if (cmd === "pick") {
    const rows = rest.length ? JSON.parse(readFileSync(rest[0], "utf8")) : extra.rows || [];
    out(await taste.pick(Array.isArray(rows) ? rows : rows.rows || [], { run: opts.run || extra.run || null, log: (s) => console.error(s) }));
  } else if (cmd === "crops") {
    const rows = rest.length ? JSON.parse(readFileSync(rest[0], "utf8")) : extra.rows || [];
    out(taste.crops(Array.isArray(rows) ? rows : rows.rows || []));
  } else if (cmd === "report") {
    const dir = resolve(opts.dir || "report");
    const base = opts.base ? String(opts.base).replace(/\/$/, "") : null;
    const r = await taste.report({ run: opts.run, dir, url: base ? (f) => `${base}/${f.split("/").pop()}` : null });
    if (opts.html) writeFileSync(opts.html, r.html);
    if (opts.md && r.markdown) writeFileSync(opts.md, `${r.markdown}\n`);
    out({ picks: r.picks, html: opts.html || null, md: (opts.md && r.markdown && opts.md) || null, dir });
  } else if (cmd === "screened") {
    const links = rest.length ? JSON.parse(readFileSync(rest[0], "utf8")) : extra.links || [];
    out(taste.screened((Array.isArray(links) ? links : links.candidates || []).flatMap((x) => (typeof x === "string" ? [x] : [x.link, x.site].filter(Boolean)))));
  } else if (cmd === "edit") out(await taste.edit(fileOf("edits")?.edits || fileOf("edits") || extra.edits || [], { log: (s) => console.error(s) }));
  else if (cmd === "export") {
    const { q, limit, offset, sort, ...f } = filterOf();
    const dir = opts.out ? resolve(opts.out) : null;
    const r = taste.export(f, { dir });
    if (dir) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "profiles.json"), json({ refs: r.refs }));
      writeFileSync(join(dir, "board.md"), r.board);
      out({ dir, references: Object.keys(r.refs).length, copied: r.copied, skipped: r.skipped });
    } else out({ refs: r.refs, board: r.board, skipped: r.skipped });
  } else {
    console.error(readFileSync(new URL(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n"));
    process.exitCode = cmd === "help" ? 0 : 2;
  }
} catch (e) {
  out({ error: e.message });
  process.exitCode = 1;
}

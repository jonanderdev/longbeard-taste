#!/usr/bin/env node
// npm run collect -- [--since 3] [--out candidates.json] [--sources <feeds.json>] [--follow <follow.json>]
// New work from the sources that allow it, for the daily run to look at. Nothing is added here:
// the agent looks at each candidate, then picks (npm run -s taste -- pick) or proposes (inbox).
//   sources  the feeds and sitemaps in .claude/skills/taste-search/feeds.json
//   follow   the owner's own list, in the library folder: follow.json
//            { "bluesky": ["handle.bsky.social"], "feeds": ["https://studio.example/sitemap.xml"], "min_likes": 50 }
//   since    days back (3: a missed day is caught up)
// Prints { candidates, report } as JSON; candidates already in the library, or screened by an
// earlier run, are left out. Each has link, site (when the source gives it), title, thumb, from,
// date, signal, and strong (an award, a top score, many likes, or two sources).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "../src/api.mjs";
import { at, loadEnv, readJson } from "../src/util.mjs";

loadEnv();
const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(`--${k}`); return i === -1 ? d : args[i + 1]; };
const taste = open(flag("library"));
const sources = readJson(flag("sources", at(".claude/skills/taste-search/feeds.json"))).sources;
const followPath = flag("follow", join(taste.dir, "follow.json"));
const follow = existsSync(followPath) ? JSON.parse(readFileSync(followPath, "utf8")) : {};
const r = await taste.collect(sources, { follow, since: Number(flag("since", 3)), minLikes: follow.min_likes, log: (s) => console.error(s) });
const text = `${JSON.stringify(r, null, 1)}\n`;
if (flag("out")) writeFileSync(flag("out"), text);
else process.stdout.write(text);
const strong = r.candidates.filter((c) => c.strong).length;
console.error(`${r.candidates.length} new candidates (${strong} with a public signal) from ${Object.keys(r.report).length} sources${Object.entries(r.report).filter(([, v]) => v.error).map(([k, v]) => `; ${k}: ${v.error}`).join("")}`);

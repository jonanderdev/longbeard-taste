#!/usr/bin/env node
// npm run export: a slice of the library as a folder a Long Beard project can use as it is, with no
// conversion and no re-measuring. Drop the folder in the project (e.g. .longbeard/design/moodboard).
//   npm run export -- --out ~/work/acme/.longbeard/design/moodboard [--kind site,app] [--part hero,nav]
//                     [--tag serif-display,split-screen] [--star] [--archived] [--root ~/work/acme] [--urls]
// Writes profiles.json and board.md (see src/export.mjs), and refs/<id>.<ext> the pictures, unless --urls.
// Shots are written relative to --root (the project's folder, where Long Beard runs) when given,
// else as absolute paths.
// --urls: a card measured from its pin's original gets that original's i.pinimg.com address as its
// shot, and no file is copied; cards with no pin (live sites) are still copied into refs/.
// Filters combine with AND; a list inside one filter is OR. With no filter, the whole library.
import { join, resolve } from "node:path";
import { at, json, loadConfig, writeIfChanged } from "../src/util.mjs";
import { loadLibrary } from "../src/library.mjs";
import { exportSlice } from "../src/export.mjs";

const args = process.argv.slice(2);
const flag = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : "");
const out = flag("out");
if (!out) {
  console.error("usage: npm run export -- --out <dir> [--kind site,app] [--part hero,nav] [--tag word,word] [--star] [--archived] [--root <project>] [--urls]");
  process.exit(2);
}
const config = loadConfig();
const lib = loadLibrary(at(config.library || "library"));
const dir = resolve(out);
const filter = { kind: flag("kind"), part: flag("part"), tag: flag("tag"), star: args.includes("--star"), archived: args.includes("--archived") };
const r = exportSlice(lib, filter, { dir, urls: args.includes("--urls"), root: flag("root") ? resolve(flag("root")) : null });
writeIfChanged(join(dir, "profiles.json"), json({ refs: r.refs }));
writeIfChanged(join(dir, "board.md"), r.board);
const n = Object.keys(r.refs).length;
console.log(`exported ${n} references to ${dir} (profiles.json, board.md${r.copied ? ", refs/" : ""})${args.includes("--urls") ? `: ${n - r.copied} by URL, ${r.copied} copied to refs/` : ""}${r.skipped.length ? `; ${r.skipped.length} skipped with no measured picture in cache/ (npm run fetch): ${r.skipped.slice(0, 10).join(", ")}` : ""}`);

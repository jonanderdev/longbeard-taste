---
name: taste-sync
description: Bring the reference library up to date and keep its dashboard current. Adds new Pinterest pins to the JSON library, tags them by looking, measures, proposes families, brings in edits saved in the published dashboard, rebuilds and republishes the dashboard, commits library/. Use when the user says sync, update the library, I exported new pins, bring in my library edits, publish the dashboard, or runs /taste-sync.
---

# /taste-sync

The library JSON (`library/`) is the only place the references live. The user's jobs:
export from Pinterest into `sources/pinterest.json` when they have new pins, and edit in the
dashboard (locally `npm run dashboard`; in the cloud, the published dashboard page). You do the
rest, in this order, and stop only for the decisions under "Ask first".

In a cloud session, set `CHROME_PATH` to a wrapper that adds `--no-sandbox` (CLAUDE.md) so
measuring works.

## 1. Bring in edits saved in the dashboard page (cloud)
If the dashboard has been published (its link is in project memory, or the user gives it),
list its store: `ArtifactData` `list` on collection `edits` with `out_dir` set to a scratch
folder. If it holds documents: `npm run dashboard -- --apply <that folder>/edits`. Report any
`skipped` or `note` lines. Delete the applied documents from the store (`ArtifactData` batch
delete, each pinned to the version you listed) only after the commit in step 5.

## 2. New pins
`npm run sync`. New pictures become cards with status `inbox` (New in the dashboard); they
are fetched, measured and given a proposed family.

## 3. Tag what is untagged
If the report says `untagged N`: `npm run tag-board -- --sheets`. Look at the sheets in
`cache/tag-board/sheets/` (16 a sheet) and write one row per card into
`cache/tag-board/rows.tsv`, following [tagging.md](tagging.md). Over 4 sheets: split them
across parallel agents, one output file each, with tagging.md as the brief; then
concatenate. Then `npm run tag-board -- cache/tag-board/rows.tsv` (it refuses any word not in
the dictionary: fix and rerun) and `npm run sync` again, so the new tags count in the families.
The proposed lines show on the card in the dashboard; the user keeps or edits them there.

## 4. Rebuild the dashboard page (cloud)
`npm run dashboard -- --build cache/dashboard`, then publish what it prints with the Artifact
tool: `file_path` its index.html, `files` the JSON files it lists, `capabilities`
`{"db": {}, "downloads": true}`, to the same URL as before (`url`), so the link and its store
stay. On a first publish, save the link in project memory.

## 5. Save
`npm test`, then commit `library/` (and anything else the run changed) with a message saying
what changed, and push to this repo's branch. Never anywhere else.

## 6. Report to the user
In a few lines: edits brought in, new cards waiting in New, new families (unnamed until the
user names them in the dashboard), duplicates noticed while tagging, the dashboard link, and,
last, what you did not check.

## Ask first (never on your own)
- `npm run regroup -- --apply` (a full re-sort): run `npm run regroup`, show the families'
  typical cards as contact sheets, and apply only on the user's yes. Cards the user placed stay.
- Removing anything: only the user drops or removes cards, in the dashboard.

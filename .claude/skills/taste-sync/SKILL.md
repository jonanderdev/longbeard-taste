---
name: taste-sync
description: Bring the reference library up to date and keep its dashboard current. Adds new Pinterest pins and live websites to the JSON library, tags them (and their parts) by looking, measures, brings in edits saved in the published or hosted dashboard, rebuilds and republishes the dashboard, commits the library in its own repo. Use when the user says sync, update the library, I exported new pins, add these sites, import this list, bring in my library edits, publish the dashboard, or runs /taste-sync.
---

# /taste-sync

The library JSON is the only place the references live: the folder `TASTE_LIBRARY` names (or
`library` in `taste.config.json`), usually in the user's own private repo. The user's jobs:
export from Pinterest into the Pinterest file (`TASTE_PINTEREST`, or `pinterest` in the
config) when they have new pins, hand you websites
or a list of them, and edit in the dashboard (locally `npm run dashboard`; in the cloud, the
published dashboard page; or the hosted page, whose edits come as an Export edits file). A sync
does not search (that is `taste-search`). You do the rest, in this order, and stop only for the decisions
under "Ask first".

In a cloud session, set `CHROME_PATH` to a wrapper that adds `--no-sandbox` (CLAUDE.md) so
measuring works.

## 1. Bring in edits saved in the dashboard page (cloud)
If the dashboard has been published (its link is in project memory, or the user gives it),
list its store: `ArtifactData` `list` on collection `edits` with `out_dir` set to a scratch
folder. If it holds documents: `npm run dashboard -- --apply <that folder>/edits`. A hosted
page's Export edits file goes in the same way: `npm run dashboard -- --apply <file>`. Websites
to add in either are captured and measured then. Report any `skipped`, `note` or
`could not add` lines. Delete the applied documents from the store (`ArtifactData` batch
delete, each pinned to the version you listed) only after the commit in step 5.

## 2. New pins and websites
`npm run sync`. New pictures become cards with status `inbox` (New in the dashboard); they
are fetched and measured. Websites the user gave you: `npm run add -- <url> …` or, for a list,
write it one address per line (a why after a tab) and `npm run add -- --from <file>`. Each is
captured full page and measured.

## 3. Tag what is untagged, one card at a time
Every card is looked at alone, at full size: a contact sheet of a dozen hides the small parts
(a footer, a form), and the tags come out generic. [tagging.md](tagging.md) is the brief.

1. `npm run -s taste -- to-tag` (tags), then `to-tag --what look` (parts, layout, type and move):
   ids to look at, and `examples`, the owner's own tagged cards: read those first and match
   their style.
2. For each id: `npm run -s taste -- look <id>` (MCP: `taste_look`) and read every slice it
   lists, top to bottom; a long page comes in several.
3. Propose in batches of about ten: `npm run -s taste -- propose --what tags --rows rows.json`
   (or `--what look`). All rows are checked first; fix what it names and resend. Mark a row
   `"sure": "low"` when you are guessing: the owner sees those first, under Check these.

Many cards (over about 40): split the ids across parallel agents, each with tagging.md as the
brief and its own rows file, each proposing its own batches. The proposed lines show dashed in
the dashboard; the user keeps or edits them there.

## 4. Rebuild the dashboard page (cloud), or the library file (hosted)
For the hosted page: its private copy (the library at the site's secret path, set by `TASTE_PATH`
in Netlify) rebuilds by itself when `library/` reaches main, so merging the PR is the update.
Without a private copy: `npm run dashboard -- --file <path>` and tell the user to open it there.
For the Claude page:
`npm run dashboard -- --build cache/dashboard`, then publish what it prints with the Artifact
tool: `file_path` its index.html, `files` the JSON files it lists, `capabilities`
`{"db": {}, "downloads": true}`, to the same URL as before (`url`), so the link and its store
stay. On a first publish, save the link in project memory.

## 5. Save
`npm test`, then commit the library folder (`TASTE_LIBRARY`, or `library` in
`taste.config.json`) in its own repo, with a message saying what changed, and push to that
repo's branch. Library data never goes into the app's repo.

## 6. Report to the user
In a few lines: edits brought in, new cards waiting in New, websites added (and any that could
not be captured), duplicates noticed while tagging, the dashboard link, and, last, what you
did not check.

## Ask first (never on your own)
- Removing anything: only the user drops or removes cards, in the dashboard.

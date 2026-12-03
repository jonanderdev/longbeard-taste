---
name: taste
description: Use the owner's reference library (Taste) for design work. Find references by kind, the parts a page is good for (hero, menu, footer…), tags and free words; look at their pictures; add live websites; propose tags and parts by looking; export a slice for a project. Use when the user asks for references, inspiration from their library, "what do I have for…", to add sites or a list of URLs, to tag new references, or to hand references to a design step.
---

# Taste: the owner's reference library

A library of design references the owner chose: sites, apps, posters, brands and more, each
with a **why** (the move that makes it work), **tags** in Long Beard's vocabulary, the **parts**
a page or screen shows, a star for favourites, and a picture. It is plain JSON in the library
folder (`TASTE_LIBRARY`, or `library` in `taste.config.json`), kept apart from the app, usually
in the owner's own private repo; this repo's tools read and write it. References come from the
owner (Pinterest, URLs, lists), or from a search they ask for (the `taste-search` skill), which
only proposes.

## Three ways in, same calls

- **MCP tools** (`taste_*`), when this repo is open: `.mcp.json` starts `bin/mcp.mjs --curate`
  (every tool; without `--curate` only find, get and similar). Best when you need to *see*
  pictures: results come back as images.
- **CLI**, JSON on stdout: `npm run -s taste -- <command>` (`info`, `vocabulary`, `find`, `get`,
  `similar`, `to-tag`, `look`, `propose`, `add`, `inbox`, `shapes`, `recapture`, `pick`, `screened`, `report`, `edit`, `export`; `pick` is only for the daily run in `taste-search`); `npm run -s find -- --part nav --q serif`.
- **Code**, for bulk questions over the whole library (counting, grouping, comparing): a short
  script against `src/api.mjs` (types in `src/api.d.ts`) instead of many tool calls:
  `node --input-type=module -e 'const {open}=await import("./src/api.mjs"); const t=open(); …'`.

## Finding references

1. Read `taste_vocabulary` (or `npm run -s taste -- vocabulary`) once before using tag words:
   words have fields and meanings, and some must be written `field:word`.
2. Filter first, words second: `kind` (site, app, poster…), `part` (hero, menu shown open, nav, footer,
   index, article, pricing…; a card found by a part gives its picture of that part as `part_picture`), `format` (web-hero, web-page, app-screens…), `tag`, `star`, `site` (live
   websites), then `q` for free words; every word in `q` must be found. Measured from each
   picture: `colour` (its ground or an accent: white cream grey black red orange yellow green
   teal blue purple pink brown; `ground` or `accent` for one of them), `tone` (light, dark),
   `shape` (portrait, landscape, square, long), `density` (airy, balanced, dense), `lead`
   (pictures, type, mixed). Seen by looking: `layout`, `type`. And `project` for what the owner
   picked for a project. For what someone said in their own words, pass it as `ask` ("playful
   services section": ranked by how much each card has, any word counts) and the project as
   `context`; `q` is for exact words that must all be found.
   For more like one you found: `taste_similar` / `similar <id>`.
3. Look before choosing: a why and tags are not the picture. Ask for `pictures` on find, or get
   the few you are weighing. Say why each pick fits the brief, in the brief's terms.
4. Prefer the owner's own: `star`, and `yours.tags` true (their tags, not proposed ones).

## Adding and tagging

- Websites: `taste_add` / `npm run -s taste -- add <url> …` (or `npm run add -- --from list.txt`).
  Each is captured full page (Chrome; in a cloud session `CHROME_PATH` needs the no-sandbox
  wrapper, CLAUDE.md) and measured.
- Then look and propose, **one card at a time**: `taste_to_tag` lists the ids and the owner's
  own cards as examples; `taste_look` shows one card whole, a long page in slices; write rows
  by [taste-sync's tagging.md](../taste-sync/tagging.md) and send them with `taste_propose`,
  about ten at a time. All rows are checked first; fix what it names and resend. Never from a
  contact sheet: a dozen to a picture hides the small parts.
- Candidates from a search the owner asked for: `taste_inbox` (or `npm run -s taste -- inbox
  candidates.tsv --project <name>`) puts them in the dashboard's To review, beside the library.
  The owner likes or noes them there; never like one for them.
- What you propose shows as "proposed by looking" on the card's page until the owner keeps or
  edits it.

## Handing references to a project

To build from one reference, get it: `how` has its measured values (colours, space, and from a
live page its fonts, type sizes and each motion with its time, easing and trigger; for a clip
its timeline, easing and settings). Build from those, and say what `not_known` leaves open
rather than guessing it.

`taste_export` / `npm run -s taste -- export --kind site --part hero --out <dir>` writes
Long Beard's references folder (`board.md`, `profiles.json`, `refs/`). Pass the ids you picked
(`ids`) for a hand-chosen set, or `project` for what the owner picked for it.
The owner picks in the dashboard by selecting cards and pressing Copy for Claude in the selection bar: the pasted text lists each
link with its why and id, and ends with a `Taste ids:` line to pass as `ids`.

## Rules

- `taste_edit` changes the owner's own lines (why, tags, parts, star, keep/drop): only when they
  asked for that change. Everything you see by looking goes through `propose`.
- Nothing is deleted. Dropping is `status: "removed"`, and only the owner drops.
- After adding, proposing or editing in a repo session: `npm test`, then commit the library
  folder (`TASTE_LIBRARY`, or `library` in `taste.config.json`) in its own repo and push there.
  Never commit library data to the app's repo.

# Changelog

What a person running Taste can do in each version. A site built from a library repo fetches one
of these versions by its tag (`vX.Y.Z`); move it to a newer tag to take the changes.

## 0.7.2 — 2026-12-04

- The wall never shows a website's whole scroll. A card leads with its own main part (the first
  of its parts that has a picture, in your order), or the part you filter or search for
  ("menu", "footer"); a site with no part pictures yet shows its first screen. The whole page
  stays on the card's page.
- A site that builds itself as you scroll (pinned, revealed or scrubbed sections) is captured as
  you would see it scrolling. The full-page shot left those sections blank; now, when it does,
  the screens seen on the way down are stacked into the picture instead.
- `npm run -s taste -- recapture <id>…` captures a website card again from its address and
  measures it again (a capture that came out wrong). Your why, tags and parts stay; cards with
  part crops or states are skipped.

## 0.7.1 — 2026-12-03

- A find whose thumbnail is hosted elsewhere holds its place before it loads, like every other
  picture: its thumbnail is measured when it goes into To review (`inbox`), and the built site
  measures the thumbnails it downloads. `npm run -s taste -- shapes` measures older finds once.
- On a phone, a website's card page shows its first screen (the hero, as captured at 1440 by
  900), not a tall slice of the page that can be mostly empty.

## 0.7.0 — 2026-12-03

- The dashboard is redrawn as a wall: your pictures at their own shape, edge to edge in columns
  (two, three or four, your pick; five on a very wide screen; two on a phone), each on the same
  warm grey. A card with part crops leads with its hero (or its first part); a page taller than
  2:1 shows its top. Light and dark follow the system, or pick one under Theme in the ··· menu.
- The side rail and the quick finds are gone. A filter row holds the kinds and parts used most;
  More filters has the rest (Show, Kind, Format, Layout, Type style, Light or dark, Shape,
  Density, Led by, Project, Tags) and pins any of them to your own row, which you can reorder or
  reset. Parts and Colour sit under the row with the count.
- Each card has its own page and address (`#card/<id>`): the picture on a large mat with a strip
  of its crops, phone and menu states and the full page; the why, tags, parts, layout, type and
  move, projects and what was measured beside it; then More like this. ‹ › step through the
  wall, Back and Esc return to it at the same scroll. To review cards start with Like and No,
  Agent picked with Keep and Remove, and answering moves to the next card.
- Select with the circle on a picture (shift-click for a run, a long press on a phone). The
  selection bar has Select all shown, Edit (the Edit several drawer), Remove and Copy for Claude.
- On a laptop, changes wait in a save bar (Save, Discard) instead of being written at once.
  Add websites opens a drawer; Switch library, Open a file and Export edits are in the ··· menu
  (on a phone, the menu also holds Add websites, Export and Sort).
- The bars step aside as you scroll down and come back as you scroll up.
- Parts are a reason to look, not an inventory: a part is tagged only when someone looking for it
  would want the picture. New part `menu`, a menu shown open; `nav` is kept for a closed nav bar
  that is itself a design idea, and a search for "menu" no longer reads as nav. The tagging brief
  says how, and that App means app screens.
- A GIF is seen frame by frame: `look` gives its frames with their time, and `crops` cuts a part
  from one moment (`[{ id, part: "menu", at }]`), so a menu that opens halfway can lead the card.
- A search by part gives each card's picture of that part as `part_picture`.
- `to-tag --what parts --redo` lists pages and screens tagged under the older rules;
  `propose --what parts` takes a `format` that fixes a wrong kind in place, noted in
  `proposed.format_fixed`.
- The daily run always opens a pick's menu and keeps it when the menu is itself a design.

- A picked site leads with the parts it is good at: `crops` cuts them from its full page (a hero,
  a gallery, a post, a footer), one card per site, kept in `source.states` by part and shown before
  the phone, menu and scroll views. The report leads with the first one.
- A pick keeps only the states worth keeping, named in its row (`states`: phone, menu, entry,
  scroll), none by default. `entry` records the page arriving, 10 frames a second for 5 s, and
  keeps a clip only when the page really moves, cut a beat after it stops. The menu and motion
  captures answer a cookie notice, so its blur no longer hides the menu, the scroll or the entry.

## 0.6.1 — 2026-12-02

- The hosted MCP has a rate limit: more than 300 requests a minute from one address are turned
  away by Netlify (429) before the function runs, so a flood costs nothing.

## 0.6.0 — 2026-12-02

- A hosted site can serve the MCP read tools (find, get, similar) at `/<TASTE_PATH>/mcp`, so
  Claude on the web, the app, a cloud session or any MCP client can browse your library by
  address. The library repo's `netlify.toml` needs a `[functions]` block (docs/hosting.md). Clips
  come back as links to the site, since the function has no ffmpeg.
- The daily run's PR links its picture page first, for GitHub's phone app.
- Under each picture in the PR: where it was found and its signal, why, the proposed tags, and
  the parts (a pick) or the part it was found for (To review).
- Edit several cards at once: Select cards (Select all shown, or shift-click a run), then Edit to
  star or unstar them, add or take off tags, parts and projects, or remove them
  (marked removed, never deleted), and keep the new, picked or to-review ones. A word on only some
  of them shows how many.
- The MCP server serves three tools by default, the ones an agent building something needs:
  `taste_find`, `taste_get` and the new `taste_similar`. The curation tools (info, vocabulary,
  to_tag, look, propose, add, edit, inbox, export) come with `--curate` (or `TASTE_CURATE=1`);
  this repo's `.mcp.json` starts it that way. If you added Taste to another project with
  `claude mcp add` and want every tool there, add `--curate`.
- Find takes plain words: `ask` ("playful services section"), ranked by how much of it a
  reference has, small words left out, a part's other names read as the part ("menu" is nav).
  `context` ("a bakery") only lifts the references that share its words. On the command line,
  `find --ask … --context …`; `q` still needs every word.
- Get says how a reference works, to build from it rather than from the picture: `how` holds the
  measured colours and space and, from a live page, its fonts, type sizes and motion (each
  transition and animation with its time, easing and trigger), and for a clip its timeline,
  easing and settings, with `not_known` naming what was not measured. Over MCP, `taste_get` shows
  a clip as its frames in order (`frames`, 6 by default; needs ffmpeg) and leaves the whole
  record out unless `record` is set.
- A live site is now measured as a page too (fonts, type, motion, finish), not only as its
  picture. Sites measured before are read again on the next sync, with Chrome.
- More like this: `taste_similar` / `npm run -s taste -- similar <id>` / `similar(id)`, by shared
  parts and tags, then kind, layout, type and looks.

## 0.5.0 — 2026-12-02

- **Agent picked.** A daily run can put new sites that a jury or an audience already rated (an
  award, a jury score, likes), and curated galleries' picks that clearly match your starred cards, straight into your library, marked. They
  show under Agent picked and carry a Picked flag; each one is Keep (it becomes yours) or Remove
  (it stays out and is never picked again). Everything else an agent finds still waits in To
  review. `npm run -s taste -- pick` and `find --picked`.
- A picked site comes with its other states: the page on a phone, its menu open on a phone, and a
  clip scrolling through it, side by side in the card's detail (`source.states`).
- `npm run collect` reads new work from feeds, sitemaps and public social feeds that allow it
  (`taste-search/feeds.json`, and your own `follow.json` of Bluesky accounts and studio feeds),
  with each source's signal, and leaves out what you have or an earlier run screened.
- `npm run -s taste -- report` shows a run's picks as pictures: a page, and a grid for the pull
  request. A hosted site's private copy carries the reports' pictures, so the grid loads in any
  GitHub app.
- Dribbble search is out of `taste-search`: its robots.txt disallows the listings it read.

## 0.4.0 — 2026-11-29

- A card can carry its own clip: an MP4 in the library's `motion/` folder (`source.motion`), with
  a still in `pictures/`. It plays in the grid while on screen and in the card's detail, marked
  Clip, and the Motion quick find shows it. The local dashboard serves it, and the cloud page and
  the private copy on a hosted site carry it. A single library file leaves clips out.
- A clip can keep how it was made (`source.made_with`, a tool's settings) or what was measured
  from a video (`source.measured`: timeline, durations, easing curves), for an agent to rebuild it.

## 0.3.0 — 2026-11-29

- Ask your agent for new references ("find me footer references", "bakery sites like my starred
  ones") and the new `taste-search` skill looks on design galleries for them. It reads your own
  cards first, looks at each find full size and puts the best in To review, through the MCP tools
  or the command line. You like or no each one there, so what you keep joins your library for
  every project, not only the one you searched for. `sources.md` says how to read each gallery and
  which ones refuse scripts; `scripts/dribbble-cards.mjs --candidates` reads a Dribbble listing.

## 0.2.0 — 2026-11-29

- On a phone (or any window up to 820px wide), the search stays at the top as you scroll, beside a
  Filters button that opens the filters in a sheet from the bottom, as tappable pills, with Clear
  and a Show button that counts the results. The button shows how many filters are on. The
  library, Open a file, sort, quick finds, Add websites and Export sit behind the "···" button.
  Wider windows are unchanged.
- Buttons, badges and the selection mark are black (white in dark mode) instead of blue, like
  the rest of the page.
- Add a tag: typing a part (hero, nav, footer…) offers it as a part and turns it on, instead of
  calling it a new word. Words already on other cards are offered too, and only a word no card
  uses is called new.
- Taste no longer installs Long Beard: the measuring, capture and tagging scripts live in
  `scripts/`. If you run Taste yourself, run `npm install` once after updating.

## 0.1.0 — 2026-11-29

The first version of Taste as its own app, with no library inside.

- Your library is a folder of its own, best kept in a private repo: point Taste at it with
  `TASTE_LIBRARY` in `.env` or `library` in `taste.config.json`. A pre-push hook refuses any push
  of library data to the app repo.
- The dashboard: search and filter by kind, format, parts (hero, nav, footer…), tags and free
  words; edit why, tags, parts, categories and star; keep or drop; quick finds; GIFs and moving
  cards play; switch between libraries.
- New references: Pinterest syncs and live websites (`npm run add`, or **Add websites** in the
  dashboard), captured full page and tagged by looking, one card at a time, for you to keep, fix
  or drop. They land in **To review**.
- Hosting: `--static` builds an empty page to host anywhere; built from your library repo with
  `TASTE_PATH` set, your library is served at a secret path. Edits made there are exported and
  brought in with `npm run dashboard -- --apply <file>`.
- Select → **Copy for Claude** hands picked references to an agent.
- For agents: `src/api.mjs`, the `taste_*` MCP tools and a JSON command line, with the `taste` and
  `taste-sync` skills. `npm run export` writes Long Beard's references format.

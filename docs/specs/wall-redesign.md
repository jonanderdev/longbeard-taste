# Spec: the Wall redesign

Issue: #30. Tickets link to it.

Design: `DESIGN.md` and the Figma file's "Screens — Library" page (every frame marked Ready). Figma is
the truth for how a screen looks; this spec says how it behaves. A mismatch with a Ready frame is a bug.

## Problem

The dashboard grew one control at a time: a side rail of a dozen facets, a row of quick finds, a
drawer for each card, a dozen buttons in the top bar. The pictures, which are the point, sit small
between them, and on a phone most of the page is controls. The owner picked a new direction, the
Wall: pictures at their own shape, edge to edge, with words only when asked for.

## Solution

Rebuild the dashboard's interface to the Wall design, keeping every feature it has today and every
way it runs (local, Claude page, hosted, static, a library opened from a file). The library format,
the API, the MCP tools and the commands do not change.

- The wall: a masonry of bricks at their real shape, 2, 3 or 4 columns (5 on very wide screens, 2 on
  a phone). Name and parts appear on hover; a star and a select circle sit on the brick.
- The bars: top bar (mark, the three tabs, search, Add websites, Export, a "···" menu) and the filter
  row (fixed pills, More filters, columns, Sort) hide on scroll down and return on scroll up.
- The card page: its own address, picture on the left (pinned on desktop), editing on the right, More
  like this below.
- Panels: More filters, Edit several and Add websites are one drawer shape on desktop, a bottom
  sheet on a phone. Export stays one press: it downloads what the wall shows.
- Light and dark follow the system, or a Theme switch in the "···" menu (System, Light, Dark).

## User stories

1. As the owner, I see my references as a wall at their own shape, so posters, phones and full pages read as one collection.
2. As the owner, I hover a brick to see its name, type and parts, so the wall stays free of words until I ask.
3. As the owner, I star a card from its brick without opening it.
4. As the owner, I switch between Library, To review and Agent picked with tabs that show their counts.
5. As the owner, I filter by type and part with one tap on a fixed row of pills: Website, App, Motion, Poster, Hero, Nav, Menu, Footer, Gallery, Starred.
6. As the owner, I see each pill's count, and a pinned pill with no cards shows none.
7. As the owner, I open More filters to reach every other facet: Show (New, Check these, Changed, No tags), Format, Layout, Type style, Light or dark, Shape, Density, Led by, Project, Tags.
8. As the owner, I pin any pill from More filters to my row, drag or use arrow keys to reorder it, take one off with ×, and Reset row to the ten defaults; my row is kept in this browser.
9. As the owner, I filter by Parts and Colour from the two dropdowns under the row.
10. As the owner, I search why, tags, parts and id, and "/" puts me in the search.
11. As the owner, I sort by Newest, Oldest or By type.
12. As the owner, I pick 2, 3 or 4 columns on desktop, and the choice is remembered.
13. As the owner, the bars step aside as I scroll down and come back as soon as I scroll up; with reduced motion they stay put.
14. As the owner, I select cards with the circle on hover (desktop), shift-click for a run, or a long press on a phone; while selecting, a tap selects.
15. As the owner, a selection bar at the bottom shows the count, Select all shown, Edit, Remove, Copy for Claude and close.
16. As the owner, Copy for Claude gives the links, whys and the `Taste ids:` line, as today.
17. As the owner, Edit several opens a drawer: star or unstar all, tags with how many carry each, add a tag to all, parts as on/some/none pills, projects, keep new, picked or to-review cards, and remove with a second confirm.
18. As the owner, opening a card goes to its own address (`#card/<id>`), and Back returns me to the wall at the same scroll position with my filters on.
19. As the owner, on a card's page I edit why, tags, parts, layout, type, move and projects beside the picture, with no scrolling to reach a field on desktop.
20. As the owner, the card's picture stays pinned under the bars while the panel scrolls, then More like this follows as a wall.
21. As the owner, ‹ and › step to the previous and next card in the wall's current order.
22. As the owner, a To review card's page starts its actions with Like and No, and an Agent picked card's with Keep and Remove; a line says where and why it was found; answering moves to the next card in that tab and a toast says how many are left.
23. As the owner, an Agent picked card on the wall carries a PICKED badge (in place of NEW; beside CLIP).
24. As the owner, clips play muted in the wall.
25. As the owner, a "···" menu holds Switch library, Open a file and Export edits (shown only when there are edits, with their count); on a phone it is a sheet from the top-right button that also holds Add websites, Export and Sort (the phone is always two columns), and the row's More filters button takes the filter icon so the two never look alike.
26. As the owner running Taste locally, my changes wait in a save bar (a black pill: "3 changes · Discard · Save"), stacked with the selection bar when both show.
27. As the owner on the hosted or static page, my edits stay in this browser at once, and Export edits hands them over.
28. As the owner on the Claude page, my edits save to the page's store as I make them.
29. As the owner, Add websites takes a list of URLs and says plainly what happens next in this mode.
30. As the owner, Export downloads what the wall shows (all, or the filtered view), as today, with a toast saying how many.
31. As the owner, an empty library, a load in progress and a failed load each show one serif line, one sentence and one pill, as drawn.
32. As the owner, a library opened from a file can be read and exported, and every edit control says it cannot be edited.
33. As the owner, the whole app follows my system's light or dark setting, with the colours in DESIGN.md, unless I pick Light or Dark under Theme in the "···" menu (kept in this browser; added 2026-12-03).
34. As the owner on a phone, the page is the wall: search and "···" on top, tabs, the row, then two columns; the card page is picture, panel, More like this.
35. As a keyboard user, every control is reachable, shows a 2px focus ring, and Esc closes a drawer or leaves a card page.

## Implementation decisions

- Framework: Preact with htm, from one committed standalone file in `app/` (pinned version, its licence kept at its head). No bundler and no npm install for the page: `bin/dashboard.mjs` joins the app's files in a fixed order into one page, as it inlines `app.js` today. Recorded in `docs/adr/0001-preact-htm-no-build.md`.
- The app is split by job: store (loading per mode, edits, save, export), filters (match, counts, the row), wall, card page, panels, bars. Each mode's loading and saving keeps today's behaviour; only the interface changes.
- Routing: the hash. `#card/<id>` opens a card; anything else is the wall. The wall's scroll position and filters are kept in memory when a card opens.
- The fixed row and pinned pills, column count, and selection are kept in `localStorage` (as quick finds and the selection are today), each read and write wrapped so a blocked store only loses them for the visit. Quick finds are removed; the row replaces them.
- Styles: CSS custom properties from DESIGN.md's tokens, a dark set under `prefers-color-scheme: dark`. Inter Tight and Newsreader from Google Fonts. One drawn icon set (24 grid, 1.8 stroke) inline as SVG; no text glyphs as icons.
- Bars: a scroll listener sets a class after 220px of downward scroll and clears it on any upward scroll; transitions use the motion tokens; `prefers-reduced-motion` turns them off.
- Long press: 450ms on touch starts selecting; a move cancels it.
- No concept HTML is copied into the app. No reference, author or source is named in code, tests or fixtures.

## Testing decisions

- Each ticket starts with failing browser tests (Playwright, the preinstalled Chromium in a cloud session) against the made-up test library (`TASTE_CONFIG=taste.test.config.json`). A test opens the page, acts as a person would, and checks what they would see: counts, which cards show, what was saved.
- Every screen is screenshotted in light and dark, at 1440 and 390 wide, and compared by eye with its Ready frame by design-check before the PR leaves draft.
- The existing `npm test` suites keep passing; the API and MCP are untouched.
- Each mode is checked at least once: local (save), static (edits kept after a reload, Export edits), cloud page build, a library opened from a file.

## Out of scope

- Any change to the library format, the API, the MCP tools, sync, tagging or collect.
- Motion beyond DESIGN.md's tokens.
- The release itself (0.7.0) and moving the site to it: done after the owner has looked at the merged build.

## Further notes

- Pieces not in the first Ready frames (the "···" menu, the save bar, More filters and Add websites drawers, the To review card page, the PICKED badge) are drawn in Figma and marked Ready before their tickets start.
- Dark mode has never been seen in a browser; the first screenshots of it go to the owner.

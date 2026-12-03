# Tagging by eye, one card at a time

Input: `npm run -s taste -- to-tag [--what look]` lists the ids, a hint for each (pin title,
description, alt text: often noisy, trust the picture) and `examples`, the owner's own cards:
read them first and match their style. Look at each card alone with `npm run -s taste -- look
<id>` (MCP `taste_look`): the whole picture at full size, a long page in slices, top to bottom.
Read every slice before writing its row.

**Tags rows** (`propose --what tags`), JSON: `{ "id", "why", "tags", "categories", "layout",
"type", "move", "sure"? }`.

- **why**: a short lowercase phrase, 4–12 words, the move that makes it work
  ("black serif on cream, one warm gradient"). No praise, no marketing words.
- **tags**, space separated, in Long Beard's vocabulary (see
  `node -e "import('./scripts/tag.mjs').then(m=>console.log(m.VOCABULARY,m.ABOUT))"`):
  the look first (picture, photo, type, weight, layout, colour, surface, scale, and motion for
  GIFs), then `·`, then the about layer (format, required; domain, mood, hue, density, subject).
  Write a word that belongs to two fields as `field:word`: ui, collage, none, mono, duotone,
  bold, editorial (`type:mono`, `mood:editorial`). Leave none out. Example:
  `photo serif weight:bold split muted grain large · poster film mood:editorial red airy portrait`
  A recorded page transition (a clip of the click from one page to the next) also takes
  `page-transition` and the move it makes, from the about layer's `transition`: mask slats
  curtain zoom webgl type-led slide fade (one or two), and `motion:ui` in the look.
- **categories**: 1–3, primary first, separated by ` · `, from HERO LAYOUT TYPE COLOUR IMAGERY
  ILLUSTRATION EFFECTS MOTION APP DATA NAV COMPONENTS EDITORIAL BRAND: what a designer would
  come to this card for. Movie posters are usually IMAGERY · TYPE; logos BRAND.

A GIF (marked in hints.tsv) moves: its thumbnail and its first frame are stills, so record its
frames from the cached file (Long Beard's `capture.mjs file:///<path> --out <scratch> --frames 12
--every 200`) and tag what moves from them, never from the sheet.

- **layout**: one word: split grid columns centred full-bleed stacked asymmetric collage list
  (`vocabulary().layouts` says what each means). The page's main arrangement.
- **type**: one word: serif sans mono display script mixed none. What type leads.
- **move**: the one distinctive move, a few words ("headline cropped at the right edge").
- **sure**: `"low"` when you are guessing (a tiny picture, a cut-off page): the owner checks
  those first. Leave it out otherwise.

**Look rows** (`propose --what look`), for cards that already have tags: `{ "id", "parts",
"layout", "type", "move", "sure"? }`. **Parts rows** (`propose --what parts`, and `to-tag --what
parts --redo` for cards seen under older rules): `{ "id", "parts", "format"?, "sure"? }`.

**parts** (web pages and app screens), from `vocabulary().parts`, or `none`. A part is a reason to
look: tag it only when someone looking for that part would want this picture. It is not a list of
everything on the page, so most cards have one to three parts.

- **menu**: a menu shown open (full screen, a dropdown or mega menu, a phone's drawer), in the
  picture or in one of its frames.
- **nav**: a closed navigation bar that is itself a design idea: where it sits, its type, its
  shape. A row of plain links, a logo with a few links, a logo with a menu button: not a nav.
- **footer**: a closing band with a design idea. A plain strip of links and copyright: not one.
  Read the last slice for it.
- **hero** and the rest: when they are what the card is good for. A page shown whole can carry
  several (a hero, an index, a footer), each one worth borrowing.

**A GIF or a clip**: `look` gives its frames with their time (`at`, seconds). Read them all: a
menu often opens halfway, a page changes as it scrolls. When a frame shows a part better than
the first one (a menu open, say), cut it so the card can lead with it: `npm run -s taste --
crops rows.json` with `[{ "id", "part": "menu", "at": 3.2 }]`, then look at the picture it made.

**format**, only when the card's kind is wrong: the format word for what the picture really is
(`vocabulary().formats`). App means app screens (phone, tablet or desktop app UI, a dashboard); a
website shown on a device or a panel is `web-hero` or `web-page`, a social template
`social-post`, a page of brand guidelines `brand-system`. The owner asked (2026-12-03) for these
to be fixed in place: the format word is swapped in their tags and the change noted in
`proposed.format_fixed`. List every one you fix where the owner will read it (the PR).

Check the rows before proposing: every word from the lists.
Name any two cards that show the same picture: they are likely duplicates.

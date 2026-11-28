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
  `node -e "import('./node_modules/@jonandev/longbeard/skills/design-moodboard/scripts/tag.mjs').then(m=>console.log(m.VOCABULARY,m.ABOUT))"`):
  the look first (picture, photo, type, weight, layout, colour, surface, scale, and motion for
  GIFs), then `·`, then the about layer (format, required; domain, mood, hue, density, subject).
  Write a word that belongs to two fields as `field:word`: ui, collage, none, mono, duotone,
  bold, editorial (`type:mono`, `mood:editorial`). Leave none out. Example:
  `photo serif weight:bold split muted grain large · poster film mood:editorial red airy portrait`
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
"layout", "type", "move", "sure"? }`. **parts** (web pages and app screens): every part the
picture shows, from `vocabulary().parts`: hero nav footer index article product pricing about
contact gallery form cta features testimonial onboarding settings dashboard mobile, or `none`.
A nav is any header with links or a menu button; a footer is the closing band; read the last
slice for it.

Check the rows before proposing: every word from the lists.
Name any two cards that show the same picture: they are likely duplicates.

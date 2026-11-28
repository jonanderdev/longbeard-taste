# Tagging new pins by eye

Input: contact sheets in `cache/tag-board/sheets/` (thumbnails labelled with the card id);
full pictures listed in `cache/tag-board/untagged.tsv` (id → file), for a thumbnail too small
to judge; hints in `cache/tag-board/hints.tsv` (id, pin title, description, alt text,
Pinterest section, GIF): often noisy, trust the picture. The owner's style:
`cache/tag-board/examples.tsv`. (`npm run tag-board -- --sheets` writes all of them.)

One row per card: `id<TAB>why<TAB>tags<TAB>categories`, no header, no quotes.

- **why**: a short lowercase phrase, 4–12 words, the move that makes it work
  ("black serif on cream, one warm gradient"). No praise, no marketing words.
- **tags**, space separated, in Long Beard's vocabulary (the README frame on the board, and
  `node -e "import('./node_modules/@jonandev/longbeard/skills/design-families/scripts/tag.mjs').then(m=>console.log(m.VOCABULARY,m.ABOUT))"`):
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

Check the file before handing it back: one line per thumbnail, every word from the lists.
Name any two cards that show the same picture: they are likely duplicates.

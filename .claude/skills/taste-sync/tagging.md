# Tagging new pins by eye

Input: contact sheets in `cache/tag-board/sheets/` (thumbnails labelled with the card id);
full pictures listed in `cache/tag-board/untagged.tsv` (id → file), for a thumbnail too small
to judge; hints in `cache/tag-board/hints.tsv` (id, pin title, description, alt text,
Pinterest section, GIF): often noisy, trust the picture. The owner's style:
`cache/tag-board/examples.tsv`. (`npm run tag-board -- --sheets` writes all of them.)

One row per card: `id<TAB>why<TAB>tags<TAB>categories`, no header, no quotes.

- **why**: a short lowercase phrase, 4–12 words, the move that makes it work
  ("black serif on cream, one warm gradient"). No praise, no marketing words.
- **tags**, space separated, in this order: 1 FORMAT (required), at most 1 DOMAIN, 1–2 LAYOUT,
  1–2 TYPE, 1 COLOR, 0–2 HUE, 1 DENSITY, 0–1 MOTION (GIFs, or visibly kinetic or blurred),
  1 MOOD, 1 IMAGERY. Only the words `npm run tag-board -- --sheets` prints.
- **categories**: 1–3, primary first, separated by ` · `, from HERO LAYOUT TYPE COLOUR IMAGERY
  ILLUSTRATION EFFECTS MOTION APP DATA NAV COMPONENTS EDITORIAL BRAND: what a designer would
  come to this card for. Movie posters are usually IMAGERY · TYPE; logos BRAND.

Check the file before handing it back: one line per thumbnail, every word from the lists.
Name any two cards that show the same picture: they are likely duplicates.

# Your library

## Where it lives

The library is a plain folder (`index.json`, `state.json`, `cards/`, `pictures/`). Keep it in a
private repo of its own, next to this one, and point Taste at it:

```bash
# .env (gitignored)
TASTE_LIBRARY=../my-taste/library
TASTE_PINTEREST=../my-taste/sources/pinterest.json   # optional, for Pinterest syncs
```

Or set `library` and `pinterest` in `taste.config.json`. Paths are absolute, or relative to
this repo. With neither, Taste uses `library/` here, which starts empty and is gitignored
(as are `sources/` and `export/`), and the pre-push hook refuses any push that carries them.
A folder that does not exist yet is created on the first save.

## Who owns what

- **You own** each card's `mine`: the why, tags, parts, categories (what a designer comes to
  it for) and star. You change them in the dashboard; no script overwrites them.
- **Scripts own** what they measure and propose: the profile, the tags and parts proposed by
  looking (`proposed.board`, `proposed.parts`, shown dashed until you keep or edit the card),
  the kind, the dates.
- **The source owns** the rest: a pin's title, link and original, or a live site's address.

Nothing is deleted. A card you drop or remove stays, marked `removed`, and its pin or site is
not added again.

## Data

- `library/index.json`: one line per card (id, kind, tags, parts, star, status).
- `library/cards/<id>.json`: the full record. Its `profile` has exactly the shape of one
  entry in Long Beard's `profiles.json`, so Long Beard reads it with no conversion.
- `library/pictures/`: pictures of cards that have no pin (live websites' captures).
- `schema/`: JSON Schemas for a card, a compact reference (what `find` returns), the
  dashboard's library file and an Export edits file.

Kinds: site, app, poster, print, packaging, object, type, illustration, brand. Motion is a
flag (`motion: true`), not a kind. A live website is a site with `source.site`.

Parts (`src/vocab.mjs`): hero, nav, menu, footer, index, article, product, pricing, about,
contact, gallery, form, cta, features, testimonial, onboarding, settings, dashboard, mobile.
Tagged by looking on web pages, sections and app screens, and only when someone looking for that
part would want the picture: a menu is one shown open, a nav a closed bar that is itself a design
idea. A card can hold a picture of a part (`source.states`: a crop of the page, or a frame of its
GIF), which leads when that part is searched.

Families (style groups) were dropped: tags and parts find references better. Libraries made
before that may carry a `figma` field on older cards, from when they were mirrored on a Figma
board; nothing reads it now.

## The scripts

`scripts/` holds `measure.mjs`, `capture.mjs`, `contact-sheet.mjs`, and `tag.mjs`'s two-layer
vocabulary with `parseTagLine` and `formatTagLine`, which read every tags line. They began as
copies of Long Beard's and are Taste's own now: Taste needs nothing from Long Beard. The export
follows Long Beard's references format; `test/check-refs.mjs` is a copy of its checker, to update
when that format changes.

## Updating the Pinterest export

Open the board on pinterest.com, paste `tools/pinterest-export.js` into the DevTools
console, and move the downloaded `pinterest.json` to your Pinterest file (`TASTE_PINTEREST`).

# longbeard-taste

Private. Keeps the Figma inspiration board (`Inspiration – Art Direction`) and a JSON
library of it in sync, so every reference is searchable by kind, family and tag, and the
board always shows what the library knows. Never published; nothing here goes into
Long Beard's public repo.

## One run

```bash
npm run sync
```

1. Reads the board (REST with `FIGMA_TOKEN`, or `--snapshot`, see CLAUDE.md) and
   `sources/pinterest.json`.
2. Finds what is new, changed (picture, your text), moved or removed since last time.
3. Fetches the originals it needs (`cache/`, gitignored), measures them with Long Beard's
   `measure.mjs`, and proposes a family for each new card (`families.mjs --assign`).
4. Writes `library/`.
5. Writes what the board still needs into `cache/outbox/` as `use_figma` batches:
   captions, hidden records, new cards in the Inbox, moves. An agent applies them
   (CLAUDE.md); the next run checks they landed.
6. Prints a short report, ending with what it did not check.

A second run with nothing new writes nothing and asks the board for nothing.

| Command | What it does |
| --- | --- |
| `npm run sync` | the run above |
| `npm run sync -- --place` | also moves Inbox cards into their proposed family's section (run without `--place` first: it lists the moves) |
| `npm run regroup` | re-sorts every Library card into families, as a proposal in `library/proposals/regroup.json` |
| `npm run regroup -- --apply` | takes the proposal; the next sync moves cards into their family sections |
| `npm run tag-board -- --sheets` / `npm run tag-board -- rows.tsv` | why, tags and categories in your board's dictionary, proposed by looking, for cards with none (new pins). They fill the card's lines when it is made; your tags line wins once it has words |
| `npm run tag -- --sheets` / `npm run tag -- tags.tsv` | Long Beard's own `tag.mjs` vocabulary, if you ever want it |
| `npm run verify` | a read-only `use_figma` script: is the board what the library says? |
| `npm run snapshot` | read the board through the Figma MCP when there is no token |
| `npm run fetch` | rebuild `cache/` on a new laptop |
| `npm test` | diffing, ownership, idempotency, resuming, throttling |

## Who owns what

- **Figma owns your decisions**: which section a card is in, and the `why`, `tags`, `cats`
  (★ and categories) and `meta` lines. The sync reads them and never writes them. A card
  in a family section (`F03 · Name`) belongs to that family, placed. Name a family by
  renaming its section; describe it in the section's subtitle.
- **The JSON owns what scripts measure**: the profile, proposed tags, kind, the family
  proposal and its confidence, the dates. On the board this shows only in each card's
  grey caption (the text node `taste`) and its hidden record (`taste/record`).
- **Pinterest owns the source**: pins, titles, links, originals.

New pins land in `00 · INBOX`. Families stay stable: new cards join the nearest family,
and a new family is proposed only when enough cards that fit none cluster together. A full
re-sort happens only through `npm run regroup`, over the Library and the Inbox: tag new
pins first (`npm run tag-board`), so they are sorted on what they look like, not on numbers alone.

## Data

- `library/index.json`: one line per card (id, kind, family, tags, star, status).
- `library/cards/<id>.json`: the full record. Its `profile` has exactly the shape of one
  entry in Long Beard's `profiles.json`, so Long Beard reads it with no conversion.
- `library/families.json`: each family's name, description, members and six typical cards.
- Cards deleted on the board stay, marked `removed`, and are not added back from their pin.

Kinds: site, app, poster, print, packaging, object, type, illustration, brand. Motion is a
flag (`motion: true`), not a kind.

## Setup

```bash
npm install          # also sets git hooks: pushes go only to this private repo
cp .env.example .env # FIGMA_TOKEN (file_content:read), optional LONGBEARD_DIR, CHROME_PATH
```

Long Beard's scripts come from the GitHub dependency, pinned to the `dealt-grid` commit
(PR #40's branch) that has `families.mjs --assign`. `LONGBEARD_DIR` overrides it with a
local checkout.

Figma REST limits, checked 2026-11-21 for a Full seat on Professional: 15/min for file
reads, 50/min for image fills. The sync spaces requests to 12 and 40, waits out a short
`Retry-After`, and on a long one stops; the sections it read are kept and the next run
continues from there.

## Updating the Pinterest export

Open the board on pinterest.com, paste `tools/pinterest-export.js` into the DevTools
console, and move the downloaded `pinterest.json` to `sources/pinterest.json`.

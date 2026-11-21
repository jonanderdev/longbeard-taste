# longbeard-taste

Private. Keeps the Figma inspiration board (`Inspiration – Art Direction`) and a JSON
library of it in sync, so every reference is searchable by kind, family and tag, and the
board always shows what the library knows. Never published; nothing here goes into
Long Beard's public repo.

## How you use it

1. **Pinterest**: when you have new pins, run `tools/pinterest-export.js` in the browser console on
   the board, and save the file as `sources/pinterest.json`.
2. **Figma**: edit whatever you like: tags, why, ★, categories, move a card to another family,
   rename a family's section, delete a card.
3. **In Claude Code, in this repo: `/taste-sync`.** It reads Figma and Pinterest, tags new pins by
   looking at them, measures them, proposes their families (and new families when enough new
   cards look alike), writes it all to Figma (new cards with pictures, captions, moves),
   checks the board, commits `library/`, and tells you what changed.

New pins whose family is clear go straight into it; the rest wait in `00 · INBOX` with their
proposed family in the caption, for you to move. A full re-sort of the families
(`npm run regroup`) and the one-off migration of your tags lines (`npm run migrate-tags`) only
run when you ask, after showing you what they would do.

### Under the hood (what /taste-sync runs; each also works alone)

| Command | What it does |
| --- | --- |
| `npm run sync` | read the board and the export, diff, measure, propose families, write `library/` and the outbox. Plain Node, no agent needed |
| `npm run tag-board` | contact sheets of untagged cards (`--sheets`), and merging the rows written from them |
| `npm run upload` | send new cards' pictures to the URLs `upload_assets` gave |
| `npm run verify` | a read-only check that the board is what the library says |
| `npm run regroup` | a full re-sort, as a proposal; `-- --apply` takes it |
| `npm run migrate-tags` | the one-off rewrite of your tags lines into Long Beard's vocabulary |
| `npm run export` | a slice of the library as a folder to drop in a Long Beard project: `profiles.json` (measures, tags, why), `families.json` (your families) and `board.md` (the moodboard, grouped by your families); `-- --urls` points shots at the pins' originals on i.pinimg.com instead of copying pictures, so it needs no `cache/` |
| `npm run fetch` / `snapshot` / `tag` / `test` | rebuild the cache; read Figma through the MCP; Long Beard's tag.mjs; tests |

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
- `export/`: the whole Library for a Long Beard project (`npm run export -- --out export --urls`): copy the folder into the project's `.longbeard/design/moodboard/`, then `moodboard.mjs board.md --out moodboard.html`. Re-run the export after a sync to refresh it.
- Cards deleted on the board stay, marked `removed`, and are not added back from their pin.

Kinds: site, app, poster, print, packaging, object, type, illustration, brand. Motion is a
flag (`motion: true`), not a kind.

## Setup

```bash
npm install          # also sets git hooks: pushes go only to this private repo
cp .env.example .env # FIGMA_TOKEN (file_content:read), optional LONGBEARD_DIR, CHROME_PATH
```

Long Beard's scripts come from the GitHub dependency, which follows Long Beard's `main`:
`families.mjs --assign`, and `tag.mjs`'s two-layer vocabulary with `parseTagLine` and
`formatTagLine`, which read and write every tags line. `package-lock.json` records the exact
commit, so `npm ci` installs the same one every time. To take a newer Long Beard, run
`npm update @jonandev/longbeard` and `npm test`, and commit the lockfile. `LONGBEARD_DIR` overrides it with a
local checkout.

Figma REST limits, checked 2026-11-21 for a Full seat on Professional: 15/min for file
reads, 50/min for image fills. The sync spaces requests to 12 and 40, waits out a short
`Retry-After`, and on a long one stops; the sections it read are kept and the next run
continues from there.

## Updating the Pinterest export

Open the board on pinterest.com, paste `tools/pinterest-export.js` into the DevTools
console, and move the downloaded `pinterest.json` to `sources/pinterest.json`.

# longbeard-taste

Private. Your reference library, as JSON, with a dashboard to browse, search, filter and tag
it, so every reference can be found by kind, format, family and tag in any project. Long Beard
reads it as it is. Nothing here goes into Long Beard's public repo.

## How you use it

1. **The dashboard.** On a laptop: `npm run dashboard`, then open http://localhost:4321. Edits
   (why, tags, what it is for, star, family, family names) are saved straight into `library/`;
   commit them when you like. In the cloud or on your phone: ask Claude to publish the
   dashboard. Edits you make there are kept in the page until you say "bring in my library
   edits", and then land in `library/` with a commit.
2. **New pins.** Run `tools/pinterest-export.js` in the browser console on your Pinterest
   board and save the file as `sources/pinterest.json`. Then `/taste-sync` in Claude Code: new
   pictures arrive in **New** in the dashboard, tagged by looking and with a proposed family,
   for you to keep or drop.
3. **Take a slice to a project.** Filter in the dashboard and **Export** (a `taste-library`
   JSON that any copy of the dashboard opens with **Open a file**), or `npm run export` for the
   folder Long Beard's moodboard reads.

Other libraries: list them in `taste.config.json` under `dashboard.libraries`
(`{ "Client A": "../client-a/library" }`) and switch between them in the dashboard.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dashboard` | serve the dashboard on this machine; `-- --library <dir>` for another library folder |
| `npm run dashboard -- --build <dir>` | the dashboard as a folder to publish as a private Claude page, pictures and GIFs included (GIFs as small MP4s when ffmpeg is installed) |
| `npm run dashboard -- --apply <path>` | bring in edits saved in the published page |
| `npm run sync` | new pins from the export into the library (New), fetched, measured, given a proposed family |
| `npm run tag-board` | contact sheets of untagged cards (`--sheets`), and merging the rows written from them |
| `npm run regroup` | a full re-sort of the families, as a proposal; `-- --apply` takes it (cards you placed stay) |
| `npm run name-families` | proposed names for unnamed families |
| `npm run export` | a slice of the library as a folder for a Long Beard project: `profiles.json`, `families.json`, `board.md`; `-- --urls` points pictures at the pins' originals |
| `npm run fetch` / `tag` / `test` | rebuild the picture cache; Long Beard's tag.mjs; tests |

## Who owns what

- **You own** each card's `mine`: the why, tags, categories (what a designer comes to it
  for), star, and the family you put it in, plus family names. You change them in the
  dashboard; no script overwrites them.
- **Scripts own** what they measure and propose: the profile, the tags proposed by looking
  (`proposed.board`, shown as dashed tags until you keep the card or edit them), the kind,
  the family proposal and its confidence, the dates.
- **Pinterest owns** the source: pins, titles, links, originals.

Nothing is deleted. A card you drop or remove stays, marked `removed`, and its pin is not
added again.

## Data

- `library/index.json`: one line per card (id, kind, family, tags, star, status).
- `library/cards/<id>.json`: the full record. Its `profile` has exactly the shape of one
  entry in Long Beard's `profiles.json`, so Long Beard reads it with no conversion.
- `library/families.json`: each family's name, description, members and six typical cards.
- `library/pictures/`: pictures of cards that have no pin.
- `export/`: the whole library for a Long Beard project (`npm run export -- --out export --urls`).

Kinds: site, app, poster, print, packaging, object, type, illustration, brand. Motion is a
flag (`motion: true`), not a kind.

Until 2026-11-28 the library was mirrored on a Figma board, which owned your lines. That board
is retired: it stays in Figma as an archive, and nothing reads or writes it. The `figma`
field kept on older cards records where each card was.

## Setup

```bash
npm install          # also sets git hooks: pushes go only to this private repo
cp .env.example .env # optional LONGBEARD_DIR, CHROME_PATH
```

Long Beard's scripts come from the GitHub dependency, which follows Long Beard's `main`:
`families.mjs --assign`, and `tag.mjs`'s two-layer vocabulary with `parseTagLine` and
`formatTagLine`, which read every tags line. `package-lock.json` records the exact commit, so
`npm ci` installs the same one every time. To take a newer Long Beard, run
`npm update @jonandev/longbeard` and `npm test`, and commit the lockfile. `LONGBEARD_DIR`
overrides it with a local checkout.

## Updating the Pinterest export

Open the board on pinterest.com, paste `tools/pinterest-export.js` into the DevTools
console, and move the downloaded `pinterest.json` to `sources/pinterest.json`.

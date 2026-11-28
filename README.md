# longbeard-taste

Private. Your own reference library, as JSON, with a dashboard to browse, search, filter and
tag it, so every reference can be found by kind, format, the parts it shows (hero, nav,
footer…) and tag in any project. Taste collects and tags references you choose; it does not
search the web. Long Beard reads its export. Nothing here goes into Long Beard's public repo.

## How you use it

1. **The dashboard.**
   - On a laptop: `npm run dashboard`, then open http://localhost:4321. Edits (why, tags,
     parts, what it is for, star, keep or drop) are saved straight into `library/`; commit them
     when you like.
   - Hosted (Netlify, or any static host): the page holds no library. Open your library file in
     it (`npm run dashboard -- --file taste-library.json` makes one). It stays in that browser,
     and so do your edits, until you **Export edits** and bring them in with
     `npm run dashboard -- --apply <file>`.
   - In a Claude cloud session or on your phone: ask Claude to publish the dashboard. Edits you
     make there are kept in the page until you say "bring in my library edits".
2. **New references.**
   - Pinterest: run `tools/pinterest-export.js` in the browser console on your board, save the
     file as `sources/pinterest.json`, then `/taste-sync` in Claude Code.
   - Live websites: **Add websites** in the dashboard (one address per line), or
     `npm run add -- <url> …`, or `npm run add -- --from urls.txt` for a list (a why after a tab).
     Each site is captured full page and becomes a card that opens the site.
   - New cards arrive tagged by looking (tags, parts, a why) for you to keep, fix or drop.
3. **Take a slice to a project.** Filter in the dashboard and **Export** (a `taste-library`
   file any copy of the dashboard opens), or `npm run export` for the folder Long Beard's
   moodboard reads.

Other libraries: list them in `taste.config.json` under `dashboard.libraries`
(`{ "Client A": "../client-a/library" }`) and switch between them in the dashboard.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dashboard` | serve the dashboard on this machine; `-- --library <dir>` for another library folder |
| `npm run dashboard -- --static <dir>` | the page alone, no library inside, to host anywhere (`netlify.toml` runs it) |
| `npm run dashboard -- --file <path>` | the library as one file for the hosted page (pictures by address, live sites' captures inside) |
| `npm run dashboard -- --build <dir>` | the dashboard as a folder to publish as a private Claude page, pictures and GIFs included (GIFs as small MP4s when ffmpeg is installed) |
| `npm run dashboard -- --apply <path>` | bring in edits from the Claude page's store or a hosted page's Export edits; websites to add are captured |
| `npm run add -- <url> …` | live websites into the library (`--from urls.txt` for a list, `--why "…"`) |
| `npm run sync` | new pins from the export into the library (New), fetched and measured |
| `npm run tag-board` | contact sheets of untagged cards (`--sheets`), and merging the rows written from them; `--parts` does the same for parts |
| `npm run taste -- <command>` | the agent interface as JSON: `info`, `vocabulary`, `find`, `get`, `to-tag`, `propose`, `add`, `edit`, `export` (`npm run find` is find) |
| `npm run mcp` | the same as an MCP server over stdio (`.mcp.json` registers it) |
| `npm run export` | a slice of the library as a folder for a Long Beard project: `profiles.json`, `board.md`; `--kind`, `--part`, `--tag`, `--star`; `--urls` points pictures at the pins' originals |
| `npm run fetch` / `tag` / `test` | rebuild the picture cache; Long Beard's tag.mjs; tests |

## For agents

Taste is made to be used by agents first; the dashboard is for you to curate. Three ways in,
the same calls (`src/api.mjs`, typed in `src/api.d.ts`; files on disk in `schema/`):

- **MCP server**, local, over stdio: `npm run mcp`. `.mcp.json` registers it, so Claude Code
  opened on this repo (on your laptop or in a cloud session) has the `taste_*` tools: `info`,
  `vocabulary`, `find`, `get` (with the picture), `to_tag` (pictures waiting to be looked at),
  `propose` (tags and parts seen, as a proposal), `add` (live websites), `edit`, `export`.
  Elsewhere: `claude mcp add taste -- node /path/to/bin/mcp.mjs`, or command `node`, args
  `["/path/to/bin/mcp.mjs", "--library", "/path/to/library"]` in any MCP client.
- **CLI**, JSON out: `npm run -s taste -- find --part nav --q "serif"`, `get <id>`, `to-tag`,
  `propose`, `add`, `edit`, `export`; `npm run -s find -- …` for short.
- **Code**: `import { open } from "./src/api.mjs"` for questions over the whole library.

The `taste` skill (`.claude/skills/taste`) tells an agent how to use them; `taste-sync` keeps
the library up to date. Cloud agents work on a clone of the repo and commit what they change,
so your laptop, the dashboard and every agent share one library through git.

## Hosting the dashboard on Netlify

New site from this repo; `netlify.toml` sets the build (`node bin/dashboard.mjs --static dist`)
and the folder (`dist`). The page it publishes has no references in it: anyone who opens the
address sees an empty dashboard until they open their own library file.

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

Parts (`src/vocab.mjs`): hero, nav, footer, index, article, product, pricing, about, contact,
gallery, form, cta, features, testimonial, onboarding, settings, dashboard, mobile. Tagged by
looking on web pages, sections and app screens; a web hero shows a hero.

Families (style groups) were dropped on 2026-11-28: tags and parts find references better.
Until then the library was also mirrored on a Figma board; that board is retired and stays in
Figma as an archive. The `figma` field on older cards records where each card was.

## Before this repo goes public

`library/`, `export/`, `sources/` and the git history hold your references. The app (`app/`,
`bin/`, `src/`) names none of them. To publish the app, move the library to a private repo of
its own and start the public one from a fresh history.

## Setup

```bash
npm install          # also sets git hooks: pushes go only to this private repo
cp .env.example .env # optional LONGBEARD_DIR, CHROME_PATH
```

Long Beard's scripts come from the GitHub dependency, which follows Long Beard's `main`:
`measure.mjs`, `capture.mjs`, `contact-sheet.mjs`, and `tag.mjs`'s two-layer vocabulary with
`parseTagLine` and `formatTagLine`, which read every tags line. `package-lock.json` records the
exact commit, so `npm ci` installs the same one every time. To take a newer Long Beard, run
`npm update @jonandev/longbeard` and `npm test`, and commit the lockfile. `LONGBEARD_DIR`
overrides it with a local checkout.

## Updating the Pinterest export

Open the board on pinterest.com, paste `tools/pinterest-export.js` into the DevTools
console, and move the downloaded `pinterest.json` to `sources/pinterest.json`.

<div align="center">
  <img src="logo.png" alt="Long Beard" width="350">
  <h1>Taste</h1>
  <p><strong>Your references, tagged the way a designer would.</strong></p>
</div>

A beard like this collects references for years: pins, screenshots, a folder called
`inspo-final-2`. Taste keeps yours in one library you can search by what a page shows (a hero,
a nav, a footer), how it is laid out and why you kept it, and hands the right ones to your agent.

It collects and tags the references you choose; it does not search the web. Long Beard reads its
export. This repo is the app and ships with no library: yours lives in a folder of its own, best
kept in a private repo (see [Where your library lives](#where-your-library-lives)).

## How you use it

1. **The dashboard.**
   - On a laptop: `npm run dashboard`, then open http://localhost:4321. Edits (why, tags,
     parts, what it is for, star, keep or drop) are saved straight into your library folder;
     commit them there when you like.
   - Hosted (Netlify, or any static host): the page holds no library. Open your library file in
     it (`npm run dashboard -- --file taste-library.json` makes one). It stays in that browser,
     and so do your edits, until you **Export edits** and bring them in with
     `npm run dashboard -- --apply <file>`.
   - In a Claude cloud session or on your phone: ask Claude to publish the dashboard. Edits you
     make there are kept in the page until you say "bring in my library edits".
2. **New references.**
   - Pinterest: run `tools/pinterest-export.js` in the browser console on your board, save the
     file as your Pinterest file (`TASTE_PINTEREST`, default `sources/pinterest.json`), then `/taste-sync` in Claude Code.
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
the library up to date. Cloud agents work on a clone of your library repo beside this one and
commit what they change there, so your laptop, the dashboard and every agent share one library
through git.

## Hosting the dashboard on Netlify

New site from this repo; `netlify.toml` sets the build (`node bin/dashboard.mjs --static dist`)
and the folder (`dist`). The page it publishes has no references in it: anyone who opens the
address sees an empty dashboard until they open their own library file.

**Your library on every device.** Build the site from your library repo instead, with this app
fetched at build time at a release tag (`git clone --depth 1 --branch vX.Y.Z …`; see
[CHANGELOG.md](CHANGELOG.md)), and set two environment variables in Netlify: `TASTE_LIBRARY` (the
library folder) and `TASTE_PATH` (a secret of 16 or more letters, digits, `-` or `_`). The build
then also writes your library at `/<TASTE_PATH>/` (Netlify serves it lowercased), rebuilt on every
push. The front page stays empty, and the site asks search engines not to index it. Edits you
make there are kept in that browser at once; **Export edits** and bring them in with
`npm run dashboard -- --apply <file>`, and once the rebuilt library holds them the page clears
them by itself.

## Who owns what

- **You own** each card's `mine`: the why, tags, parts, categories (what a designer comes to
  it for) and star. You change them in the dashboard; no script overwrites them.
- **Scripts own** what they measure and propose: the profile, the tags and parts proposed by
  looking (`proposed.board`, `proposed.parts`, shown dashed until you keep or edit the card),
  the kind, the dates.
- **The source owns** the rest: a pin's title, link and original, or a live site's address.

Nothing is deleted. A card you drop or remove stays, marked `removed`, and its pin or site is
not added again.

## Where your library lives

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

Families (style groups) were dropped: tags and parts find references better. Libraries made
before that may carry a `figma` field on older cards, from when they were mirrored on a Figma
board; nothing reads it now.

## Setup

```bash
npm install          # also sets git hooks: a push carrying library data is refused
cp .env.example .env # TASTE_LIBRARY, and optional TASTE_PINTEREST, LONGBEARD_DIR, CHROME_PATH
```

Long Beard's scripts come from the GitHub dependency, which follows Long Beard's `main`:
`measure.mjs`, `capture.mjs`, `contact-sheet.mjs`, and `tag.mjs`'s two-layer vocabulary with
`parseTagLine` and `formatTagLine`, which read every tags line. `package-lock.json` records the
exact commit, so `npm ci` installs the same one every time. To take a newer Long Beard, run
`npm update @jonandev/longbeard` and `npm test`, and commit the lockfile. `LONGBEARD_DIR`
overrides it with a local checkout.

## Updating the Pinterest export

Open the board on pinterest.com, paste `tools/pinterest-export.js` into the DevTools
console, and move the downloaded `pinterest.json` to your Pinterest file (`TASTE_PINTEREST`).

## License

MIT, like Long Beard. See [LICENSE](LICENSE).

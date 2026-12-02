# For agents

Taste is made to be used by agents first; the dashboard is for you to curate. Three ways in,
the same calls (`src/api.mjs`, typed in `src/api.d.ts`; files on disk in `schema/`):

- **MCP server**, local, over stdio: `npm run mcp`. By default it serves three tools, for an
  agent building something: `taste_find` (what is wanted in plain words, `ask`, and what the
  project is, `context`, plus filters), `taste_get` (one reference to build from: its why and
  parts, how it works as measured values, from a live page its fonts, type sizes and motion,
  and its picture, or a clip's frames in order) and `taste_similar` (more like one). The agent shows you the options and you
  pick. With `--curate` it also serves the curation tools: `info`, `vocabulary`, `to_tag`
  (pictures waiting to be looked at), `look`, `propose` (tags and parts seen, as a proposal),
  `add` (live websites), `edit`, `inbox`, `export`. `.mcp.json` registers it with `--curate`, so
  Claude Code opened on this repo has every tool.
  In another project: `claude mcp add taste -- node /path/to/bin/mcp.mjs --library /path/to/library`
  (add `--curate` for every tool), or command `node`, args `["/path/to/bin/mcp.mjs", "--library",
  "/path/to/library"]` in any MCP client.
- **Hosted MCP**, over HTTP: a site built from your library repo can serve the read tools at
  `/<TASTE_PATH>/mcp`, for Claude on the web or the app, cloud sessions and any MCP client
  ([hosting](hosting.md)).
- **CLI**, JSON out: `npm run -s taste -- find --part nav --q "serif"`, `get <id>`, `to-tag`,
  `propose`, `add`, `edit`, `export`; `npm run -s find -- …` for short.
- **Code**: `import { open } from "./src/api.mjs"` for questions over the whole library.

The `taste` skill (`.claude/skills/taste`) tells an agent how to use them; `taste-sync` keeps
the library up to date; `taste-search` finds new references on galleries and puts them in To review. Cloud agents work on a clone of your library repo beside this one and
commit what they change there, so your laptop, the dashboard and every agent share one library
through git.

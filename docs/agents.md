# For agents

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
the library up to date; `taste-search` finds new references on galleries and puts them in To review. Cloud agents work on a clone of your library repo beside this one and
commit what they change there, so your laptop, the dashboard and every agent share one library
through git.

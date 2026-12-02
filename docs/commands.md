# Commands

| Command | What it does |
| --- | --- |
| `npm run dashboard` | serve the dashboard on this machine; `-- --library <dir>` for another library folder |
| `npm run dashboard -- --static <dir>` | the page alone, no library inside, to host anywhere (`netlify.toml` runs it) |
| `npm run dashboard -- --file <path>` | the library as one file for the hosted page (pictures by address, live sites' captures inside) |
| `npm run dashboard -- --build <dir>` | the dashboard as a folder to publish as a private Claude page, pictures, GIFs and cards' own clips (library/motion/) included (GIFs as small MP4s when ffmpeg is installed) |
| `npm run dashboard -- --apply <path>` | bring in edits from the Claude page's store or a hosted page's Export edits; websites to add are captured |
| `npm run add -- <url> …` | live websites into the library (`--from urls.txt` for a list, `--why "…"`) |
| `npm run sync` | new pins from the export into the library (New), fetched and measured |
| `npm run tag-board` | contact sheets of untagged cards (`--sheets`), and merging the rows written from them; `--parts` does the same for parts |
| `npm run taste -- <command>` | the agent interface as JSON: `info`, `vocabulary`, `find` (`--ask` plain words, `--context` the project), `get`, `similar`, `to-tag`, `propose`, `add`, `edit`, `export` (`npm run find` is find) |
| `npm run mcp` | the same as an MCP server over stdio: find, get and similar; `--curate` for every tool (`.mcp.json` registers it so) |
| `npm run export` | a slice of the library as a folder for a Long Beard project: `profiles.json`, `board.md`; `--kind`, `--part`, `--tag`, `--star`; `--urls` points pictures at the pins' originals |
| `npm run fetch` / `tag` / `test` | rebuild the picture cache; Long Beard's tag.mjs; tests |

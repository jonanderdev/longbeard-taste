# longbeard-taste: notes for agents

Private repo. Never push anywhere but `jonanderdev/longbeard-taste-library` (a pre-push hook
enforces it).

The library JSON in `library/` is the only place the references live. The user edits it in
the dashboard (`app/`, served by `npm run dashboard`). The old Figma board
(`FIGMA_FILE_KEY`) is retired as of 2026-11-28: nothing reads or writes it; it stays
in Figma as an archive. Never write to it.

Keep the app's code (`app/`, `bin/`, `src/`) free of the user's data: no reference, author,
source or link named in code, so the app can go public one day without the library.

## In a cloud session

Chrome runs as root, so point `CHROME_PATH` at a wrapper that adds `--no-sandbox` (for
measuring). Pinterest's CDN (i.pinimg.com) needs the project's "Default" environment (open
network).

Taste collects and tags the user's own references. It does not search the web: lists of URLs
come from the user (or a search they run elsewhere) and go in with `npm run add -- --from`.

## Using the library

The agent interface is `src/api.mjs` (typed in `src/api.d.ts`), served as the `taste_*` MCP
tools (`bin/mcp.mjs`, registered in `.mcp.json`) and as JSON on the command line
(`npm run -s taste -- <command>`). The `taste` skill says how to find, look, add, propose and
export. Keep the three in step: a new capability goes into the API first.

## A sync, end to end

Follow `.claude/skills/taste-sync/SKILL.md`: bring in edits saved in the published dashboard or
a hosted page's Export edits (`npm run dashboard -- --apply`), `npm run sync` for new pins,
`npm run add` for websites, tag the untagged and the parts one card at a time (`npm run -s taste -- to-tag`, `look`, `propose`),
rebuild and republish the dashboard (`npm run dashboard -- --build`), `npm test`, commit
`library/`.

## Rules

- Only the user changes their why, tags, parts, categories and star, in the dashboard. Scripts
  propose (`proposed.*`) and measure (`profile`), never overwrite `mine`.
- Nothing is deleted: a dropped or removed card stays, `status: "removed"`, and its pin is not
  added again.
- No families: they were dropped on 2026-11-28. Find references by kind, format, parts and tags.

## Tagging new pins

New pins arrive with no tags. Tag one card at a time, never from contact sheets: `npm run -s
taste -- to-tag` lists the ids and the owner's own cards as examples; `npm run -s taste -- look
<id>` gives the picture at full size, a long page in slices; propose rows with `npm run -s taste
-- propose --what tags` (why, tags, categories, layout, type, move), and `--what look` for parts
and the fixed fields of cards already tagged. The brief is `.claude/skills/taste-sync/tagging.md`,
the words Long Beard's two-layer vocabulary.

## Trying a change safely

`TASTE_CONFIG=taste.test.config.json` points everything at `cache/test/library` and
`cache/test/`. Or `npm run dashboard -- --library <a copy of library/>`.

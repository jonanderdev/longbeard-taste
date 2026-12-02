# longbeard-taste: notes for agents

This repo is the app only, and it is public. It holds no library: a user's library lives in
its own folder, usually a private repo of theirs, named by `TASTE_LIBRARY` (in `.env`) or
`library` in `taste.config.json`. With neither, the app uses an empty `library/` here, which
is gitignored, and a pre-push hook refuses any push that carries library data.

The library JSON is the only place the references live. The user edits it in the dashboard
(`app/`, served by `npm run dashboard`).

Keep everything committed here free of anyone's data: no reference, author, source or link
named in code, docs, tests or commit messages. Test fixtures use made-up names and
`example` addresses.

## In a cloud session

Chrome runs as root, so point `CHROME_PATH` at a wrapper that adds `--no-sandbox` (for
measuring). Pinterest's CDN (i.pinimg.com) needs the project's "Default" environment (open
network).

Taste collects and tags the user's own references. It searches only when asked, with the
`taste-search` skill: finds go to To review (`taste_inbox`), never into the library, until the user
likes them. The one exception is the daily run the user asked for: new sites with a public signal
(award, jury score, likes), or a curated gallery's pick that clearly matches their starred cards, go in as Agent picked (`taste pick`), marked, each
one click to keep or remove. Lists of URLs from the user go in with `npm run add -- --from`. The public galleries
named in `taste-search/sources.md` are not anyone's data; a user's own finds and picks are.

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
the library folder in its own repo (never in this one).

## Rules

- Only the user changes their why, tags, parts, categories and star, in the dashboard. An Agent
  picked card has no `mine` until they keep it. Scripts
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
`cache/test/` (it ignores `TASTE_LIBRARY`). Or `npm run dashboard -- --library <a copy of your library>`.

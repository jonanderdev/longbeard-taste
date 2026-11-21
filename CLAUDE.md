# longbeard-taste: notes for agents

Private repo. Never push anywhere but `jonanderdev/longbeard-taste` (a pre-push hook
enforces it). Never print or commit `FIGMA_TOKEN`. Board: file `FIGMA_FILE_KEY`.

## In a cloud session

Node's fetch ignores the proxy there: run REST commands with `NODE_USE_ENV_PROXY=1` and
`FIGMA_TOKEN=proxy-injected` (the proxy injects the real token for api.figma.com). Chrome runs
as root, so point `CHROME_PATH` at a wrapper that adds `--no-sandbox`.

## A sync, end to end

1. `npm run sync` (add `--place` only when the user asked for it, after showing the dry run).
   Without a working token: read with the MCP (below), then `npm run sync -- --snapshot`.
2. Apply `cache/outbox/batch-*.js` in order with `use_figma` (load the figma-use skill
   first). Pass each file's content as `code`, unchanged. Each returns
   `{ done, same, made, moved, failed }`; any `failed` entry is reported to the user, never
   worked around.
3. Pictures for new cards: `cache/outbox/manifest.json` lists `uploads` (image node id →
   file). Call `upload_assets` with `nodeIds` in that order, save its answer as
   `cache/upload-urls.json`, then `npm run upload`.
4. `npm run sync` again (or `npm run verify` and run the printed script): it should
   report nothing still needed. That is the check that the batches landed.

## Rules the batches already follow (do not write other ops by hand)

- Only the text node named `taste` and the shared plugin data `taste/record` are written
  on existing cards. Never the `why`, `tags`, `cats`, `meta` or `gif-link` lines. (The one
  exception was the owner-approved, one-off `npm run migrate-tags` of 2026-11-21: every tags
  line is now in Long Beard's vocabulary, read with its parseTagLine.)
- Nothing is deleted. Cards move only out of the Inbox or a family section, except moves
  marked by an approved `npm run regroup -- --apply`.
- New sections copy the board's own layout (content > header + masonry > 6 columns).

## Tagging new pins

New pins arrive with no tags. `npm run tag-board -- --sheets` makes contact sheets of them;
look at each picture and write `id<TAB>why<TAB>tags<TAB>categories` rows, the tags in Long
Beard's two-layer vocabulary (`.claude/skills/taste-sync/tagging.md`, and the README frame on the
board), matching the owner's style in existing cards, then
`npm run tag-board -- rows.tsv`. Do this before `npm run regroup`.

## Reading through the MCP (no token)

`node bin/snapshot.mjs --page Library --offset 0 --limit 50` prints a read-only script.
Run it with `use_figma`, save the returned JSON as `cache/snapshot/Library-000.json`,
and repeat with the next offset while `more` is true.
The sync refuses an incomplete snapshot, because missing cards would read as deleted.

## First time on the real board

Test first: `TASTE_CONFIG=taste.test.config.json` points everything at the
`Taste test` page, `cache/test/library` and `cache/test/`. Then the real run: `npm run sync`,
apply, `npm run regroup`, show the user the proposal, `npm run regroup -- --apply` only on their yes.

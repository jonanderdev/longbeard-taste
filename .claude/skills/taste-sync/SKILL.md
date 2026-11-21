---
name: taste-sync
description: Bring the Figma inspiration board and the JSON library fully up to date in one go. Reads Figma and the Pinterest export, tags new pins by looking at them, measures, proposes families (making new ones when enough new cards cluster), writes everything to Figma (cards, pictures, captions, moves), verifies, commits library/. Use when the user says sync, update the board, I exported new pins, I changed things in Figma, or runs /taste-sync.
---

# /taste-sync

The user's only jobs: export from Pinterest into `sources/pinterest.json` (when they have new
pins) and edit in Figma. You do everything else, in this order, and stop only for the
decisions listed under "Ask first". Read CLAUDE.md for the rules the batches follow.

In a cloud session prefix REST commands with `NODE_USE_ENV_PROXY=1 FIGMA_TOKEN=proxy-injected`
and set `CHROME_PATH` to a wrapper that adds `--no-sandbox` (CLAUDE.md). On a laptop, `.env`
has the token.

## 1. Read and diff
`npm run sync`. Read the report. If it stopped on a rate limit, wait the time it gives and
run it again (it resumes). If there is no working token, read with the MCP (CLAUDE.md) and use
`npm run sync -- --snapshot`.

## 2. Tag what is untagged
If the report says `untagged N`: `npm run tag-board -- --sheets`. Look at the sheets in
`cache/tag-board/sheets/` (16 a sheet) and write one row per card into
`cache/tag-board/rows.tsv`, following [tagging.md](tagging.md). Over 4 sheets: split them
across parallel agents, one output file each, and give each agent tagging.md as its brief;
then concatenate. Then `npm run tag-board -- cache/tag-board/rows.tsv` (it refuses any word
not in the dictionary: fix and rerun) and `npm run sync` again, so the new tags count
in the families.

## 3. Write to Figma
Apply `cache/outbox/batch-*.js` with `use_figma` (load the figma-use skill first): each
file's content as `code`, unchanged, in order within a page. Different pages can run in
parallel (one agent per page for many batches); one page's batches never in parallel.
Report every `failed` entry; never work around one with your own script.

Then the pictures: `cache/outbox/manifest.json` → `uploads`. Call `upload_assets` with
`nodeIds` (at most 60 per call, in the manifest's order), save each answer into
`cache/upload-urls.json` (an array of the answers), and run `npm run upload`.

## 4. Check
`npm run sync` again. It must say `the board is up to date: nothing to write`. If not, apply
the new outbox once more (step 3); if a second pass still leaves work, stop and report it.

## 5. Save
Commit `library/` (and anything else the run changed in the repo) with a message saying what
changed (added, moved, new families) and push to this repo's branch. Never anywhere else.

## 6. Report to the user
In a few lines: what was added, changed, moved or removed; new families (they are named
`F12 · unnamed` until the user renames the section); cards waiting in the Inbox (their
family was not sure enough) with their proposed family; duplicates noticed while tagging;
and, last, what you did not check.

## Ask first (never on your own)
- `npm run regroup -- --apply` (a full re-sort): run `npm run regroup`, show the families'
  typical cards as contact sheets, and apply only on the user's yes.
- `npm run migrate-tags -- --apply` (rewrites the user's tags lines): only when asked.
- Deleting anything, or moving a card the user placed.

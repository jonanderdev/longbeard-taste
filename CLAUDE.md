# longbeard-taste: notes for agents

Private repo. Never push anywhere but `jonanderdev/longbeard-taste` (a pre-push hook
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

## A sync, end to end

Follow `.claude/skills/taste-sync/SKILL.md`: bring in edits saved in the published dashboard
(`npm run dashboard -- --apply`), `npm run sync` for new pins, tag the untagged by eye
(`npm run tag-board`), rebuild and republish the dashboard (`npm run dashboard -- --build`),
`npm test`, commit `library/`.

## Rules

- Only the user changes their why, tags, categories, star and family, in the dashboard. Scripts
  propose (`proposed.*`, a proposed family) and measure (`profile`), never overwrite `mine`.
- Nothing is deleted: a dropped or removed card stays, `status: "removed"`, and its pin is not
  added again.
- A full re-sort (`npm run regroup -- --apply`) only on the user's yes; cards they placed stay.

## Tagging new pins

New pins arrive with no tags. `npm run tag-board -- --sheets` makes contact sheets of them;
look at each picture and write `id<TAB>why<TAB>tags<TAB>categories` rows, the tags in Long
Beard's two-layer vocabulary (`.claude/skills/taste-sync/tagging.md`), matching the owner's
style in existing cards, then `npm run tag-board -- rows.tsv`. Do this before `npm run regroup`.

## Trying a change safely

`TASTE_CONFIG=taste.test.config.json` points everything at `cache/test/library` and
`cache/test/`. Or `npm run dashboard -- --library <a copy of library/>`.

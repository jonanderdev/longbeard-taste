---
name: taste-search
description: Search design galleries for new references and put the best into the owner's To review, so they grow their own library. Use when they ask to find, search or look for references ("find me footer references", "search for bakery sites", "new posters like my starred ones"), when the library is thin on what a project needs, or on a weekly run.
---

# Taste search

Finds references on public galleries and proposes them. It never likes or adds one: the owner
does, in the dashboard's To review. What they keep goes into their library, not only the project
it was searched for.

Use the `taste_*` MCP tools when they are loaded, else the CLI (`npm run -s taste -- <command>`):
the same calls, as in the `taste` skill. Read that skill first.

1. **Know what they like.** Read their own cards on what is asked: `taste_find` with the kind or
   part asked for and `star`, then the newest (`sort: new`). Look at about a dozen at full size
   (`taste_look`). Write in a few lines what they share: type, layout, colour, mood, and what
   they keep coming back for. On a weekly run with no ask, do the same across their starred and
   newest cards.
2. **Search where it fits.** [sources.md](sources.md) says which gallery has what (live sites,
   apps, a footer, a call to action, posters, type in use), how to read its cards, its quality
   floor, and which sites refuse scripts. A site that refuses scripts is never worked around.
   Dribbble: `node scripts/dribbble-cards.mjs "<listing url>" --candidates`. Prefer real, live
   work from the last few months.
3. **Look at every candidate before keeping it.** Open it full size. Keep the 10 to 30 that fit
   what they like best, plus a few deliberate stretches they don't have yet (their why starts
   with "stretch:"). Drop templates, marketplace mockups, AI-generated work and anything generic.
   A weak search means fewer finds, not a lower bar.
4. **Propose them.** Each find: `link`, `thumb`, `site` when there is a live one, `title`,
   `from` (the gallery), `kind`, `part`, and a one-line `why` in their words: the move, not
   praise. Send them with `taste_inbox` (or write `found.json` and run `npm run -s taste -- inbox
   found.json`), with `project` set to what it was for (`weekly-<date>` on a weekly run). It skips
   what the library has, including what they said no to.
5. **Commit the library** in its own repo, as the `taste` skill says, then report in five lines:
   how many found, how many went to To review, the three strongest with links, which sources gave
   nothing, and what could not be reached.

Never like, add or tag a find for them, and never search their private pages or sign in anywhere.

---
name: taste-search
description: Search design galleries for new references and put the best into the owner's To review, so they grow their own library; on the daily run, put the best rated new sites straight in as Agent picked. Use when they ask to find, search or look for references ("find me footer references", "search for bakery sites", "new posters like my starred ones"), when the library is thin on what a project needs, or on the daily run.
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
   Prefer real, live work from the last few months.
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

Never like, add or tag a find for them outside the daily run below, and never search their private
pages or sign in anywhere.

## The daily run

The owner said yes (2026-12-02) to one exception: new sites that a jury or an audience has
already rated, and that fit their taste, go straight into the library as **Agent picked**, marked,
never starred, each one click to keep or remove. Everything else still waits in To review. The
run asks them nothing and reports with pictures, never a list of links.

1. **Know what they like**, as in step 1, from their starred and newest cards. Look at about a
   dozen at full size and write the taste note in a few lines.
2. **Collect.** `npm run -s collect -- --out candidates.json`. It reads only the feeds, sitemaps
   and public social feeds in [feeds.json](feeds.json) and the owner's `follow.json` (in their
   library folder: Bluesky handles, studio feeds), keeps work from the last few days, and leaves
   out what the library has (removed included) and what earlier runs screened. Each candidate
   has its `signal` (an award, a jury score, likes) and `strong` when the signal is public.
3. **Find the live site** where the source does not give it (`site` missing): the item's title and
   studio say where; open your guess and keep it only when it is that work. Never through an
   archive or a reader service.
4. **Look at every candidate**, its live site captured or its picture, at full size, against the
   taste note. Drop templates, AI-made work, a dead, parked or gated site, a component demo that
   is not a site, and work older than about 90 days.
5. **Decide.** Agent picked, at most 10 a day, the strongest first: a public signal (award, top
   score, many likes, or featured by two sources) and it fits; or an editor's pick on a curated
   gallery that clearly matches their starred cards (the owner said yes to these on 2026-12-02).
   A loose fit: To review. Neither: dropped. A weak day means fewer picks, never a lower bar.
   A part gallery's find (it carries `part`: footer, hero; a 404 page) is judged by that part,
   not the whole page, and keeps the part on its row.
6. **Pick.** Write `picks.json` (`[{ site, link, from, signal, title, why, states }]`; the why is
   the move in their words, not praise; `menu` is the menu button's CSS when you saw it) and run
   `npm run -s taste -- pick picks.json --run daily-<date>`. Each pick is captured full page and
   measured. Capture only what is interesting about it, never everything: `states` lists what you
   saw worth keeping, from `menu` (always ask for it: the menu hides behind its button, so it is
   seen only once captured; keep it, with the part `menu`, when it is itself a design), `entry` (the page may animate
   as it arrives: it is recorded 10 frames a second and kept only when it really moves, cut where
   it stops), `scroll` (motion on scroll) and `phone` (when the page changes on a phone); most
   picks need one or none, since the part crops carry the rest. Look at each state you kept: a
   cookie notice, a popup or a blur in it means it is wrong, so drop it. Then tag each one
   by looking (`to-tag`, `look`, `propose --what tags`, then `--what look` for parts): proposals,
   never their lines. Then cut the parts each page is good at, so its card leads with them and not
   the whole scroll: from `look <id>` (each slice gives its top, in percent of the page), pick 1 to
   4 parts that are worth keeping (a hero, a gallery, a post, a footer; never every part), and run
   `npm run -s taste -- crops crops.json` with `[{ id, part, top, bottom }]`. One card per site,
   whatever its parts. Look at each crop: it should hold that part whole and little else. The rest: `taste inbox review.json --project daily-<date>`, then propose
   tags for each of them too, from the full-size look you made when deciding (`propose --what
   tags`), so the PR shows under every picture why it was found and what it is.
7. **Remember what was screened**: `npm run -s taste -- screened candidates.json`.
8. **Report with pictures.** `npm run -s taste -- report --run daily-<date> --dir
   <library>/reports/daily-<date> --html report.html`. Commit the library (reports included) on a
   branch, then make the PR's Markdown with `--md pr.md --base
   https://github.com/<owner>/<library repo>/raw/<commit>/library/reports/daily-<date>` and open the
   PR with it. GitHub's phone app doesn't show a private repo's pictures, so put a link to the
   published page above the grid.
   Publish `report.html` as a page and lead the reply with it.

Their keeps and removals are the feedback: a source whose picks they keep removing gets fewer
slots next time. Count them (`find --picked`, and `status: removed` cards with `source.picked`),
never add a rule for one run.

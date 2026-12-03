<div align="center">
  <img src="logo.svg" alt="Long Beard" width="150" height="300">
  <h1>Longberd Taste</h1>
  <p><strong>Your references, tagged the way a designer would.</strong></p>
</div>

A beard like this collects references for years: pins, screenshots, a folder called
`inspo-final-2`. Taste keeps yours in one library you can search by what a page shows (a hero,
an open menu, a footer), how it is laid out and why you kept it, and hands the right ones to your agent.

It collects and tags the references you choose. When you want new ones, `taste-search` looks on
design galleries and puts the best in your To review, so what you keep from a search for one
project stays in your library for good. Long Beard reads its export. This repo is the app and ships with no library: yours lives in a folder of its own, best
kept in a private repo (see [docs/library.md](docs/library.md)).

![The Taste dashboard: filters on the left, part chips on top, a grid of tagged references](docs/screenshot.jpg)

## Start

```bash
npm install          # also sets git hooks: a push carrying library data is refused
cp .env.example .env # set TASTE_LIBRARY to your library folder
npm run dashboard    # then open http://localhost:4321
```

## Use it

- **Curate** in the dashboard: your references as a wall of pictures at their own shape. Find
  by kind and part in the filter row (More filters has the rest, and pins any of them to the
  row), or search by part, tag or why. Open a card for its own page: fix its why, tags and parts,
  star, keep or drop. Select several (the circle on a picture; a long press on a phone) to
  star, tag, keep or remove them together. On your laptop, changes wait in the save bar until
  you Save them into your library folder.
- **Add references**: **Add websites** in the dashboard (in the ··· menu on a phone), or `npm run add -- <url>`. Pinterest
  boards come in with `/taste-sync` in Claude Code.
- **Find new ones**: ask your agent ("find me footer references"). The `taste-search` skill reads
  what you like, searches galleries, looks at each find and puts it in To review. You like or no
  each one there.
- **Get new ones daily**, if you want them: a scheduled run (`taste-search`, its daily run) reads
  award and gallery feeds, looks at each new site, and puts the best rated ones that fit your taste
  straight in as **Agent picked**, with the page on a phone, its menu open and a scroll clip. Keep
  or remove each one; the rest wait in To review.
- **Hand them to your agent**: select cards and **Copy for Claude**, or **Export** a slice.
  Long Beard reads the export.

## More

- [Commands](docs/commands.md): every script and flag
- [For agents](docs/agents.md): the MCP server, CLI and skills
- [Hosting](docs/hosting.md): Netlify, and your library on every device
- [Your library](docs/library.md): where it lives, who owns what, the data format
- [Contributing](CONTRIBUTING.md): releases and the CHANGELOG

## License

MIT, like Long Beard. See [LICENSE](LICENSE).

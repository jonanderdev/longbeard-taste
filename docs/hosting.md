# Hosting the dashboard

Three ways to open it:

- On a laptop: `npm run dashboard`, then open http://localhost:4321. Edits (why, tags,
  parts, what it is for, star, keep or drop) wait in the save bar at the bottom; **Save** writes
  them into your library folder, **Discard** drops them. Commit them there when you like.
- Hosted (Netlify, or any static host): the page holds no library. Open your library file in
  it (`npm run dashboard -- --file taste-library.json` makes one). It stays in that browser,
  and so do your edits, until you choose **Export edits** in the ··· menu and bring them in with
  `npm run dashboard -- --apply <file>`.
- In a Claude cloud session or on your phone: ask Claude to publish the dashboard. Edits you
  make there are kept in the page until you say "bring in my library edits".

## On Netlify

New site from this repo; `netlify.toml` sets the build (`node bin/dashboard.mjs --static dist`)
and the folder (`dist`). The page it publishes has no references in it: anyone who opens the
address sees an empty dashboard until they open their own library file.

**Your library on every device.** Build the site from your library repo instead, with this app
fetched at build time at a release tag (`git clone --depth 1 --branch vX.Y.Z …`; see
[CHANGELOG.md](../CHANGELOG.md)), and set two environment variables in Netlify: `TASTE_LIBRARY` (the
library folder) and `TASTE_PATH` (a secret of 16 or more letters, digits, `-` or `_`). The build
then also writes your library at `/<TASTE_PATH>/` (Netlify serves it lowercased), rebuilt on every
push. The front page stays empty, and the site asks search engines not to index it. Edits you
make there are kept in that browser at once; **Export edits** (in the ··· menu) and bring them in with
`npm run dashboard -- --apply <file>`, and once the rebuilt library holds them the page clears
them by itself.

## Your library for any agent (hosted MCP)

The same site can serve the read tools (`taste_find`, `taste_get`, `taste_similar`) over HTTP at
`/<TASTE_PATH>/mcp`, so an agent that is not on your laptop can browse your library and give you
options: Claude in the browser or the app, a cloud session, any MCP client. It reads the library
the site was built with, and changes nothing. The address is the key: anything else answers 404,
the site sends `noindex` and its `robots.txt` keeps crawlers out, but anyone who has the address
can read the library, so share it like a password. More than 300 requests a minute from one address are turned away
(429) before the function runs, so a flood costs nothing.

In the library repo's `netlify.toml`, point Netlify at the app's function and bundle the
library's cards and pictures with it (clips are too big, and are given as links to the site):

```toml
[functions]
  directory = ".taste-app/netlify/functions"
  node_bundler = "esbuild"
  included_files = ["library/cards/**", "library/pictures/**", "library/index.json", "library/state.json"]
```

Then connect it, with the address in lowercase:

- Claude Code: `claude mcp add --scope user --transport http taste https://<site>/<taste_path>/mcp`
- Claude (web, desktop, phone): Settings, Connectors, Add custom connector, with that address.
- Other clients: a remote (Streamable HTTP) MCP server at that address, no sign-in.

The site's MCP has no curation tools: tag, propose and edit with the local server (`npm run mcp --
--curate`) or in the dashboard.

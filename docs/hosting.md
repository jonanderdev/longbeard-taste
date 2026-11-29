# Hosting the dashboard

Three ways to open it:

- On a laptop: `npm run dashboard`, then open http://localhost:4321. Edits (why, tags,
  parts, what it is for, star, keep or drop) are saved straight into your library folder;
  commit them there when you like.
- Hosted (Netlify, or any static host): the page holds no library. Open your library file in
  it (`npm run dashboard -- --file taste-library.json` makes one). It stays in that browser,
  and so do your edits, until you **Export edits** and bring them in with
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
make there are kept in that browser at once; **Export edits** and bring them in with
`npm run dashboard -- --apply <file>`, and once the rebuilt library holds them the page clears
them by itself.

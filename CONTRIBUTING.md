# Contributing

## Releases

A release is one number in two places: `package.json` and the git tag `vX.Y.Z`. Its notes are the
matching section of `CHANGELOG.md`, and the GitHub release is that section, not a second writeup.
Taste is not published to npm.

`main` can move between tags. A site built from a library repo fetches the app at a tag, never
`main`, so a merge here does not change it until that repo moves to the new tag.

Change the number by hand, and only in the release commit. Other commits stack under `Unreleased`
in `CHANGELOG.md`. Ship a version when a hosted site or someone running Taste should take the
change. Do not add a bot that releases on every merge.

1. Write what changed under `## X.Y.Z — date` in `CHANGELOG.md`, including anything a person must
   do (a new setting, a moved file).
2. Set the same number in `package.json`.
3. Commit that, and merge it into `main`.
4. Start `.github/workflows/release.yml` on `main`: Actions, release, Run workflow (an agent can
   start it too). Pushing the tag `vX.Y.Z` starts it as well.
5. In the library repo, move the app tag in `netlify.toml` to `vX.Y.Z` and merge: that rebuilds
   the site on the new version.

The workflow checks that the tag (when one was pushed), `package.json` and a `CHANGELOG.md` section
agree and that the tag is new, runs `npm test`, and makes the GitHub release from that section,
which creates the tag. It stops at the first of those that fails. Never release the same number
twice.

While the version is `0.x`, a patch fixes; a minor can add, drop or change a command, a field of
the library or the export format.

# 1. The dashboard uses Preact with htm, with no build step

Date: 2026-12-02. Status: accepted (the owner's pick).

## Context

The dashboard is one page that runs four ways: served locally, published as a Claude page, hosted
as a static site (Netlify builds it with Node alone, no `npm install`), and with a library opened
from a file. `bin/dashboard.mjs` inlines `app/app.js` and `app/app.css` into that one page.

Until now it was plain JavaScript that patched the DOM by hand. The Wall redesign roughly doubles
the interface's state: card pages with their own address, several drawers and sheets, a pinned and
reordered filter row, selection on touch and mouse, bars that hide on scroll. Keeping all of it in
step by hand is where bugs come from.

## Decision

Use Preact with htm (tagged templates instead of JSX), from one committed standalone file in
`app/`, pinned to a version, its licence at its head. Screens render from state. There is still no
bundler and no npm dependency for the page: the dashboard script joins the app's files in a fixed
order into one page, as it does now.

## Consequences

- Every mode keeps working with no new install; the hosted build stays `node bin/dashboard.mjs`.
- Updating Preact means replacing one file on purpose, never through an install.
- No JSX, no TypeScript in the page; the shape of the code is components and hooks.
- Rejected: plain JavaScript (state drifts as the UI grows); a full framework with a bundler (adds a
  build step and an install to every mode).

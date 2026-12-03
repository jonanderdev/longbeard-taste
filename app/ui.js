// The Taste dashboard, joined by bin/dashboard.mjs into one script in this order:
//   ui.js       Preact + htm names, small helpers shared by every file
//   store.js    the state: loading per mode, edits, save, export, the selection
//   filters.js  which cards a tab and the filters show, counts, order
//   icons.js    the one drawn icon set and the mark
//   wall.js     the wall: bricks at their own shape, Empty / Loading / Error
//   bars.js     the top bar (mark, tabs, search, Add websites, Export, "···"), the bars stepping aside, the toast
//   row.js      the filter row (All, the row's pills, More filters, columns, Sort) and the count line
//   card.js     a card's own page (#card/<id>), the route, To review / Agent picked answers
//   panels.js   the Drawer, the selection bar, Edit several; Panels renders whichever is open
//   drawers.js  More filters (your row, every facet) and Add websites
//   menu.js     the "···" menu (a card on desktop, a sheet on a phone) and the save bar
//   main.js     the App, routing and wiring; starts loading
// Each file is plain script in one shared scope (no modules, no build step), after the standalone
// Preact + htm file (preact-htm.js), which sets window.htmPreact.
const { h, html, render, Fragment, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } = window.htmPreact;

const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const cx = (...xs) => xs.filter(Boolean).join(" ");

// This browser's small store (columns, the selection, the row): a blocked store loses them for this visit only.
const ls = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* kept for this visit */ } },
};

// A media query as state.
function useMedia(q) {
  const m = useMemo(() => window.matchMedia(q), [q]);
  const [on, set] = useState(m.matches);
  useEffect(() => { const f = () => set(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, [m]);
  return on;
}
const PHONE = "(max-width: 640px)";

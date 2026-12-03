// The "···" menu and the save bar.
// Menu: on desktop a 240 float card under the button: Switch library (the libraries this page can
// show), Open a file, Export edits (a hosted page with edits kept in this browser, with their count).
// On a phone a bottom sheet from the round button, which also holds Add websites, Export and Sort.
// Save bar (local only): changes wait here until Save writes them to the library, or Discard drops them.

// Every library Switch library offers: the one this page started with (or the server's others,
// locally) and the files opened since.
function libraryList() {
  const cur = new URLSearchParams(location.search).get("lib") || "";
  const home = S.home?.lib || S.lib;
  const out = [{ key: cur, name: `${home?.name || "Library"} · ${fmt(home?.cards?.length || 0)}`, on: S.mode !== "file" }];
  for (const l of S.libraries) if (l.key !== cur) out.push({ key: l.key, name: l.name, on: false });
  S.opened.forEach((o, i) => out.push({ key: `file:${i}`, name: `${o.name} (file)`, on: S.mode === "file" && S.lib === o.view }));
  return out;
}
// A hosted page that is not a private copy opens its one library from a file: there is nothing to switch to.
const canSwitch = () => !(S.mode === "static" && !window.TASTE_BAKED);
const showExportEdits = () => S.mode === "static" && waitingEdits() > 0;
function doExportEdits() {
  const out = exportEdits();
  if (out) { S.panel = "exported"; S.panelInfo = out; } else S.panel = null;
  changed();
}

// Theme: System (follows the device, the default), Light or Dark; kept in this browser.
const THEMES = [["system", "System"], ["light", "Light"], ["dark", "Dark"]];
const THEME_BG = { light: "#ffffff", dark: "#111112" };
function applyTheme() {
  const t = S.theme, root = document.documentElement;
  if (t === "light" || t === "dark") root.dataset.theme = t; else delete root.dataset.theme;
  // The browser's own top area takes the page's ground.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.dataset.own ??= m.content;
    m.content = THEME_BG[t] || m.dataset.own;
  });
}
S.theme = ls.get("taste.theme", "system");
applyTheme();
function setTheme(t) { S.theme = t; ls.set("taste.theme", t); applyTheme(); changed(); }
function ThemeRow() {
  return html`<div class="item theme" role="group" aria-label="Theme"><span class="w">Theme</span>
    <span class="themes">${THEMES.map(([k, label]) => html`<button role="menuitemradio" key=${k} aria-checked=${S.theme === k} onClick=${() => setTheme(k)}>${label}</button>`)}</span>
  </div>`;
}

function MenuItem({ label, onClick, after, expanded }) {
  return html`<button role="menuitem" class="item" aria-expanded=${expanded} onClick=${onClick}><span class="w">${label}</span>${after}</button>`;
}
function Libraries({ close }) {
  return html`<div class="libs" role="group" aria-label="Libraries">
    ${libraryList().map((l) => html`<button role="menuitemradio" class="item sub" key=${l.key} aria-checked=${l.on} onClick=${() => { close(); if (!l.on) switchLibrary(l.key); }}>
      <span class="w">${l.name}</span>${l.on && html`<${Icon} name="check" size=${14} />`}
    </button>`)}
  </div>`;
}

// The desktop card, anchored under the "···" button. Esc or a click outside closes it, and focus goes
// back to the button; the arrow keys move between its items.
function MenuCard({ button }) {
  const ref = useRef(null);
  const [libs, setLibs] = useState(false);
  const close = (back = true) => { S.panel = null; changed(); if (back) button.current?.focus(); };
  // Layout effect: the listeners are on before the next click can come.
  useLayoutEffect(() => {
    ref.current?.querySelector("[role^=menuitem]")?.focus();
    const out = (e) => { if (!ref.current?.contains(e.target) && !button.current?.contains(e.target)) close(false); };
    const esc = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc, true); };
  }, []);
  const keys = (e) => {
    const all = [...ref.current.querySelectorAll("[role^=menuitem]")];
    const i = all.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[(to + all.length) % all.length]?.focus();
  };
  const n = waitingEdits();
  return html`<div class="menu-card" role="menu" aria-label="More" ref=${ref} onKeyDown=${keys}>
    ${canSwitch() && html`<${MenuItem} label="Switch library" expanded=${libs} onClick=${() => setLibs(!libs)} after=${html`<${Icon} name=${libs ? "down" : "right"} size=${14} />`} />`}
    ${libs && html`<${Libraries} close=${() => close()} />`}
    <${MenuItem} label="Open a file" onClick=${() => { close(false); pickFile(); }} />
    ${showExportEdits() && html`<${MenuItem} label="Export edits" onClick=${doExportEdits} after=${html`<span class="n">${fmt(n)}</span>`} />`}
    <${ThemeRow} />
  </div>`;
}

// The phone's sheet: the same, with Add websites, Export and Sort first.
function MenuSheet({ list }) {
  const [libs, setLibs] = useState(false);
  const ready = S.phase === "ready";
  const go = (fn) => () => { S.panel = null; changed(); fn(); };
  const sortName = SORTS.find(([k]) => k === S.sort)[1];
  return html`<${Drawer} title="More" onClose=${closePanel} cls="menu">
    <div role="menu" aria-label="More" class="items">
      <${MenuItem} label="Add websites" onClick=${() => { S.panel = "add"; changed(); }} />
      <${MenuItem} label="Export" onClick=${go(() => ready && exportView(list))} />
      <label class="item sortrow"><span class="w">Sort</span><span class="v">${` · ${sortName}`}</span><${Icon} name="down" size=${14} />
        <select aria-label="Sort" value=${S.sort} onChange=${(e) => setSort(e.currentTarget.value)}>
          ${SORTS.map(([k, label]) => html`<option value=${k} selected=${S.sort === k}>${label}</option>`)}
        </select>
      </label>
      ${canSwitch() && html`<${MenuItem} label="Switch library" expanded=${libs} onClick=${() => setLibs(!libs)} after=${html`<${Icon} name=${libs ? "down" : "right"} size=${14} />`} />`}
      ${libs && html`<${Libraries} close=${closePanel} />`}
      <${MenuItem} label="Open a file" onClick=${go(pickFile)} />
      ${showExportEdits() && html`<${MenuItem} label="Export edits" onClick=${doExportEdits} after=${html`<span class="n">${fmt(waitingEdits())}</span>`} />`}
      <${ThemeRow} />
    </div>
  <//>`;
}

// ------------------------------------------------------------------------------------ the save bar
// Local only: drawn like the selection bar, it sits where that bar sits and above it when both show.
function SaveBar({ under }) {
  const [busy, setBusy] = useState(false);
  const n = S.pending.size;
  if (S.mode !== "local" || !n) return null;
  const go = async () => { setBusy(true); await save(); setBusy(false); };
  return html`<div class="savebar" role="toolbar" aria-label="Changes not saved" hidden=${under}>
    <span class="count">${plural(n, "change", "changes")}, not saved</span>
    <span class="gap"></span>
    <button class="bp" disabled=${busy} onClick=${discard}>Discard</button>
    <button class="bp light" disabled=${busy} onClick=${go}>${busy ? "Saving…" : "Save"}</button>
  </div>`;
}

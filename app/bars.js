// The top bar: the mark, the three tabs with their counts, search, Add websites, Export and the
// "···" menu. On a phone: the mark, search and the round "···" on top, the tabs under them.
// On a card's page the tab marked is the card's own (a To review card opened from its address), and
// a tab goes back to the wall on that tab.
function Tabs({ counts }) {
  const r = S.card != null ? S.rows.get(S.card) : null;
  const here = r && !inTab(r, S.F.tab) ? TABS.find(([k]) => inTab(r, k))[0] : S.F.tab;
  return html`<nav class="tabs" aria-label="Show">
    ${TABS.map(([k, label]) => html`<button class="tab" key=${k} data-tab=${k} aria-current=${here === k ? "page" : null} onClick=${() => { setFilter({ tab: k }); if (S.card != null) goWall(); }}>
      <span>${label}</span>${counts && html`<span class="n">${fmt(counts[k])}</span>`}
    </button>`)}
  </nav>`;
}

function Search({ phone }) {
  const ref = useRef(null);
  useEffect(() => {
    // "/" puts you in the search, from anywhere but a field.
    const f = (e) => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) { e.preventDefault(); ref.current?.focus(); } };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, []);
  return html`<label class="search">
    <${Icon} name="search" size=${17} />
    <input ref=${ref} type="search" value=${S.F.q} placeholder=${phone ? "Search your references" : "Try 'serif hero with one accent'"} aria-label="Search why, tags, parts and id" autocomplete="off" spellcheck="false"
      onInput=${(e) => setFilter({ q: e.currentTarget.value })} />
    ${!phone && html`<kbd>/</kbd>`}
  </label>`;
}

// Open a file: one hidden picker for the page; the empty state and the "···" menu press it.
const pickFile = () => document.getElementById("open-file")?.click();
function FilePicker() {
  return html`<input id="open-file" type="file" accept=".json,application/json" hidden aria-label="Open a library file"
    onChange=${(e) => { const f = e.currentTarget.files[0]; if (f) openFile(f); e.currentTarget.value = ""; }} />`;
}

function TopBar({ list, counts: n }) {
  const phone = useMedia(PHONE);
  const ready = S.phase === "ready";
  // The tabs show their counts once a library is in.
  const counts = ready ? n : null;
  const menuButton = useRef(null);
  const menu = html`<span class="menu-wrap">
    <button ref=${menuButton} class=${cx("round", phone ? "chip" : "outline")} aria-label="More" aria-haspopup="true" aria-expanded=${S.panel === "menu"} onClick=${() => { S.panel = S.panel === "menu" ? null : "menu"; changed(); }}><${Icon} name="menu" size=${phone ? 20 : 16} /></button>
    ${!phone && S.panel === "menu" && html`<${MenuCard} button=${menuButton} />`}
  </span>`;
  if (phone) return html`<header class="top phone">
    <div class="bar">
      ${S.card != null
        ? html`<button class="round chip back" aria-label="Back to the wall" onClick=${goWall}><${Icon} name="back" /></button>`
        : html`<a class="logo" href="#" aria-label="Taste"><${Mark} size=${44} /></a>`}
      <${Search} phone />
      ${menu}
    </div>
    <${Tabs} counts=${counts} />
    <${FilePicker} />
  </header>`;
  return html`<header class="top">
    <div class="bar">
      <div class="left">
        <a class="logo" href="#"><${Mark} size=${36} /><span>Taste</span></a>
        <${Tabs} counts=${counts} />
      </div>
      <${Search} />
      <div class="right">
        <button class="pill ghost" onClick=${() => { S.panel = "add"; changed(); }}>Add websites</button>
        <button class="pill black" aria-disabled=${!ready} onClick=${() => ready && exportView(list)}>Export</button>
        ${menu}
      </div>
    </div>
    <${FilePicker} />
  </header>`;
}

// The bars step aside past 220px of scroll down and come back on any scroll up; with reduced
// motion, or while a panel is open, they stay put.
const AWAY_AFTER = 220;
function useBarsAway() {
  const [away, set] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const f = () => {
      const y = window.scrollY;
      if (calm.matches || S.panel) set(false);
      else if (y < last) set(false);
      else if (y > last && y > AWAY_AFTER) set(true);
      last = y;
    };
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return away && !S.panel;
}

// The top bar and the filter row, as one block that sticks to the top.
// On a card's page, the top bar alone.
function Bars({ list, counts, card }) {
  const phone = useMedia(PHONE);
  // On a phone, a card's page keeps its bars: Back is in them.
  const away = useBarsAway() && !(card && phone);
  return html`<div class="bars" data-away=${away || null}>
    <${TopBar} list=${list} counts=${counts} />
    ${!card && html`<${FilterRow} />`}
  </div>`;
}

function Toast() {
  if (!S.toast) return null;
  return html`<div class="toast" role="status" key=${S.toast.at}>${S.toast.text}</div>`;
}

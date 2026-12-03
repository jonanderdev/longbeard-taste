// The filter row under the top bar, and the count line over the wall.
// Row: All and the owner's pills (S.row) with their counts, scrolling sideways and sliding under a
// hairline and a soft shadow at the end, then More filters outside the scroll; on desktop the
// columns switch and Sort follow. Count line: how many show, Parts and Colour, and the mode's note.
const SORTS = [["new", "Newest"], ["old", "Oldest"], ["kind", "By type"]];

function RowPill({ on, label, n, onClick }) {
  return html`<button class=${cx("pill", on && "on")} aria-pressed=${on} onClick=${onClick}>
    <span>${label}</span>${n > 0 && html`<span class="n">${fmt(n)}</span>`}
  </button>`;
}

// The pills' strip: the edge shows while more of the row waits to the right.
function useMoreRight(ref, deps) {
  const [more, set] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = () => set(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    f();
    // The pills change width as counts and fonts come in.
    const ro = "ResizeObserver" in window ? new ResizeObserver(f) : null;
    if (ro) { ro.observe(el); for (const c of el.children) ro.observe(c); }
    document.fonts?.ready.then(f);
    el.addEventListener("scroll", f, { passive: true });
    window.addEventListener("resize", f);
    return () => { ro?.disconnect(); el.removeEventListener("scroll", f); window.removeEventListener("resize", f); };
  }, deps);
  return more;
}

function Columns() {
  const shown = S.cols || 4;
  return html`<div class="columns" role="group" aria-label="Columns">
    ${[2, 3, 4].map((n) => html`<button key=${n} class="seg" aria-pressed=${shown === n} aria-label=${`${n} columns`} onClick=${() => setCols(n)}>
      ${[...Array(n)].map(() => html`<i></i>`)}
    </button>`)}
  </div>`;
}

function SortSelect() {
  return html`<label class="sort"><span>Sort</span>
    <span class="select">
      <select aria-label="Sort" value=${S.sort} onChange=${(e) => setSort(e.currentTarget.value)}>
        ${SORTS.map(([k, label]) => html`<option value=${k} selected=${S.sort === k}>${label}</option>`)}
      </select>
      <${Icon} name="down" />
    </span>
  </label>`;
}

function FilterRow() {
  const phone = useMedia(PHONE);
  const ready = S.phase === "ready";
  const n = useMemo(() => (ready ? rowCounts() : S.row.map(() => 0)), [S.rows, S.F, S.row, ready, S.selected.size]);
  const ons = ready ? filtersPicked() : [];
  const strip = useRef(null);
  const more = useMoreRight(strip, [phone, ready, S.row, n.join(), ons.length]);
  const pick = (p) => setFilter({ row: samePill(p, S.F.row) ? null : { key: p.key, value: p.value } });
  const filters = () => { S.panel = S.panel === "filters" ? null : "filters"; changed(); };
  return html`<div class=${cx("row", phone && "phone")} aria-label="Filters" role="toolbar">
    <div class="strip-wrap" data-more=${more || null}>
      <div class="strip" ref=${strip}>
        <${RowPill} on=${!S.F.row && !ons.length} label="All" onClick=${() => (ons.length ? clearFilters() : setFilter({ row: null }))} />
        ${ons.map((o) => html`<button class="pill on picked" key=${`${o.key}:${o.v}`} aria-label=${`Take off ${o.label}`} onClick=${o.off}><span>${o.label}</span><${Icon} name="close" size=${14} /></button>`)}
        ${ons.length > 0 && html`<span class="divider" aria-hidden="true"></span>`}
        ${S.row.map((p, i) => html`<${RowPill} key=${`${p.key}:${p.value}`} on=${samePill(p, S.F.row)} label=${p.label} n=${phone ? 0 : n[i]} onClick=${() => pick(p)} />`)}
        <span class="divider" aria-hidden="true"></span>
      </div>
      <span class="edge" aria-hidden="true"></span>
    </div>
    ${phone
      ? html`<button class="round outline" aria-label=${ons.length ? `More filters, ${ons.length} on` : "More filters"} aria-expanded=${S.panel === "filters"} onClick=${filters}><${Icon} name="filter" size=${20} />${ons.length > 0 && html`<span class="dot" aria-hidden="true">${ons.length}</span>`}</button>`
      : html`<button class="pill outline" aria-expanded=${S.panel === "filters"} onClick=${filters}><${Icon} name="filter" /><span>More filters</span>${ons.length > 0 && html`<span class="n">${ons.length} on</span>`}</button>
        <span class="space" aria-hidden="true"></span>
        <span class="divider" aria-hidden="true"></span>
        <${Columns} />
        <${SortSelect} />`}
  </div>`;
}

// A small outline pill that opens a short list (Parts, Colour). One value at a time; choosing the
// one that is on, or Any, takes it off.
function Dropdown({ label, value, valueLabel, items, onPick, swatches }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); box.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc, true); };
  }, [open]);
  const choose = (k) => { setOpen(false); onPick(k === value ? null : k); };
  return html`<span class="drop" ref=${box}>
    <button class=${cx("pill", "small", value ? "on" : "outline")} aria-haspopup="listbox" aria-expanded=${open} onClick=${() => setOpen(!open)}>
      <span>${value ? valueLabel : label}</span><${Icon} name="down" size=${14} />
    </button>
    ${open && html`<div class="list" role="listbox" aria-label=${label}>
      <button role="option" aria-selected=${!value} onClick=${() => choose(null)}><span class="w">Any</span></button>
      ${items.length ? items.map(([k, name, n]) => html`<button role="option" key=${k} aria-selected=${value === k} onClick=${() => choose(k)}>
        ${swatches && html`<i class="sw" style=${`--c:${swatches[k] || "transparent"}`}></i>`}<span class="w">${name}</span><span class="n">${fmt(n)}</span>
      </button>`) : html`<p class="none">None measured yet</p>`}
    </div>`}
  </span>`;
}

const partName = (p) => (p === "none" ? "No parts yet" : p.charAt(0).toUpperCase() + p.slice(1));
function PartsColour() {
  // Parts only mean something for pages and screens: the list counts those.
  const parts = useMemo(() => {
    const m = counts("part", (r) => (r.parts.length ? r.parts : r.kind === "site" || r.kind === "app" ? ["none"] : []));
    const order = Object.keys(S.lib?.parts || {});
    return [...m].sort((a, b) => (a[0] === "none") - (b[0] === "none") || b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0])).map(([k, n]) => [k, partName(k), n]);
  }, [S.rows, S.F]);
  const sw = S.lib?.swatches || {};
  const colours = useMemo(() => {
    const m = counts("colour", (r) => (r.looks ? [...new Set([r.looks.ground, ...(r.looks.accents || [])].filter(Boolean))] : []));
    const order = Object.keys(sw);
    return [...m].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([k, n]) => [k, partName(k), n]);
  }, [S.rows, S.F]);
  return html`<${Dropdown} label="Parts" value=${S.F.part} valueLabel=${S.F.part && partName(S.F.part)} items=${parts} onPick=${(k) => setFilter({ part: k })} />
    <${Dropdown} label="Colour" value=${S.F.colour} valueLabel=${S.F.colour && partName(S.F.colour)} items=${colours} swatches=${sw} onPick=${(k) => setFilter({ colour: k })} />`;
}

// The line above the wall: how many show, Parts and Colour, and what this mode has to say.
function CountLine({ n }) {
  const note = noteText();
  const ready = S.phase === "ready";
  let text;
  if (S.phase === "loading") text = html`Loading your references…`;
  else if (S.phase === "error") text = html`Not loaded`;
  else text = html`<b>${fmt(n)}</b> ${n === 1 ? "reference" : "references"}${ready && " ·"}`;
  return html`<div class="countline"><span class="count">${text}</span>${ready && html`<${PartsColour} />`}${note && ready && html`<span class="note">· ${note}</span>`}</div>`;
}

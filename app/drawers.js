// More filters and Add websites: the Drawer (panels.js) with what each holds.
// More filters: your row first (pinned pills with ×, drag or arrow keys to move, Reset row), then
// Show and every other facet as pills with counts; a hovered or focused pill shows + to pin it. They
// apply as tapped; the foot counts what shows, clears, and shows them.
// Add websites: addresses, a why for all, what happens next in this mode, Add N sites.

// ------------------------------------------------------------------------------------ More filters
const SHOW = [["new", "New"], ["unsure", "Check these"], ["edited", "Changed"], ["untagged", "No tags"]];
const cap = (w) => { const s = String(w).replace(/-/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };
// Each facet: its key (the filter, and the row's key when pinned), its label, the values a card has,
// and a name for a value. One value at a time; tags take many.
const FACETS = [
  { key: "kind", label: "Kind", of: (r) => (r.kind ? [r.kind] : []), name: (k) => KIND_NAMES[k] || cap(k) },
  { key: "format", label: "Format", of: (r) => r.format, name: cap },
  { key: "layout", label: "Layout", of: (r) => (r.layout ? [r.layout] : []), name: cap, title: (k) => S.lib?.layouts?.[k] },
  { key: "face", label: "Type style", of: (r) => (r.face ? [r.face] : []), name: cap, title: (k) => S.lib?.types?.[k] },
  { key: "tone", label: "Light or dark" },
  { key: "shape", label: "Shape" },
  { key: "density", label: "Density" },
  { key: "lead", label: "Led by" },
  { key: "project", label: "Project", of: (r) => r.projects || [], name: (k) => k },
  { key: "tag", label: "Tags", of: (r) => r.tags, name: (k) => k, many: true },
].map((f) => (LOOK_KEYS.includes(f.key) ? { ...f, of: (r) => (r.looks?.[f.key] ? [r.looks[f.key]] : []), name: (k) => LOOK_NAMES[k] || cap(k) } : f));
const TAGS_SHOWN = 24;

// A filter pill: press to filter; + to pin it to your row (shown on hover or focus; always on touch).
function FacetPill({ facet, v, label, n, on, title, onClick }) {
  const isPinned = pinned(facet, v);
  return html`<span class=${cx("pill", "fp", on && "on")} data-facet=${facet} data-v=${v}>
    <button class="w" aria-pressed=${on} title=${title || null} onClick=${onClick}><span>${label}</span>${n > 0 && html`<span class="n">${fmt(n)}</span>`}</button>
    ${!isPinned && html`<button class="pin" aria-label=${`Pin ${label} to your row`} title="Pin to your row" onClick=${() => pinPill({ key: facet, value: v, label })}><${Icon} name="plus" size=${14} /></button>`}
  </span>`;
}

// Your row: drag a pill (mouse or touch) or move the focused one with the arrow keys, Home and End.
function YourRow() {
  const box = useRef(null);
  const [dragging, setDragging] = useState(-1);
  const refocus = useRef(null);
  useLayoutEffect(() => {
    if (refocus.current == null) return;
    box.current?.querySelector(`.pill[data-i="${refocus.current}"] .w`)?.focus();
    refocus.current = null;
  });
  const keys = (i) => (e) => {
    const to = { ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, Home: 0, End: S.row.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to < 0 || to >= S.row.length || to === i) return;
    refocus.current = to;
    movePill(i, to);
  };
  const down = (i) => (e) => {
    if (e.button !== 0 || e.target.closest(".x")) return;
    const sx = e.clientX, sy = e.clientY;
    let at = i, on = false;
    const move = (ev) => {
      if (!on && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      if (!on) { on = true; setDragging(at); }
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".yours .pill[data-i]");
      const to = over ? Number(over.dataset.i) : at;
      if (to !== at) { movePill(at, to); at = to; setDragging(to); }
    };
    const end = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); setDragging(-1); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  return html`<div class="group yours">
    <span class="lab">Your row · drag to reorder, × takes one off</span>
    <div class="chips" ref=${box}>
      ${S.row.map((p, i) => html`<span class=${cx("pill", i === dragging && "dragging")} key=${`${p.key}:${p.value}`} data-i=${i} data-label=${p.label} onPointerDown=${down(i)}>
        <button class="w" data-label=${p.label} aria-label=${`${p.label}, ${i + 1} of ${S.row.length}`} aria-description="Arrow keys move it" onKeyDown=${keys(i)}>${p.label}</button>
        <button class="x" aria-label=${`Take ${p.label} off your row`} onClick=${() => unpinPill(i)}><${Icon} name="x" size=${14} /></button>
      </span>`)}
      <button class="pill ghost reset" onClick=${resetRow}>Reset row</button>
    </div>
  </div>`;
}

function MoreFilters({ list }) {
  const [allTags, setAllTags] = useState(false);
  const F = S.F;
  const groups = useMemo(() => {
    // The values a facet shows are the ones its tab has (so pills stay put as you tap); the counts
    // are what each would show with the other filters on.
    const inThisTab = [...S.rows.values()].filter((r) => inTab(r, F.tab));
    return FACETS.map((f) => {
      const all = new Map();
      for (const r of inThisTab) for (const k of f.of(r)) all.set(k, (all.get(k) || 0) + 1);
      const n = counts(f.many ? "tags" : f.key, f.of);
      let values = [...all].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([k]) => k);
      let more = 0;
      if (f.many && !allTags && values.length > TAGS_SHOWN) {
        more = values.length;
        values = [...new Set([...F.tags, ...values.slice(0, TAGS_SHOWN)])];
      }
      return { ...f, values: values.map((k) => ({ k, n: n.get(k) || 0 })), more };
    }).filter((g) => g.values.length);
  }, [S.rows, F, allTags, S.selected.size]);
  const show = useMemo(() => counts("show", (r) => SHOW.filter(([k]) => has(r, "show", k)).map(([k]) => k)), [S.rows, F]);
  const isOn = (key, v) => (key === "tag" ? F.tags.has(v) : F[key] === v);
  const tap = (key, v) => {
    if (key === "tag") { const tags = new Set(F.tags); tags.has(v) ? tags.delete(v) : tags.add(v); return setFilter({ tags }); }
    setFilter({ [key]: F[key] === v ? null : v });
  };
  const foot = html`<p>${plural(list.length, "reference", "references")}</p>
    <button class="pill outline" onClick=${clearFilters}>Clear</button>
    <button class="pill black" onClick=${closePanel}>Show ${fmt(list.length)}</button>`;
  return html`<${Drawer} title="More filters" onClose=${closePanel} foot=${foot} cls="filters">
    <${YourRow} />
    <div class="group">
      <span class="lab">Show · + pins a filter to your row</span>
      <div class="chips">${SHOW.map(([k, label]) => html`<${FacetPill} key=${k} facet="show" v=${k} label=${label} n=${show.get(k) || 0} on=${F.show === k} onClick=${() => tap("show", k)} />`)}</div>
    </div>
    ${groups.map((g) => html`<div class="group" key=${g.key}>
      <span class="lab">${g.label}</span>
      <div class="chips">
        ${g.values.map(({ k, n }) => html`<${FacetPill} key=${k} facet=${g.key} v=${k} label=${g.name(k)} n=${n} on=${isOn(g.key, k)} title=${g.title?.(k)} onClick=${() => tap(g.key, k)} />`)}
        ${g.many && (g.more || allTags) && html`<button class="pill ghost" onClick=${() => setAllTags(!allTags)}>${allTags ? "Fewer tags" : `All ${fmt(g.more)} tags`}</button>`}
      </div>
    </div>`)}
  <//>`;
}

// ------------------------------------------------------------------------------------ Add websites
function AddWebsites() {
  const [text, setText] = useState("");
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useRef(null);
  const ed = editable();
  const noLibrary = S.mode === "static" && S.phase !== "ready";
  // The Drawer takes focus as it opens; the addresses take it from there.
  useEffect(() => { const t = setTimeout(() => field.current?.focus()); return () => clearTimeout(t); }, []);
  const p = useMemo(() => parseSites(text, why), [text, why, S.rows, S.storedAdds]);
  const n = p.ok.length;
  const notes = [p.dup.length && `${fmt(p.dup.length)} already in your library.`, p.bad.length && `${fmt(p.bad.length)} ${p.bad.length === 1 ? "is not an address" : "are not addresses"}.`].filter(Boolean).join(" ");
  const next = n ? `${plural(n, "site", "sites")}. ${addNext(n)}` : `Sites added here: ${addNext(2).replace(/^They are /, "").replace(/\.$/, "")}.`;
  const add = async () => {
    if (!n || busy) return;
    setBusy(true);
    try {
      const added = await addSites(p.ok);
      if (added === null) return setBusy(false);
      closePanel();
      if (added.length === 1) goCard(added[0]);
    } catch (err) {
      toast(`Not added: ${err.message || err}`, 8000);
      setBusy(false);
    }
  };
  let body;
  if (!ed) body = html`<p class="intro">${READ_ONLY}</p>`;
  else if (noLibrary) body = html`<p class="intro">Open your library file first: the sites join it.</p>`;
  else body = html`<p class="intro">Live sites you want to keep. Each is captured full page and becomes a card you tag by looking.</p>
    <div class="field">
      <label class="lab" for="add-urls">Addresses, one per line (a why after a tab, if you like)</label>
      <textarea id="add-urls" ref=${field} class="field-box urls" rows="6" placeholder="https://…" autocomplete="off" spellcheck="false" value=${text} onInput=${(e) => setText(e.currentTarget.value)}></textarea>
    </div>
    <div class="field">
      <label class="lab" for="add-why">Why, for all of them</label>
      <textarea id="add-why" class="field-box" rows="2" placeholder="The move that makes it work" value=${why} onInput=${(e) => setWhy(e.currentTarget.value)}></textarea>
    </div>
    <p class="next">${next}${notes && ` ${notes}`}</p>
    <div><button class="pill black" disabled=${!n || busy} onClick=${add}>${busy ? (S.mode === "local" ? `Capturing ${fmt(n)}…` : "Saving…") : n ? `Add ${plural(n, "site", "sites")}` : "Add sites"}</button></div>
    ${S.storedAdds.length > 0 && html`<div class="field waiting">
      <span class="lab">Waiting to be captured</span>
      ${S.storedAdds.map((a) => html`<span class="site" key=${a.add}>${a.add}</span>`)}
    </div>`}`;
  return html`<${Drawer} title="Add websites" onClose=${closePanel} cls="add">${body}<//>`;
}

// ------------------------------------------------------------------------------------ Edits exported
// After Export edits (a hosted page): what to do with the file, and clearing them once they are in.
function EditsExported() {
  const [sure, setSure] = useSure(S.panelInfo?.filename);
  const info = S.panelInfo || {};
  const clear = async () => { if (!sure) return setSure(true); closePanel(); await clearStoredEdits(); };
  return html`<${Drawer} title="Edits exported" onClose=${closePanel} cls="exported">
    <p class="intro">${plural(info.count || 0, "edit", "edits")} went into <b>${info.filename}</b>. Bring them into your library with <code>npm run dashboard -- --apply ${info.filename}</code>, or hand the file to Claude.</p>
    <p class="next">${window.TASTE_BAKED ? "Once they are in and this site is rebuilt, they clear by themselves the next time you open it." : "Once they are in, open the new library file here and clear these, so they are not applied twice."}</p>
    ${!window.TASTE_BAKED && html`<div><button class=${cx("pill", sure ? "black" : "outline")} onClick=${clear}>${sure ? "Press again to clear them" : "They are in my library: clear them"}</button></div>`}
  <//>`;
}

// The filters picked in More filters (not the row's pill, not Parts or Colour, which show under the
// row), each with a name and a way off: the row shows them so they are seen without opening it.
function filtersPicked() {
  const F = S.F, out = [];
  if (F.show) out.push({ key: "show", v: F.show, label: SHOW.find(([k]) => k === F.show)?.[1] || cap(F.show), off: () => setFilter({ show: null }) });
  for (const f of FACETS) {
    if (f.many) for (const t of F.tags) out.push({ key: "tag", v: t, label: t, off: () => { const tags = new Set(S.F.tags); tags.delete(t); setFilter({ tags }); } });
    else if (F[f.key] != null) out.push({ key: f.key, v: F[f.key], label: f.name ? f.name(F[f.key]) : cap(F[f.key]), off: () => setFilter({ [f.key]: null }) });
  }
  return out;
}

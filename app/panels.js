// Drawers, sheets and the bars at the foot: the save bar (menu.js), the selection bar, Edit several,
// and Copy for Claude's fallback. One Drawer shape (440 from the right over a shaded wall; a bottom
// sheet on a phone), which More filters, Add websites (drawers.js) and the phone's menu reuse. S.panel
// says which is open: "bulk", "copy", "filters", "add", "exported", "menu". The store has their actions: editMany(),
// removeCards(), pick() / selectAll() / clearSelected() / selectedIds(), selectedText() / copySelected().

// ------------------------------------------------------------------------------------ the drawer
// A title, a close button, a body and an optional foot. Focus moves in when it opens and goes back
// to whatever opened it when it closes; Esc closes it (and goes no further: a card page stays open);
// Tab stays inside it.
let drawerIds = 0;
function Drawer({ title, onClose, foot, children, cls }) {
  const ref = useRef(null);
  const id = useMemo(() => `drawer-${++drawerIds}`, []);
  // Whatever had focus as it opened, taken before this render is drawn (which may hide it).
  const opener = useMemo(() => document.activeElement, []);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    // Back to the opener; once more after the close has rendered, if it could not take focus yet.
    const back = () => { if (opener && opener !== document.body && document.contains(opener)) opener.focus({ preventScroll: true }); };
    return () => { back(); if (document.activeElement !== opener) setTimeout(back); };
  }, []);
  const key = (e) => {
    if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab") return;
    const all = [...ref.current.querySelectorAll("button:not(:disabled), input, textarea, select, a[href], [tabindex='0']")].filter((el) => el.offsetParent !== null);
    if (!all.length) return;
    const [first, last] = [all[0], all[all.length - 1]];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const drag = useSheetDrag(ref, onClose);
  return html`<div class="layer">
    <div class="shade" onClick=${onClose}></div>
    <section class=${cx("drawer", cls)} role="dialog" aria-modal="true" aria-labelledby=${id} tabindex="-1" ref=${ref} onKeyDown=${key}>
      <div class="grip" aria-hidden="true" ...${drag}></div>
      <div class="drawer-head" ...${drag}>
        <h2 id=${id}>${title}</h2>
        <button class="round float" aria-label="Close" onClick=${onClose}><${Icon} name="close" /></button>
      </div>
      <div class="drawer-body">${children}</div>
      ${foot && html`<div class="drawer-foot">${foot}</div>`}
    </section>
  </div>`;
}
const closePanel = () => { S.panel = null; changed(); };

// A phone's sheet follows a finger down from its handle or its head; let go past 80px (or with a
// flick) and it closes, else it goes back. A button in the head still takes its press.
function useSheetDrag(ref, onClose) {
  const at = useRef(null);
  const set = (y, ease) => { const el = ref.current; if (!el) return; el.style.transition = ease ? "transform 220ms cubic-bezier(.2,.7,.2,1)" : "none"; el.style.transform = y ? `translateY(${y}px)` : ""; };
  return {
    onPointerDown: (e) => {
      if (!window.matchMedia(PHONE).matches || e.button > 0 || e.target.closest("button")) return;
      at.current = { y: e.clientY, t: performance.now(), dy: 0 };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e) => {
      if (!at.current) return;
      at.current.dy = Math.max(0, e.clientY - at.current.y);
      set(at.current.dy, false);
    },
    onPointerUp: () => {
      const a = at.current;
      at.current = null;
      if (!a) return;
      const fast = a.dy / Math.max(1, performance.now() - a.t) > 0.6;
      if (a.dy > 80 || (fast && a.dy > 20)) { set(ref.current?.offsetHeight || 600, true); setTimeout(onClose, 200); }
      else set(0, true);
    },
    onPointerCancel: () => { at.current = null; set(0, true); },
  };
}

// A press that asks first: the first press says what will happen, the second does it. Any change
// to what it acts on (another selection) starts over.
function useSure(dep) {
  const [sure, set] = useState(false);
  useEffect(() => set(false), [dep]);
  return [sure, set];
}

// ------------------------------------------------------------------------------------ the selection bar
// A black pill at the bottom while selecting: the count, Select all shown, Edit, Remove, Copy for
// Claude, close. On a phone: full width, 12 from the edges; Remove stays in Edit several.
function SelectionBar({ list, under }) {
  const phone = useMedia(PHONE);
  const ids = selectedIds();
  const [sure, setSure] = useSure(ids.join(","));
  if (!selecting()) return null;
  const ed = editable();
  const copy = async () => { if (!(await copySelected())) { S.panel = "copy"; changed(); } };
  const remove = () => { if (!sure) return setSure(true); removeCards(ids); };
  const allShown = list.length > 0 && list.every((r) => S.selected.has(String(r.id)));
  return html`<div class="selbar" role="toolbar" aria-label="Selection" hidden=${under}>
    <span class="count" aria-label=${`${fmt(ids.length)} selected`}>${phone ? html`<b class="num">${fmt(ids.length)}</b>` : `${fmt(ids.length)} selected`}</span>
    <span class="gap"></span>
    ${list.length > 0 && !allShown && html`<button class="bp" onClick=${() => selectAll(list)}>${phone ? "Select all" : `Select all ${fmt(list.length)} shown`}</button>`}
    ${ed && html`<button class="bp" disabled=${!ids.length} onClick=${() => { S.panel = "bulk"; changed(); }}>Edit</button>`}
    ${ed && !phone && html`<button class=${cx("bp", sure && "sure")} disabled=${!ids.length} onClick=${remove}>${sure ? `Press again to remove ${fmt(ids.length)}` : "Remove"}</button>`}
    <button class="bp light" onClick=${copy}>Copy for Claude</button>
    <button class="bp x" aria-label="Clear the selection" onClick=${clearSelected}><${Icon} name="x" size=${phone ? 20 : 14} /></button>
  </div>`;
}

// Esc ends selecting, when nothing else took it first (a drawer, a field, a card page).
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented || S.panel || S.card != null || !selecting()) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  clearSelected();
});

// ------------------------------------------------------------------------------------ Edit several
// The selected cards, edited together: star, tags (how many carry each; press to put one on all,
// × to take it off all; add one to all), parts (on all, some, none), projects, Keep them for new,
// picked or to-review cards, and Remove at the foot, asking twice.
const tally = (rs, key) => {
  const m = new Map();
  for (const r of rs) for (const w of r[key] || []) m.set(w, (m.get(w) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};
const isFresh = (r) => r.status === "inbox" || r.status === "review" || !!r.picked;

// A word on all, some or none of them: a pill at rest on all, an outline on some; press the word to
// put it on all, × to take it off all.
function CountPill({ word, k, n, onAll, onOff }) {
  return html`<span class=${cx("pill", k < n && "outline")} key=${word}>
    <button class="w" title=${k < n ? "Put on all" : "On all"} onClick=${onAll}>${word}</button>
    <span class="n">${k}/${n}</span>
    <button class="x" aria-label=${`Take ${word} off all`} onClick=${onOff}><${Icon} name="x" size=${14} /></button>
  </span>`;
}

function AddProject({ onAdd }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => { if (open) ref.current?.focus(); }, [open]);
  if (!open) return html`<button class="pill outline" onClick=${() => setOpen(true)}><${Icon} name="plus" /><span>Add to a project</span></button>`;
  const key = (e) => {
    if (e.key === "Enter") { e.preventDefault(); const p = e.currentTarget.value.trim(); if (p) onAdd(p); setOpen(false); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  return html`<span class="addtag"><input ref=${ref} type="text" placeholder="Project name, then Enter" aria-label="Add to a project" autocomplete="off" onKeyDown=${key} onBlur=${() => setOpen(false)} /></span>`;
}

function EditSeveral() {
  const ids = selectedIds();
  const rs = ids.map((id) => S.rows.get(id));
  const n = rs.length;
  const [sure, setSure] = useSure(ids.join(","));
  useEffect(() => { if (!n) closePanel(); }, [n]);
  if (!n) return null;
  const all = (fn) => editMany(ids, fn);
  const stars = rs.filter((r) => r.star).length;
  const fresh = rs.filter(isFresh).length;
  const tags = tally(rs, "tags");
  const projects = tally(rs, "projects");
  const parts = new Map(tally(rs, "parts"));
  const onAll = (key, w) => all((r) => ((r[key] || []).includes(w) ? null : { [key]: [...(r[key] || []), w] }));
  const offAll = (key, w) => all((r) => ((r[key] || []).includes(w) ? { [key]: r[key].filter((x) => x !== w) } : null));
  // A word typed here goes on as a tag, or as a part when it is one, as on one card.
  const addWord = (t, part) => (isPartWord(t, part) ? onAll("parts", t) : onAll("tags", t));
  const keep = () => {
    all((r) => (r.status === "inbox" ? { status: "active", tags: r.tags, ...(r.parts.length && !r.parts_yours ? { parts: r.parts } : {}) } : isFresh(r) ? { status: "active" } : null));
    toast(`Kept ${fresh}.${S.mode === "local" ? " Save to put them in your library." : ""}`);
  };
  const remove = () => { if (!sure) return setSure(true); closePanel(); removeCards(ids); };
  const foot = html`<p>Removed cards stay in the file, marked removed. Never deleted.</p>
    <button class=${cx("pill", sure ? "black" : "outline")} onClick=${remove}>${sure ? `Press again to remove ${fmt(n)}` : `Remove ${fmt(n)} from library`}</button>`;
  return html`<${Drawer} title=${`Edit ${plural(n, "card", "cards")}`} onClose=${closePanel} foot=${foot} cls="bulk">
    <div class="group">
      <span class="lab">Star</span>
      <div class="chips">
        <button class="pill black" disabled=${stars === n} onClick=${() => all((r) => (r.star ? null : { star: true }))}><${Icon} name="star" filled /><span>Star all</span></button>
        <button class="pill outline" disabled=${!stars} onClick=${() => all((r) => (r.star ? { star: false } : null))}><${Icon} name="star" /><span>Unstar all</span></button>
      </div>
    </div>
    <div class="group">
      <label class="lab" for="bulk-tag">Tags · press to put on all, × to take off all</label>
      ${tags.length > 0 && html`<div class="chips tags">${tags.map(([w, k]) => html`<${CountPill} key=${w} word=${w} k=${k} n=${n} onAll=${() => onAll("tags", w)} onOff=${() => offAll("tags", w)} />`)}</div>`}
      <${TagInput} id="bulk-tag" placeholder="Add a tag to all" has=${(w, part) => rs.every((r) => (part ? r.parts : r.tags).includes(w))} onAdd=${addWord} />
    </div>
    <div class="group">
      <span class="lab">Parts</span>
      <div class="chips parts">${Object.entries(S.lib?.parts || {}).map(([p, what]) => {
        const k = parts.get(p) || 0;
        const state = k === n ? "on" : k ? "some" : "none";
        return html`<button class=${cx("pill", "small", state === "on" && "on", state === "some" && "some")} key=${p} data-p=${p} data-state=${state} title=${k && k < n ? `${what}: on ${k} of ${n}` : what}
          aria-pressed=${state === "on" ? "true" : state === "some" ? "mixed" : "false"} onClick=${() => (state === "on" ? offAll("parts", p) : onAll("parts", p))}>${p}</button>`;
      })}</div>
    </div>
    <div class="group">
      <span class="lab">Projects</span>
      <div class="chips projects">
        ${projects.map(([w, k]) => html`<${CountPill} key=${w} word=${w} k=${k} n=${n} onAll=${() => onAll("projects", w)} onOff=${() => offAll("projects", w)} />`)}
        <${AddProject} onAdd=${(p) => onAll("projects", p)} />
      </div>
    </div>
    ${fresh > 0 && html`<div class="group fresh">
      <span class="lab">New and to review</span>
      <div class="chips"><p>${fmt(fresh)} new, picked or to review.</p><button class="pill black" onClick=${keep}>${fresh === 1 ? "Keep it" : "Keep them"}</button></div>
    </div>`}
  <//>`;
}

// Copy for Claude, when the clipboard cannot be reached: the text, selected, to copy by hand.
function CopyText() {
  const ref = useRef(null);
  useEffect(() => { ref.current?.select(); }, []);
  return html`<${Drawer} title="Copy these for Claude" onClose=${closePanel}>
    <textarea ref=${ref} class="copy" readonly rows="14" aria-label="References for Claude" value=${selectedText()}></textarea>
  <//>`;
}

function Panels({ list }) {
  const phone = useMedia(PHONE);
  // The bars step away under a drawer or the phone's menu sheet (the desktop "···" card is not one).
  const drawerOpen = !!S.panel && (S.panel !== "menu" || phone);
  return html`<${SaveBar} under=${drawerOpen} />
    ${!S.card && html`<${SelectionBar} list=${list} under=${drawerOpen} />`}
    ${S.panel === "bulk" && html`<${EditSeveral} />`}
    ${S.panel === "copy" && html`<${CopyText} />`}
    ${S.panel === "filters" && html`<${MoreFilters} list=${list} />`}
    ${S.panel === "add" && html`<${AddWebsites} />`}
    ${S.panel === "exported" && html`<${EditsExported} />`}
    ${S.panel === "menu" && phone && html`<${MenuSheet} list=${list} />`}`;
}

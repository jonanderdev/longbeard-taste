// A card's own page, at #card/<id>: the picture on its mat beside the panel (name, where it is from,
// actions, why, tags, parts, layout / type / move, projects, measured), then More like this as a wall.
// Desktop: the mat stays pinned under the bars while the panel scrolls, and lets go when the panel
// ends. Phone: picture, panel, More like this; nothing pinned.
// A To review card's actions start with Like and No, an Agent picked card's with Keep and Remove;
// answering moves to the next card in that tab.

// ------------------------------------------------------------------------------------ routing
// The hash: #card/<id> opens a card, anything else is the wall. Opening a card pushes one entry (its
// depth in history.state, and whether the wall's entry is underneath); stepping with ‹ › replaces it.
// Back goes down to the wall's entry when there is one, else turns this entry into the wall (a card
// opened from its address): Back always reaches the wall.
const cardOfHash = () => { const m = location.hash.match(/^#card\/(.+)$/); return m ? decodeURIComponent(m[1]) : null; };
S.card = cardOfHash();
try { history.scrollRestoration = "manual"; } catch { /* the browser restores it, near enough */ }
if (S.card != null && !history.state) history.replaceState({ depth: 0, wall: false }, "", location.href);
function route() {
  const id = cardOfHash();
  if (id === S.card) return;
  S.card = id;
  changed();
}
window.addEventListener("popstate", route);
window.addEventListener("hashchange", route);
function goCard(id, { replace = false } = {}) {
  const depth = (history.state?.depth || 0) + (replace ? 0 : 1);
  // From the wall, its entry is underneath; from a card, whatever that card had.
  const wall = S.card == null || history.state?.wall === true;
  history[replace ? "replaceState" : "pushState"]({ depth: Math.max(1, depth), wall }, "", `#card/${encodeURIComponent(id)}`);
  route();
}
function goWall() {
  const d = history.state?.depth || 0;
  if (S.card != null && d > 0 && history.state?.wall) return history.go(-d);
  history.replaceState(null, "", location.pathname + location.search);
  route();
}
// A brick's link opens its card in the page (a click with a modifier still opens a new tab).
document.addEventListener("click", (e) => {
  const a = e.target.closest?.('a[href^="#card/"]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  goCard(decodeURIComponent(a.getAttribute("href").slice(6)));
});
// Esc leaves a card page (a drawer, when one is open, closes first).
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || S.panel || S.card == null || e.defaultPrevented) return;
  // A field being typed in keeps what it holds: it commits as it loses focus.
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) document.activeElement.blur();
  e.preventDefault();
  goWall();
});

// The wall keeps its scroll while a card is open, and gets it back on the way out.
let wallY = 0, wallShown = true;
window.addEventListener("scroll", () => { if (wallShown) wallY = window.scrollY; }, { passive: true });
function useWallScroll(onCard) {
  const was = useRef(onCard);
  useLayoutEffect(() => {
    if (onCard) wallShown = false;
    else { if (was.current) window.scrollTo(0, wallY); wallShown = true; }
    was.current = onCard;
  }, [onCard]);
}

// ------------------------------------------------------------------------------------ words
const host = (u) => String(u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/[/?#].*$/, "");
// A card's name: the first clause of its why, else what it was found as, else its site.
function cardName(r) {
  const first = String(r.why || "").split(/[,;.—]\s/)[0].trim();
  return first || r.found?.title || host(r.site) || KIND_NAMES[r.kind] || `Card ${r.id}`;
}
const fieldName = (k) => (k ? k.charAt(0).toUpperCase() + k.slice(1).replace(/[-_]/g, " ") : "");
// Where and why a To review or Agent picked card was found.
function foundLine(r) {
  if (r.status === "review") {
    const f = r.found || {};
    const where = [f.from ? `Found on ${f.from}` : "Found by a search", f.project && `for ${f.project}`].filter(Boolean).join(", ");
    return `${where}${f.why ? `: ${f.why}` : ""}`;
  }
  if (r.picked) {
    const p = r.picked;
    const where = [p.from ? `Found on ${p.from}` : "Found by an agent", p.signal].filter(Boolean).join(", ");
    return `${where}${p.why ? `: ${p.why}` : ""}`;
  }
  return null;
}

// ------------------------------------------------------------------------------------ order
// The wall's current order, for ‹ ›.
function stepsAround(id) {
  const list = shownList();
  const i = list.findIndex((x) => String(x.id) === String(id));
  return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
}
// More like this: the cards that share its parts and tags, then its kind, layout, type, motion and
// looks (as the API's similar does), best first, starred ones first among equals.
function similarTo(r, limit = 24) {
  const shared = (a, b) => a.filter((w) => b.includes(w)).length;
  const la = r.looks || {};
  const score = (o) => {
    let s = shared(r.parts, o.parts) * 3 + shared(r.tags, o.tags) * 2;
    if (r.kind && r.kind === o.kind) s += 3;
    if (r.layout && r.layout === o.layout) s += 2;
    if (r.face && r.face === o.face) s += 2;
    if (r.motion && o.motion) s += 3;
    for (const k of ["tone", "ground", "density", "lead"]) if (la[k] && la[k] === o.looks?.[k]) s += 1;
    return s;
  };
  return [...S.rows.values()].filter((o) => o.id !== r.id && inTab(o, "library")).map((o) => [o, score(o)]).filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || (b[0].star ? 1 : 0) - (a[0].star ? 1 : 0)).slice(0, limit).map(([o]) => o);
}

// Like / No on a To review card, Keep / Remove on an Agent picked one, Keep / Drop on a new one:
// then the next card in that tab (the new ones: the next new card in the wall's order), or the tab
// itself after the last. Nothing is deleted: No, Remove and Drop mark it removed.
const ANSWERS = { like: ["active", "Liked"], no: ["removed", "No"], keep: ["active", "Kept"], remove: ["removed", "Removed"], drop: ["removed", "Dropped"] };
function answer(r, how) {
  if (!editable()) return toast(READ_ONLY);
  const fresh = r.status === "inbox";
  const tab = r.status === "review" ? "review" : fresh ? "library" : "picked";
  const inView = (x) => inTab(x, tab) && (!fresh || x.status === "inbox");
  const list = (S.F.tab === tab ? shownList() : sorted([...S.rows.values()].filter((x) => inTab(x, tab)))).filter(inView);
  const i = list.findIndex((x) => x.id === r.id);
  const next = list.slice(i + 1).find((x) => x.id !== r.id) || null;
  const [status, word] = ANSWERS[how];
  // A new card kept keeps its tags, and the parts proposed for it, as yours.
  edit(r.id, fresh && status === "active" ? { status, tags: r.tags, ...(r.parts.length && !r.parts_yours ? { parts: r.parts } : {}) } : { status });
  if (status === "removed") { S.selected.delete(String(r.id)); saveSelected(); }
  const left = [...S.rows.values()].filter(inView).length;
  const save = S.mode === "local" ? (status === "removed" ? " Save to take it out." : " Save to bring it in.") : "";
  toast(`${word}. ${fmt(left)} ${fresh ? "new " : ""}left.${save}`);
  if (next) return goCard(next.id, { replace: true });
  S.F = { ...S.F, tab };
  goWall();
}
// Looks right: what was proposed by looking (unsure) becomes yours, so the card leaves Check these.
function looksRight(r) {
  edit(r.id, { parts: r.parts, ...Object.fromEntries([["layout", r.layout], ["type", r.face], ["move", r.move]].filter(([, v]) => v)) });
  toast(S.mode === "local" ? "Kept as it is. Save to make it stick." : `Kept as it is, ${S.mode === "static" ? "in this browser" : "in this page"}.`);
}
// Remove from library (a library card's page): marked removed, never deleted; back to the wall.
function removeCard(r) {
  edit(r.id, { status: "removed" });
  S.selected.delete(String(r.id));
  saveSelected();
  toast(S.mode === "local" ? "Removed. Save to take it out (the card is kept, marked removed)." : `Removed, ${S.mode === "static" ? "in this browser" : "in this page"} (the card is kept, marked removed).`, 6000);
  goWall();
}

async function copyCard(r) {
  try { await navigator.clipboard.writeText(selectedText([String(r.id)])); toast("Copied. Paste it to Claude."); }
  catch { toast("Could not reach the clipboard here."); }
}

// ------------------------------------------------------------------------------------ the picture
// What the mat can show, in order: the lead crop, the other part crops, the phone, menu and scroll
// states, then the whole picture (the full page) last.
function pictures(r) {
  const parts = S.lib?.parts || {};
  const lead = leadPicture(r);
  const out = [];
  const states = statesOf(r);
  const crops = states.filter((s) => parts[s.k] && !/\.mp4$/i.test(s.file));
  for (const s of [...crops.filter((s) => s.k === lead.part), ...crops.filter((s) => s.k !== lead.part)]) out.push({ k: s.k, label: partName(s.k), src: stateSrc(s.file), crop: true, q: s.q || null });
  for (const s of states.filter((s) => !parts[s.k])) {
    const clip = /\.mp4$/i.test(s.file);
    out.push({ k: s.k, label: STATE_NAMES[s.k] || fieldName(s.k), src: clip ? `motion/${s.file}` : stateSrc(s.file), clip, q: s.q || null });
  }
  const own = picOf(r, true);
  const anim = r.anim && !calm.matches ? r.anim : null;
  if (own || anim) out.push({ k: "page", label: r.kind === "site" || r.kind === "app" ? "Full page" : "Picture", src: anim && !/\.mp4($|\?)/i.test(anim) ? anim : own, clip: anim && /\.mp4($|\?)/i.test(anim) ? anim : null, poster: own, whole: true, q: r.w && r.h ? r.h / r.w : r.q || null });
  return out;
}

// A picture taller than 2:1 (a full page) fills the mat's width from its top and is never shrunk to
// fit the mat's height; any other shows whole, inside the mat.
function Mat({ r, steps }) {
  const all = useMemo(() => pictures(r), [r]);
  const [k, setK] = useState(all[0]?.k);
  const cur = all.find((p) => p.k === k) || all[0];
  // Its shape, known from the library (or once measured): the picture's box is sized before it loads.
  const [, setQ] = useState(null);
  const q = (cur && (cur.q || measured.get(cur.src))) || null;
  const sized = q ? { class: "pic sized", style: `--q:${q}` } : { class: "pic" };
  const long = !!q && q > TALLEST;
  // A website's full page on a phone shows its first screen (the hero), not a slice of empty page.
  const first = long && cur.whole && r.kind === "site";
  const onLoad = (e) => {
    const el = e.currentTarget;
    const w = el.naturalWidth || el.videoWidth, h = el.naturalHeight || el.videoHeight;
    if (!w) return;
    measured.set(cur.src, h / w);
    setQ(h / w);
  };
  const view = !cur ? null : cur.clip
    ? html`<video key=${cur.src} ...${sized} src=${cur.clip === true ? cur.src : cur.clip} poster=${cur.poster || null} autoplay loop muted playsinline onLoadedMetadata=${onLoad}></video>`
    : html`<img key=${cur.src} ...${sized} ref=${shown} src=${cur.src} alt="" decoding="async" onLoad=${(e) => { e.currentTarget.classList.add("in"); onLoad(e); }} />`;
  return html`<div class=${cx("mat", long && "long", first && "first")} data-k=${cur?.k}>
    <div class="view">${view}</div>
    <div class="mat-bar">
      <button class="pill outline back" onClick=${goWall}><${Icon} name="back" /><span>Back</span></button>
      <span class="steps">
        <button class="round float" aria-label="Previous card" disabled=${!steps.prev} onClick=${() => steps.prev && goCard(steps.prev.id, { replace: true })}><${Icon} name="left" /></button>
        <button class="round float" aria-label="Next card" disabled=${!steps.next} onClick=${() => steps.next && goCard(steps.next.id, { replace: true })}><${Icon} name="right" /></button>
      </span>
    </div>
    ${all.length > 1 && html`<div class="pics" role="group" aria-label="Pictures" data-crop>
      ${all.map((p) => html`<button key=${p.k} data-k=${p.k} aria-pressed=${p.k === cur.k} onClick=${() => setK(p.k)}>
        <span class="thumb">${p.clip && !p.poster ? html`<video src=${p.src} muted playsinline preload="metadata"></video>` : html`<img src=${p.clip ? p.poster : p.src} alt="" loading="lazy" decoding="async" style=${p.q ? `width:${Math.round(Math.min(96, Math.max(36, 48 / p.q)))}px` : null} />`}</span>
        <span class="w">${p.label}</span>
      </button>`)}
    </div>`}
  </div>`;
}

// ------------------------------------------------------------------------------------ the panel
// A word typed to add: a part (hero, nav…) goes on as a part, unless it is also a vocabulary word.
const isPartWord = (t, part) => !!(part || (S.lib.parts?.[t] && !S.lib.vocabulary.some((x) => x.word === t)));
// Add a tag: the library's words as you type (the exact word first, then words that start with it);
// a part typed here goes on as a part; Enter adds, arrows choose, Esc closes the list.
// has(word, part): already on (left out of the list). onAdd(word, part): the word, trimmed and lower case.
function AddTag({ r }) {
  const add = (t, part) => {
    if (isPartWord(t, part)) { if (!r.parts.includes(t)) edit(r.id, { parts: [...r.parts, t] }); return; }
    if (!r.tags.includes(t)) edit(r.id, { tags: [...r.tags, t] });
    if (S.lib.vocabulary.length && !libraryWords(r.id).some((x) => x.word === t)) toast(`"${t}" is a new word: no other card uses it. It is kept as you typed it.`);
  };
  return html`<${TagInput} id="card-tag" skipId=${r.id} has=${(w, part) => (part ? r.parts : r.tags).includes(w)} onAdd=${add} />`;
}
function TagInput({ id, skipId, has, onAdd, placeholder = "Add a tag" }) {
  const [v, setV] = useState("");
  const [on, setOn] = useState(0);
  const [open, setOpen] = useState(false);
  const word = v.trim().toLowerCase();
  const opts = useMemo(() => {
    if (!word) return [];
    const words = libraryWords(skipId);
    const rank = (x) => (x.word === word ? 0 : x.word.startsWith(word) ? 1 : x.word.includes(word) ? 2 : 3);
    const out = words.filter((x) => (x.word.includes(word) || x.means?.toLowerCase().includes(word)) && !has(x.word, x.part)).sort((a, b) => rank(a) - rank(b)).slice(0, 8);
    // A word nobody uses yet goes before the words that only mean something close: Enter adds what
    // was typed, unless a known word starts with it.
    if (!has(word, false) && !words.some((x) => x.word === word)) out.splice(out.filter((x) => rank(x) <= 1).length, 0, { word, field: "new word", means: "used on no card yet" });
    return out;
  }, [word, S.rows]);
  const add = (t, part) => {
    t = String(t || "").trim().toLowerCase();
    setV(""); setOpen(false);
    if (t) onAdd(t, part);
  };
  const key = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); setOn((on + (e.key === "ArrowDown" ? 1 : opts.length - 1)) % Math.max(1, opts.length)); }
    else if (e.key === "Enter") { e.preventDefault(); const o = open ? opts[on] : null; add(o?.word || v, o?.part); }
    else if (e.key === "Escape" && open && opts.length) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  return html`<div class="addtag">
    <input type="text" id=${id} value=${v} placeholder=${placeholder} aria-label=${id ? null : placeholder} autocomplete="off" spellcheck="false"
      onInput=${(e) => { setV(e.currentTarget.value); setOn(0); setOpen(true); }} onKeyDown=${key} onBlur=${() => setTimeout(() => setOpen(false), 120)} />
    ${open && opts.length > 0 && html`<div class="list" role="listbox" aria-label="Words">
      ${opts.map((o, i) => html`<button role="option" key=${o.word} aria-selected=${i === on} onMouseDown=${(e) => { e.preventDefault(); add(o.word, o.part); }}>
        <span class="w">${o.word}</span><span class="n">${o.field}${o.means ? `: ${o.means}` : ""}</span>
      </button>`)}
    </div>`}
  </div>`;
}

// A field that commits when it loses focus (move, projects). What is typed is kept as a draft, so a
// render in between (a save landing) never puts the old value back under your cursor.
function Draft({ value, onCommit, ...rest }) {
  const [v, setV] = useState(value);
  const typing = useRef(false);
  useEffect(() => { if (!typing.current) setV(value); }, [value]);
  return html`<input type="text" autocomplete="off" ...${rest} value=${v}
    onInput=${(e) => { typing.current = true; setV(e.currentTarget.value); }}
    onChange=${(e) => { typing.current = false; if (e.currentTarget.value !== value) onCommit(e.currentTarget.value); }}
    onBlur=${() => { typing.current = false; }} />`;
}

function SelectField({ label, cls, value, options, disabled, onChange }) {
  return html`<label class="select-field"><span class="sub">${label}</span>
    <span class="select">
      <select class=${cls} disabled=${disabled} onChange=${(e) => onChange(e.currentTarget.value)}>
        <option value="" selected=${!value}>Not set</option>
        ${Object.entries(options || {}).map(([k, means]) => html`<option value=${k} title=${means} selected=${value === k}>${fieldName(k)}</option>`)}
      </select>
      <${Icon} name="down" />
    </span>
  </label>`;
}

function Panel({ r }) {
  const ed = editable();
  const review = r.status === "review";
  const fresh = review || !!r.picked;
  const selected = S.selected.has(String(r.id));
  const found = foundLine(r);
  const date = r.added ? `${review ? "found" : "added"} ${r.added}` : null;
  const meta = [KIND_NAMES[r.kind], date, `#${r.id}`].filter(Boolean).join(" · ");
  const open = r.site ? ["Open the site", r.site] : r.link ? [review ? "Open where it was found" : "Open the pin", r.link] : null;
  const toggle = (list, w) => (list.includes(w) ? list.filter((x) => x !== w) : [...list, w]);
  const proposedFields = !r.fields_yours && !!(r.layout || r.face || r.move);
  const [sure, setSure] = useState(false);
  // A library card (not new, not to review, not picked) can be removed from its page.
  const removable = ed && !fresh && r.status !== "inbox";
  const looks = r.looks ? [r.looks.ground && `${r.looks.ground} ground`, ...(r.looks.accents || []).map((a) => `${a} accent`), ...LOOK_KEYS.map((k) => r.looks[k] && LOOK_NAMES[r.looks[k]])].filter(Boolean) : [];
  return html`<div class="panel">
    <div class="head">
      <div class="name-row">
        <h1>${cardName(r)}</h1>
        ${open && html`<a class="pill small outline" href=${open[1]} target="_blank" rel="noopener">${open[0]}<${Icon} name="out" size=${14} /></a>`}
      </div>
      <p class="meta">${meta}</p>
      ${found && html`<p class="found" data-board-size>${found}</p>`}
    </div>
    <div class="actions">
      ${review && ed && html`<button class="pill black" onClick=${() => answer(r, "like")}>Like</button><button class="pill outline" onClick=${() => answer(r, "no")}>No</button>`}
      ${!review && r.picked && ed && html`<button class="pill black" onClick=${() => answer(r, "keep")}>Keep</button><button class="pill outline" onClick=${() => answer(r, "remove")}>Remove</button>`}
      ${r.status === "inbox" && !r.picked && ed && html`<button class="pill black" onClick=${() => answer(r, "keep")}>Keep</button><button class="pill outline" onClick=${() => answer(r, "drop")}>Drop</button>`}
      ${!fresh && html`<button class=${cx("pill", r.star ? "black" : "outline")} aria-pressed=${r.star} disabled=${!ed} onClick=${() => edit(r.id, { star: !r.star })}><${Icon} name="star" filled=${r.star} /><span>${r.star ? "Starred" : "Star"}</span></button>`}
      <button class=${cx("pill", selected ? "on" : "outline")} aria-pressed=${selected} onClick=${() => toggleSelected(r.id)}>${selected ? "Selected" : "Select"}</button>
      <button class=${cx("pill", fresh ? "outline" : "black")} onClick=${() => copyCard(r)}>Copy for Claude</button>
    </div>
    <div class="field">
      <label class="lab" for="card-why">Why</label>
      <textarea id="card-why" class="why" rows="2" readonly=${!ed} placeholder="The move that makes it work" value=${r.why} onInput=${(e) => edit(r.id, { why: e.currentTarget.value }, { typing: true })} onBlur=${saveTyped}></textarea>
    </div>
    <div class="field">
      <${ed ? "label" : "span"} class="lab" for=${ed ? "card-tag" : null}>Tags${!r.yours && r.tags.length ? " · proposed by looking" : ""}<//>
      ${r.tags.length ? html`<div class="chips tags">${r.tags.map((t) => html`<span class="pill tag" key=${t}><span class="w">${t}</span>${ed && html`<button class="x" aria-label=${`Remove ${t}`} onClick=${() => edit(r.id, { tags: r.tags.filter((x) => x !== t) })}><${Icon} name="x" size=${14} /></button>`}</span>`)}</div>`
        : html`<p class="none">No tags yet.</p>`}
      ${ed && html`<${AddTag} r=${r} />`}
    </div>
    <div class="field parts-field">
      <span class="lab">Parts it shows${r.parts.length && !r.parts_yours ? " · proposed by looking" : ""}${r.unsure && ed && html`<button class="pill small outline" title="What was proposed by looking is right: make it yours" onClick=${() => looksRight(r)}>Looks right</button>`}</span>
      <div class="chips parts">${Object.entries(S.lib?.parts || {}).map(([p, what]) => html`<button class=${cx("pill", "small", r.parts.includes(p) && "on")} key=${p} title=${what} aria-pressed=${r.parts.includes(p)} disabled=${!ed} onClick=${() => edit(r.id, { parts: toggle(r.parts, p) })}>${p}</button>`)}</div>
    </div>
    ${S.lib?.categories?.length > 0 && html`<div class="field">
      <span class="lab">What a designer comes to it for</span>
      <div class="chips cats">${S.lib.categories.map((c) => html`<button class=${cx("pill", "small", r.cats.includes(c) && "on")} key=${c} aria-pressed=${r.cats.includes(c)} disabled=${!ed} onClick=${() => edit(r.id, { categories: toggle(r.cats, c) })}>${fieldName(c.toLowerCase())}</button>`)}</div>
    </div>`}
    <div class="field">
      <span class="lab">Layout, type and move${proposedFields ? " · proposed by looking" : ""}</span>
      <div class="pair">
        <${SelectField} label="Layout" cls="layout" value=${r.layout} options=${S.lib?.layouts} disabled=${!ed} onChange=${(v) => edit(r.id, { layout: v })} />
        <${SelectField} label="Type" cls="type" value=${r.face} options=${S.lib?.types} disabled=${!ed} onChange=${(v) => edit(r.id, { type: v })} />
      </div>
      <label class="sub-field"><span class="sub">Move</span>
        <${Draft} class="input move" readonly=${!ed} value=${r.move || ""} placeholder="The move, in a few words" onCommit=${(v) => edit(r.id, { move: v })} />
      </label>
    </div>
    <div class="field">
      <label class="lab" for="card-projects">Projects</label>
      <${Draft} id="card-projects" class="input projects" readonly=${!ed} value=${(r.projects || []).join(", ")} placeholder="Picked for… (comma between)"
        onCommit=${(v) => edit(r.id, { projects: v.split(",").map((w) => w.trim()).filter(Boolean) })} />
    </div>
    ${looks.length > 0 && html`<div class="field">
      <span class="lab">Measured</span>
      <div class="chips measured">${looks.map((w) => html`<span class="pill small">${w}</span>`)}</div>
    </div>`}
    ${removable && html`<div class="foot"><button class="link" onClick=${() => (sure ? removeCard(r) : setSure(true))}>${sure ? "Press again to remove" : "Remove from library"}</button></div>`}
  </div>`;
}

function CardPage({ r }) {
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [r.id]);
  const steps = stepsAround(r.id);
  const more = useMemo(() => similarTo(r), [r, S.rows]);
  return html`<article class="card-page" data-id=${r.id} aria-label=${cardName(r)}>
    <div class="split">
      <${Mat} key=${r.id} r=${r} steps=${steps} />
      <${Panel} r=${r} />
    </div>
    ${more.length > 0 && html`<section class="more" aria-label="More like this">
      <h2>More like this</h2>
      <${Wall} list=${more} listKey=${`more|${r.id}`} />
    </section>`}
  </article>`;
}

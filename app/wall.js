// The wall: every card a brick at its picture's own shape, on the mat, edge to edge in columns.
// The picture overscans its brick by 2px and an inset hairline draws the edge, so a picture's own
// border never meets the rounded corner. A picture still loading shows the bare mat.
const PAGE = 60;            // bricks added at a time as you scroll
const TALLEST = 2;          // a picture taller than 2:1 (a full page) shows its top at exactly 1:2;
                            // a website's full page shows its first screen (the hero) instead
const UNKNOWN = 1.25;       // the shape guessed for a picture not measured yet (4:5)
const measured = new Map(); // picture address → height / width, once it loads

// A part crop shows at its own shape; a whole picture at most 1:2.
const shapeOf = (r, lead = leadPicture(r)) => lead.q || measured.get(lead.src) || null;
// A picture fades in once it has loaded (its place is already held), and at once when it already was.
const shown = (el) => { if (el && el.complete && el.naturalWidth) el.classList.add("in"); };
const fadeIn = (e) => e.currentTarget.classList.add("in");
const FIRST = 900 / 1440;    // a website's first screen, as captured: its full page shows only this
const shownShape = (q, crop, site) => (crop ? q || UNKNOWN : site && q > TALLEST ? FIRST : Math.min(q || UNKNOWN, TALLEST));
const isClip = (r) => !!r.anim;
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

// Columns: 2 on a phone; on a wider screen the owner's pick (2, 3 or 4; 3 at most on a narrow
// one), and 5 instead of 4 above about 1700px.
function columnsFor(vw, pick = S.cols) {
  if (vw <= 640) return 2;
  let n = Math.max(2, Math.min(4, pick || 4));
  if (vw < 1000) n = Math.min(n, 3);
  if (vw > 1700 && n === 4) n = 5;
  return n;
}
function useViewportWidth() {
  const [w, set] = useState(window.innerWidth);
  useEffect(() => { const f = () => set(window.innerWidth); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  return w;
}
// Each brick goes in the shortest column so far, by the shapes known now.
function distribute(list, n) {
  const cols = [...Array(n)].map(() => []);
  const heights = cols.map(() => 0);
  for (const r of list) {
    const i = heights.indexOf(Math.min(...heights));
    cols[i].push(r);
    const lead = leadPicture(r);
    heights[i] += shownShape(shapeOf(r, lead), lead.part, r.kind === "site") + 0.04;
  }
  return cols;
}

// A clip plays muted while it is on screen, and lets go of the file when it leaves.
const clipSeen = new Map();
const clipWatch = "IntersectionObserver" in window ? new IntersectionObserver((es) => { for (const e of es) clipSeen.get(e.target)?.(e.isIntersecting); }, { rootMargin: "200px" }) : null;
function useOnScreen(ref, on) {
  const [seen, set] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || !clipWatch) return;
    clipSeen.set(el, set);
    clipWatch.observe(el);
    return () => { clipWatch.unobserve(el); clipSeen.delete(el); };
  }, [on]);
  return seen;
}

function Badges({ r }) {
  // PICKED takes NEW's place; CLIP sits beside.
  const lead = r.picked ? "PICKED" : r.status === "inbox" ? "NEW" : null;
  const clip = r.motion;
  if (!lead && !clip) return null;
  return html`<span class="badges">${lead && html`<span class="badge dark">${lead}</span>`}${clip && html`<span class="badge light">CLIP</span>`}</span>`;
}

// A long press (450ms) on a touch screen selects and starts selecting; a move first cancels it. The
// click a long press would end in is swallowed, so it neither opens nor unselects the card.
const LONG_PRESS = 450;
function useLongPress(id) {
  const t = useRef(null), at = useRef(null), fired = useRef(0);
  const stop = () => { clearTimeout(t.current); t.current = null; };
  return {
    onPointerDown: (e) => {
      if (e.pointerType !== "touch" || selecting()) return;
      at.current = [e.clientX, e.clientY];
      stop();
      t.current = setTimeout(() => { t.current = null; fired.current = Date.now(); if (!S.selected.has(String(id))) pick(id); }, LONG_PRESS);
    },
    onPointerMove: (e) => { if (t.current && Math.hypot(e.clientX - at.current[0], e.clientY - at.current[1]) > 10) stop(); },
    onPointerUp: stop,
    onPointerCancel: stop,
    onContextMenu: (e) => { if (t.current || Date.now() - fired.current < 1000) e.preventDefault(); },
    swallow: () => Date.now() - fired.current < 1000 && (fired.current = 0, true),
  };
}

function Brick({ r, list }) {
  const ref = useRef(null);
  const lead = leadPicture(r);
  const src = lead.src;
  // The lead picture can change (a part filter): its known shape wins over one measured earlier.
  const [loaded, setShape] = useState(null);
  const shape = shapeOf(r, lead) || loaded;
  const clip = isClip(r) && !calm.matches;
  const playing = useOnScreen(ref, clip);
  const onLoad = (e) => {
    const img = e.currentTarget;
    img.classList.add("in");
    if (lead.q) return;
    if (!img.naturalWidth) return;
    const q = img.naturalHeight / img.naturalWidth;
    measured.set(src, q);
    setShape(q);
  };
  const label = r.why || r.found?.title || KIND_NAMES[r.kind] || `Card ${r.id}`;
  const long = !lead.part && shape > TALLEST;
  // A To review or Agent picked card has no star until it is kept.
  const starrable = r.status !== "review" && !r.picked;
  const star = (e) => { e.preventDefault(); e.stopPropagation(); edit(r.id, { star: !r.star }); };
  const on = S.selected.has(String(r.id));
  const press = useLongPress(r.id);
  const { swallow, ...touch } = press;
  // The circle, shift-click, or any click while selecting selects; else the link opens the card.
  const select = (e) => { e.preventDefault(); e.stopPropagation(); pick(r.id, { shift: e.shiftKey, list }); };
  const open = (e) => {
    if (swallow()) return e.preventDefault();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (selecting() || e.shiftKey) select(e);
  };
  return html`<div class=${cx("brick", long && "long", r.star && "starred", on && "selected")} data-part=${lead.part} data-kind=${r.kind || null} data-changed=${isChanged(r.id) || null} ref=${ref} data-id=${r.id} style=${`aspect-ratio: 1 / ${shownShape(shape, lead.part, r.kind === "site")}`} ...${touch}>
    ${src && html`<img class="pic" key=${src} ref=${shown} src=${src} alt="" loading="lazy" decoding="async" onLoad=${onLoad} />`}
    ${clip && playing && (/\.mp4($|\?)/i.test(r.anim) ? html`<video class="pic clip" src=${r.anim} autoplay loop muted playsinline aria-hidden="true" onLoadedData=${fadeIn}></video>` : html`<img class="pic clip" ref=${shown} src=${r.anim} alt="" onLoad=${fadeIn} />`)}
    <span class="edge"></span>
    <a class="open" href=${`#card/${encodeURIComponent(r.id)}`} aria-label=${label} onClick=${open}></a>
    <${Badges} r=${r} />
    <${Caption} r=${r} name=${label} />
    ${starrable && html`<button class="circle star" aria-pressed=${r.star} aria-label=${r.star ? "Starred" : "Star"} onClick=${star}><${Icon} name="star" filled=${r.star} /></button>`}
    <button class="circle select" aria-pressed=${on} aria-label=${on ? "Selected" : "Select"} onClick=${select}>${on && html`<${Icon} name="check" />`}</button>
  </div>`;
}

// On hover or focus: the name, then the kind and two of its parts.
function Caption({ r, name }) {
  const parts = r.parts.slice(0, 2).map(partName).join(", ");
  const meta = [KIND_NAMES[r.kind], parts].filter(Boolean).join(" · ");
  return html`<span class="caption" aria-hidden="true"><span class="name">${name}</span>${meta && html`<span class="meta">${meta}</span>`}</span>`;
}

function Wall({ list, listKey }) {
  const vw = useViewportWidth();
  const n = columnsFor(vw, S.cols);
  const [limit, setLimit] = useState(PAGE);
  const end = useRef(null);
  useEffect(() => setLimit(PAGE), [listKey]);
  useEffect(() => {
    const el = end.current;
    if (!el || limit >= list.length) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setLimit((l) => l + PAGE); }, { rootMargin: "1200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, list.length]);
  const cols = useMemo(() => distribute(list.slice(0, limit), n), [list, limit, n]);
  return html`<div class="wall" data-cols=${n} data-selecting=${selecting() || null}>
    ${cols.map((c, i) => html`<div class="col" key=${i}>${c.map((r) => html`<${Brick} key=${r.id} r=${r} list=${list} />`)}</div>`)}
  </div><div class="wall-end" ref=${end}></div>`;
}

// Loading: the mat in brick shapes, nothing else.
const SKELETON = [0.75, 1.1, 0.75, 1.87, 1.33, 1, 1.33, 1.25, 1, 1.4, 0.7, 1.2];
function Skeleton() {
  const n = columnsFor(useViewportWidth(), S.cols);
  return html`<div class="wall skeleton" aria-hidden="true">${[...Array(n)].map((_, i) => html`<div class="col">${[0, 1, 2].map((j) => html`<span class="brick" style=${`aspect-ratio: 1 / ${SKELETON[(i * 3 + j) % SKELETON.length]}`}><span class="edge"></span></span>`)}</div>`)}</div>`;
}

// Empty and error: a serif line, one muted sentence, one pill, centred under the bars.
function Message({ title, line, action, black, onAction, role }) {
  return html`<div class="message" role=${role || null}>
    <h2>${title}</h2>
    <p>${line}</p>
    ${action && html`<button class=${cx("pill", black ? "black" : "outline")} onClick=${onAction}>${action}</button>`}
  </div>`;
}

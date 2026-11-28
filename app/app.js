// The Taste dashboard. One page, three ways to run:
//   local  served by `npm run dashboard`: edits are saved straight into library/ on this machine
//   cloud  published as a private Claude page (`npm run dashboard -- --build`): edits are kept in
//          the page's own store until an agent brings them in (`npm run dashboard -- --apply`)
//   file   a library file you opened: read and export only
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const KIND_NAMES = { site: "Website", app: "App", poster: "Poster", print: "Print", packaging: "Packaging", object: "Object", type: "Type", illustration: "Illustration", brand: "Brand" };
  const STATUS = [["all", "Everything"], ["new", "New"], ["star", "Starred"], ["edited", "Changed, not saved"], ["untagged", "No tags yet"]];
  const PAGE = 90;
  // Quick finds: the searches a project starts from, one tap each. They combine with the filters.
  const words = (r) => `${r.why} ${r.tags.join(" ")}`.toLowerCase();
  const QUICK = [
    ["website", "Website", (r) => r.kind === "site"],
    ["hero", "Hero", (r) => r.format.includes("web-hero")],
    ["page", "Full page", (r) => r.format.includes("web-page")],
    ["section", "Section", (r) => r.format.includes("web-section")],
    ["nav", "Menu and navigation", (r) => r.cats.includes("NAV") || /\b(nav|navigation|menu)\b/.test(words(r))],
    ["footer", "Footer", (r) => /\bfooter\b/.test(words(r))],
    ["app", "App", (r) => r.kind === "app"],
    ["data", "Dashboard and data", (r) => r.cats.includes("DATA") || r.format.includes("dashboard")],
    ["components", "Components", (r) => r.cats.includes("COMPONENTS")],
    ["poster", "Poster", (r) => r.kind === "poster"],
    ["social", "Social post", (r) => r.format.includes("social-post")],
    ["brand", "Brand and logo", (r) => r.kind === "brand" || r.cats.includes("BRAND")],
    ["type", "Type", (r) => r.cats.includes("TYPE") || r.kind === "type"],
    ["colour", "Colour", (r) => r.cats.includes("COLOUR")],
    ["imagery", "Photo and imagery", (r) => r.cats.includes("IMAGERY")],
    ["illustration", "Illustration", (r) => r.kind === "illustration" || r.cats.includes("ILLUSTRATION")],
    ["motion", "Motion", (r) => r.motion || r.cats.includes("MOTION")],
    ["print", "Print and packaging", (r) => r.kind === "print" || r.kind === "packaging"],
  ];

  let mode = window.TASTE_MODE === "cloud" ? "cloud" : "local";
  let lib = null;            // the view: { name, cards, families, vocabulary, categories }
  let rows = new Map();      // id → row as shown (with edits applied)
  let base = new Map();      // id → row as loaded
  let pending = new Map();   // id → edit not saved yet (card edits; "family:F03" for family edits)
  let stored = new Map();    // cloud: edits saved in the page, not yet in the library
  let thumbs = {};           // cloud: id → data URI
  let opened = [];           // libraries opened from files: { name, view }
  let libraries = [];        // local: other libraries the server knows
  let F = { status: "all", quick: null, kind: null, format: null, family: null, tags: new Set(), q: "" };
  let sort = "new";
  let list = [], shown = 0, cols = [], heights = [];
  let db = null, downloads = null;
  let allTags = false;

  // ------------------------------------------------------------------ helpers
  let toastT;
  function toast(m, ms = 4200) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms); }
  const famName = (id) => (id ? (lib.families[id]?.name ? `${id} · ${lib.families[id].name}` : id) : "No family");
  const editable = () => mode !== "file";
  const picOf = (r, big) => (mode === "cloud" ? thumbs[r.id] || "" : r.thumb ? (big && r.big) || r.thumb : `pictures/${encodeURIComponent(r.id)}`);
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function applyEdit(r, e) {
    const out = { ...r };
    if (typeof e.why === "string") out.why = e.why;
    if (e.tags) { out.tags = e.tags.slice(); out.yours = true; }
    if (e.categories) out.cats = e.categories.slice();
    if (typeof e.star === "boolean") out.star = e.star;
    if (e.family !== undefined) { out.family = e.family || null; out.placed = !!e.family; }
    if (e.status) out.status = e.status;
    if (e.tags || e.status === "active") out.yours = true;
    return out;
  }
  function rebuildRows() {
    rows = new Map();
    for (const [id, r0] of base) {
      let r = r0;
      if (stored.has(id)) r = applyEdit(r, stored.get(id));
      if (pending.has(id)) r = applyEdit(r, pending.get(id));
      if (r.status !== "removed") rows.set(id, r);
    }
  }
  function edit(id, patch) {
    if (!editable()) return toast("This library was opened from a file: it can be read and exported, not edited.");
    const e = { ...(pending.get(id) || { id }), ...patch };
    pending.set(id, e);
    rebuildRows();
    renderAll(patch.status !== undefined);
  }
  function editFamily(fid, patch) {
    if (!editable()) return;
    const k = `family:${fid}`;
    pending.set(k, { ...(pending.get(k) || { family: fid }), ...patch });
    Object.assign(lib.families[fid], patch);
    renderAll(false);
  }

  // ------------------------------------------------------------------ loading
  async function load() {
    const sp = new URLSearchParams(location.search);
    try {
      if (mode === "cloud") {
        lib = await (await fetch("library.json")).json();
      } else {
        const res = await fetch(`api/library${sp.get("lib") ? `?lib=${encodeURIComponent(sp.get("lib"))}` : ""}`);
        if (!res.ok) throw new Error(await res.text());
        lib = await res.json();
        try { libraries = await (await fetch("api/libraries")).json(); } catch { libraries = []; }
      }
    } catch (err) {
      $("#grid").innerHTML = `<div class="empty"><b>The library did not load.</b><p class="muted">${esc(err.message || err)}</p><p class="muted">Locally, run <code>npm run dashboard</code> in the taste repo and open the address it prints. Or open a library file above.</p></div>`;
      renderLibSelect();
      return;
    }
    useView(lib);
    if (mode === "cloud") { loadThumbs(); connectCloud(); }
  }
  function useView(v) {
    lib = v;
    base = new Map(v.cards.map((r) => [r.id, r]));
    pending = new Map();
    rebuildRows();
    renderLibSelect();
    renderNote();
    renderAll(true);
  }
  async function loadThumbs() {
    for (let i = 0; i < (lib.thumbs || 0); i++) {
      try {
        Object.assign(thumbs, await (await fetch(`thumbs-${i}.json`)).json());
        document.querySelectorAll("img[data-id]").forEach((img) => { if (!img.getAttribute("src") && thumbs[img.dataset.id]) img.src = thumbs[img.dataset.id]; });
      } catch { /* the cards show without a picture */ }
    }
  }
  async function connectCloud() {
    const claude = window.claude;
    if (!claude?.use) { renderNote("This page keeps your edits only inside Claude. Opened anywhere else it is read-only."); mode = "file"; return; }
    db = await claude.use("db");
    downloads = await claude.use("downloads");
    if (!db) { mode = "file"; renderNote("Saving is not available here (signed out, or no access): read and export only."); return; }
    db.collection("edits").onSnapshot((snap) => {
      stored = new Map();
      for (const d of snap.docs) {
        const e = d.data()?.edit;
        if (!e) continue;
        if (e.id !== undefined) stored.set(String(e.id), e);
        else if (e.family) { stored.set(`family:${e.family}`, e); if (lib.families[e.family]) Object.assign(lib.families[e.family], pick(e, ["name", "description"])); }
      }
      rebuildRows();
      renderNote();
      renderAll(false);
    }, () => renderNote("Could not read the edits saved in this page. Reload to try again."));
  }
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

  // ------------------------------------------------------------------ saving
  async function save() {
    const edits = [...pending.values()];
    if (!edits.length) return;
    $("#save").disabled = true;
    try {
      if (mode === "local") {
        const res = await fetch(`api/edits${location.search}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ edits }) });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error || res.statusText);
        lib = out.view;
        base = new Map(lib.cards.map((r) => [r.id, r]));
        pending = new Map();
        rebuildRows();
        renderAll(false);
        toast(`Saved ${out.result.cards.length} cards${out.result.families.length ? ` and ${out.result.families.length} families` : ""} to the library.${out.result.warnings.length ? ` ${out.result.warnings.join("; ")}` : ""}`, 7000);
      } else if (db) {
        for (const e of edits) {
          const key = e.id !== undefined ? `card-${e.id}` : `family-${e.family}`;
          const prev = e.id !== undefined ? stored.get(String(e.id)) : stored.get(`family:${e.family}`);
          await db.collection("edits").doc(key).set({ edit: { ...(prev || {}), ...e }, at: new Date().toISOString() });
        }
        pending = new Map();
        toast(`Saved ${edits.length} edits in this page. To put them in your library, tell Claude: bring in my library edits.`, 7000);
      }
    } catch (err) {
      toast(`Not saved: ${err.message || err}. Your edits are still here; try Save again.`, 8000);
    } finally {
      $("#save").disabled = false;
      renderSave();
    }
  }

  // ------------------------------------------------------------------ filtering
  function match(r, skip) {
    if (skip !== "quick" && F.quick && !QUICK.find(([k]) => k === F.quick)[2](r)) return false;
    if (skip !== "status") {
      if (F.status === "new" && r.status !== "inbox") return false;
      if (F.status === "star" && !r.star) return false;
      if (F.status === "edited" && !pending.has(r.id)) return false;
      if (F.status === "untagged" && r.tags.length) return false;
    }
    if (skip !== "kind" && F.kind && r.kind !== F.kind) return false;
    if (skip !== "format" && F.format && !r.format.includes(F.format) && !r.tags.includes(F.format)) return false;
    if (skip !== "family" && F.family && (r.family || "none") !== F.family) return false;
    if (skip !== "tags") for (const t of F.tags) if (!r.tags.includes(t)) return false;
    if (F.q) {
      const hay = `${r.id} ${r.why} ${r.tags.join(" ")} ${r.cats.join(" ")} ${famName(r.family)} ${KIND_NAMES[r.kind] || ""}`.toLowerCase();
      if (!F.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  }
  function counts(skip, keyOf) {
    const m = new Map();
    for (const r of rows.values()) if (match(r, skip)) for (const k of [].concat(keyOf(r))) m.set(k, (m.get(k) || 0) + 1);
    return m;
  }
  function sorted(l) {
    const byId = (a, b) => b.id.localeCompare(a.id, undefined, { numeric: true });
    if (sort === "old") return l.sort((a, b) => (a.added || "").localeCompare(b.added || "") || -byId(a, b));
    if (sort === "family") return l.sort((a, b) => (a.family || "~").localeCompare(b.family || "~") || byId(a, b));
    return l.sort((a, b) => (b.added || "").localeCompare(a.added || "") || byId(a, b));
  }

  // ------------------------------------------------------------------ rendering
  function facet(el, items, current, onPick) {
    el.innerHTML = items.map(([k, label, n]) => `<button aria-pressed="${current === k}" data-k="${esc(k)}"><span>${esc(label)}</span><span class="n">${n.toLocaleString()}</span></button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => onPick(b.dataset.k === current ? null : b.dataset.k)));
  }
  function renderRail() {
    const all = [...rows.values()];
    const st = {
      all: all.filter((r) => match(r, "status")).length,
      new: all.filter((r) => r.status === "inbox" && match(r, "status")).length,
      star: all.filter((r) => r.star && match(r, "status")).length,
      edited: all.filter((r) => pending.has(r.id) && match(r, "status")).length,
      untagged: all.filter((r) => !r.tags.length && match(r, "status")).length,
    };
    facet($("#fStatus"), STATUS.filter(([k]) => k === "all" || st[k] || F.status === k).map(([k, l]) => [k, l, st[k]]), F.status, (k) => { F.status = k || "all"; renderAll(true); });
    const kinds = counts("kind", (r) => r.kind || "none");
    facet($("#fKind"), [...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, KIND_NAMES[k] || k, n]), F.kind, (k) => { F.kind = k; renderAll(true); });
    const formats = counts("format", (r) => r.format);
    facet($("#fFormat"), [...formats].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, k.replace(/-/g, " "), n]), F.format, (k) => { F.format = k; renderAll(true); });
    const fams = counts("family", (r) => r.family || "none");
    const fq = $("#famQ").value.trim().toLowerCase();
    const famItems = [...fams].filter(([k]) => !fq || famName(k === "none" ? null : k).toLowerCase().includes(fq)).sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => [k, famName(k === "none" ? null : k), n]);
    facet($("#fFamily"), famItems, F.family, (k) => { F.family = k; renderAll(true); });
    const tags = counts("tags", (r) => r.tags);
    const top = [...tags].sort((a, b) => b[1] - a[1]);
    const showTags = [...new Set([...F.tags, ...top.slice(0, allTags ? 400 : 24).map(([t]) => t)])];
    $("#fTags").innerHTML = showTags.map((t) => `<button class="chip" aria-pressed="${F.tags.has(t)}" data-t="${esc(t)}" title="${tags.get(t) || 0}">${esc(t)}</button>`).join("");
    $("#fTags").querySelectorAll("button").forEach((b) => (b.onclick = () => { const t = b.dataset.t; F.tags.has(t) ? F.tags.delete(t) : F.tags.add(t); renderAll(true); }));
    $("#moreTags").textContent = allTags ? "Fewer tags" : `More tags (${top.length})`;
  }
  function renderGrid(reset) {
    list = sorted([...rows.values()].filter((r) => match(r)));
    const active = [F.quick && QUICK.find(([k]) => k === F.quick)[1], F.status !== "all" && STATUS.find(([k]) => k === F.status)[1], F.kind && (KIND_NAMES[F.kind] || F.kind), F.format, F.family && famName(F.family === "none" ? null : F.family), ...F.tags, F.q && `"${F.q}"`].filter(Boolean);
    $("#count").textContent = `${list.length.toLocaleString()} of ${rows.size.toLocaleString()}`;
    $("#active").textContent = active.length ? `· ${active.join(" · ")}` : "";
    $("#clearF").hidden = !active.length;
    const grid = $("#grid");
    if (reset || !cols.length) {
      const n = Math.max(grid.clientWidth >= 330 ? 2 : 1, Math.min(6, Math.floor(grid.clientWidth / 230)));
      grid.innerHTML = "";
      cols = [...Array(n)].map(() => { const c = document.createElement("div"); c.className = "col"; grid.append(c); return c; });
      heights = cols.map(() => 0);
      shown = 0;
      if (!list.length) grid.innerHTML = `<div class="empty">Nothing matches. <button class="link" id="clear2">Clear filters</button></div>`, ($("#clear2").onclick = clearFilters);
      more();
    } else {
      // Same list, cards changed in place: repaint the ones on screen.
      document.querySelectorAll(".card").forEach((el) => { const r = rows.get(el.dataset.id); if (r) el.outerHTML = cardHTML(r); else el.remove(); });
      bindCards();
    }
  }
  function cardHTML(r) {
    const ar = r.w && r.h ? `${r.w}/${r.h}` : "4/5";
    const src = picOf(r);
    return `<button class="card" data-id="${esc(r.id)}" aria-label="${esc(r.why || r.id)}">
      <span class="pic" style="--ar:${ar}"><img data-id="${esc(r.id)}" ${src ? `src="${esc(src)}"` : ""} alt="" loading="lazy">${r.anim ? `<span class="motion" data-anim="${esc(r.anim)}"></span>` : ""}</span>
      <span class="flags">${r.status === "inbox" ? '<span class="newc">New</span>' : ""}${r.star ? "<span>★</span>" : ""}${r.motion ? "<span>GIF</span>" : ""}${pending.has(r.id) ? '<span class="edited">changed</span>' : ""}</span>
      <span class="meta"><span class="why">${esc(r.why || "No why yet")}</span><span class="chips"><span class="chip line">${esc(r.format[0] || KIND_NAMES[r.kind] || "?")}</span>${r.family ? `<span class="chip">${esc(lib.families[r.family]?.name || r.family)}</span>` : ""}</span></span>
    </button>`;
  }
  function bindCards() {
    document.querySelectorAll(".card").forEach((el) => (el.onclick = () => openCard(el.dataset.id)));
    document.querySelectorAll(".card .motion:not([data-seen])").forEach((m) => { m.dataset.seen = "1"; motionSeen.observe(m); });
  }
  // A moving card plays in the grid while it is on screen, and stops (and lets go of the file) when it leaves.
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const motionSeen = new IntersectionObserver((es) => {
    for (const e of es) {
      const m = e.target;
      if (e.isIntersecting && !calm.matches && !m.firstChild) {
        const src = m.dataset.anim;
        m.innerHTML = /\.mp4$/.test(src) ? `<video src="${esc(src)}" autoplay loop muted playsinline></video>` : `<img src="${esc(src)}" alt="">`;
      } else if (!e.isIntersecting && m.firstChild) m.innerHTML = "";
    }
  }, { rootMargin: "100px" });
  function more() {
    const next = list.slice(shown, shown + PAGE);
    for (const r of next) {
      const i = heights.indexOf(Math.min(...heights));
      cols[i].insertAdjacentHTML("beforeend", cardHTML(r));
      heights[i] += (r.w && r.h ? r.h / r.w : 1.25) + 0.35;
    }
    shown += next.length;
    bindCards();
  }
  new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && shown < list.length) more(); }, { rootMargin: "800px" }).observe($("#sentinel"));
  let lastW = 0;
  new ResizeObserver(() => { const w = $("#grid").clientWidth; if (Math.abs(w - lastW) > 120) { lastW = w; renderGrid(true); } }).observe($("#grid"));

  function renderSave() {
    const n = pending.size;
    $("#savebar").hidden = !n;
    $("#saveMsg").textContent = `${n} ${n === 1 ? "change" : "changes"} not saved`;
    $("#save").textContent = mode === "cloud" ? "Save in this page" : "Save to library";
  }
  function renderNote(msg) {
    const el = $("#note");
    let text = msg || "";
    if (!text && mode === "cloud" && stored.size) text = `${stored.size} edits are saved in this page but not yet in your library. To bring them in, tell Claude: bring in my library edits.`;
    if (!text && mode === "file") text = `Opened from a file: ${lib?.name || ""}. Read and export only.`;
    el.textContent = text;
    el.hidden = !text;
  }
  function renderLibSelect() {
    const sel = $("#lib");
    const cur = new URLSearchParams(location.search).get("lib") || "";
    const opts = [`<option value="${esc(cur)}">${esc(lib?.name || "Library")} · ${(lib?.cards.length || 0).toLocaleString()}</option>`];
    for (const l of libraries) if (l.key !== cur) opts.push(`<option value="${esc(l.key)}">${esc(l.name)}</option>`);
    opened.forEach((o, i) => opts.push(`<option value="file:${i}">${esc(o.name)} (file)</option>`));
    sel.innerHTML = opts.join("");
    if (mode === "file" && opened.length) sel.value = `file:${opened.findIndex((o) => o.view === lib)}`;
  }
  function renderQuick() {
    const el = $("#quick");
    el.hidden = !showQuick;
    if (!showQuick) return;
    const pool = [...rows.values()].filter((r) => match(r, "quick"));
    el.innerHTML = QUICK.map(([k, label, test]) => [k, label, pool.filter(test).length]).filter(([k, , n]) => n || F.quick === k)
      .map(([k, label, n]) => `<button aria-pressed="${F.quick === k}" data-k="${k}">${esc(label)}<span class="n">${n.toLocaleString()}</span></button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => { F.quick = F.quick === b.dataset.k ? null : b.dataset.k; renderAll(true); }));
  }
  let showQuick = true;
  try { showQuick = localStorage.getItem("taste.quick") !== "off"; } catch { /* the default */ }
  function renderAll(reset) { renderQuick(); renderRail(); renderGrid(reset); renderSave(); }
  function clearFilters() { F = { status: "all", quick: null, kind: null, format: null, family: null, tags: new Set(), q: "" }; $("#q").value = ""; $("#famQ").value = ""; renderAll(true); }

  // ------------------------------------------------------------------ one card
  function openCard(id) {
    const r = rows.get(id);
    if (!r) return;
    const A = $("#card");
    const ed = editable();
    const famOpts = Object.keys(lib.families).sort().map((f) => `<option value="${esc(f)}" ${r.family === f ? "selected" : ""}>${esc(famName(f))}</option>`).join("");
    A.innerHTML = `
      <div class="row"><span class="muted small">#${esc(r.id)}${r.added ? ` · added ${esc(r.added)}` : ""}</span><span class="spacer"></span>
        <button class="btn" id="dStar" ${ed ? "" : "disabled"}>${r.star ? "★ Starred" : "☆ Star"}</button><button class="btn" id="dClose">Close</button></div>
      ${r.status === "inbox" && ed ? `<div class="row"><b>New.</b><span class="muted small">Keep it in your library, or drop it.</span><span class="spacer"></span><button class="btn primary" id="dKeep">Keep</button><button class="btn bad" id="dDrop">Drop</button></div>` : ""}
      ${r.anim && /\.mp4$/.test(r.anim) ? `<video class="big" src="${esc(r.anim)}" poster="${esc(picOf(r, true))}" autoplay loop muted playsinline></video>` : `<img class="big" src="${esc(r.anim || picOf(r, true))}" alt="">`}
      <div class="row small">${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">Open the pin</a>` : ""}${r.motion && !r.anim ? '<span class="muted">Moves on the pin: only a still is kept here.</span>' : ""}</div>
      <div class="field"><label for="dWhy">Why</label><textarea id="dWhy" rows="2" ${ed ? "" : "readonly"} placeholder="The move that makes it work">${esc(r.why)}</textarea></div>
      <div class="field"><span class="lab">Tags ${r.yours ? "" : '<span class="muted">(proposed by looking: edit or keep to make them yours)</span>'}</span><div class="chips" id="dTags"></div></div>
      ${ed ? `<div class="field addtag"><label for="dAdd">Add a tag</label><input type="text" id="dAdd" placeholder="Type a word, then Enter" autocomplete="off"><div class="sugg" id="dSugg" hidden></div></div>` : ""}
      <div class="field"><span class="lab">What a designer comes to it for</span><div class="chips" id="dCats"></div></div>
      <div class="field"><label for="dFam">Family</label><select id="dFam" ${ed ? "" : "disabled"}><option value="">No family</option>${famOpts}</select></div>
      ${r.family && ed ? `<div class="field"><label for="dFamName">Name of ${esc(r.family)}</label><input type="text" id="dFamName" value="${esc(lib.families[r.family]?.name || "")}"></div>` : ""}
      ${r.status !== "inbox" && ed ? `<div class="row"><span class="spacer"></span><button class="link" id="dRemove">Remove from library</button></div>` : ""}`;
    const paintTags = () => {
      const cur = rows.get(id);
      const known = new Set(lib.vocabulary.map((v) => v.word));
      $("#dTags").innerHTML = cur.tags.map((t, i) => `<span class="chip ${cur.yours ? "" : "proposed"} ${known.size && !known.has(t) ? "new" : ""}" title="${esc(lib.vocabulary.find((v) => v.word === t)?.means || (known.size ? "not in the vocabulary" : ""))}">${esc(t)}${ed ? `<button class="x" data-i="${i}" aria-label="Remove ${esc(t)}">×</button>` : ""}</span>`).join("") || '<span class="muted small">No tags yet.</span>';
      $("#dTags").querySelectorAll(".x").forEach((x) => (x.onclick = () => { const t = rows.get(id).tags.slice(); t.splice(+x.dataset.i, 1); edit(id, { tags: t }); paintTags(); }));
      $("#dCats").innerHTML = lib.categories.map((c) => `<button class="chip" aria-pressed="${cur.cats.includes(c)}" data-c="${c}" ${ed ? "" : "disabled"}>${c}</button>`).join("");
      $("#dCats").querySelectorAll("button").forEach((b) => (b.onclick = () => { const cs = rows.get(id).cats.slice(); const i = cs.indexOf(b.dataset.c); i >= 0 ? cs.splice(i, 1) : cs.push(b.dataset.c); edit(id, { categories: cs }); paintTags(); }));
    };
    paintTags();
    $("#dClose").onclick = closeCard;
    if (!ed) return openDrawer();
    $("#dStar").onclick = (e) => { const s = !rows.get(id).star; edit(id, { star: s }); e.target.textContent = s ? "★ Starred" : "☆ Star"; };
    $("#dWhy").oninput = (e) => edit(id, { why: e.target.value });
    $("#dFam").onchange = (e) => { edit(id, { family: e.target.value || null }); openCard(id); };
    if ($("#dFamName")) $("#dFamName").onchange = (e) => editFamily(rows.get(id).family, { name: e.target.value.trim() });
    if ($("#dKeep")) $("#dKeep").onclick = () => { edit(id, { status: "active", tags: rows.get(id).tags }); closeCard(); toast("Kept. Save to put it in your library."); };
    if ($("#dDrop")) $("#dDrop").onclick = () => { edit(id, { status: "removed" }); closeCard(); toast("Dropped. Save to take it out (nothing is deleted)."); };
    if ($("#dRemove")) $("#dRemove").onclick = (e) => { if (e.target.dataset.sure) { edit(id, { status: "removed" }); closeCard(); toast("Removed. Save to take it out (the card is kept, marked removed)."); } else { e.target.dataset.sure = "1"; e.target.textContent = "Click again to remove"; } };
    const inp = $("#dAdd"), sg = $("#dSugg");
    let on = 0, opts = [];
    const add = (t) => { t = t.trim().toLowerCase(); if (!t) return; const cur = rows.get(id).tags; if (!cur.includes(t)) edit(id, { tags: [...cur, t] }); inp.value = ""; sg.hidden = true; paintTags(); if (lib.vocabulary.length && !lib.vocabulary.some((v) => v.word === t)) toast(`"${t}" is not in the vocabulary. It is kept as you typed it.`); };
    const paintSugg = () => { sg.innerHTML = opts.map((v, i) => `<button class="${i === on ? "on" : ""}" data-w="${esc(v.word)}"><b>${esc(v.word)}</b><span>${esc(v.field)}${v.means ? `: ${esc(v.means)}` : ""}</span></button>`).join(""); sg.querySelectorAll("button").forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); add(b.dataset.w); })); };
    inp.oninput = () => {
      const v = inp.value.trim().toLowerCase();
      const cur = rows.get(id).tags;
      opts = v ? lib.vocabulary.filter((x) => (x.word.includes(v) || x.means?.toLowerCase().includes(v)) && !cur.includes(x.word)).slice(0, 10) : [];
      if (v && !opts.some((x) => x.word === v)) opts.push({ word: v, field: "new word", means: "not in the vocabulary" });
      on = 0; sg.hidden = !opts.length; paintSugg();
    };
    inp.onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); on = (on + (e.key === "ArrowDown" ? 1 : opts.length - 1)) % Math.max(1, opts.length); paintSugg(); }
      if (e.key === "Enter") { e.preventDefault(); add(opts[on]?.word || inp.value); }
      if (e.key === "Escape") { sg.hidden = true; e.stopPropagation(); }
    };
    inp.onblur = () => setTimeout(() => (sg.hidden = true), 100);
    openDrawer();
  }
  function openDrawer() { $("#drawer").hidden = false; $("#card").scrollTop = 0; }
  function closeCard() { $("#drawer").hidden = true; }

  // ------------------------------------------------------------------ export and files
  async function exportView() {
    const ids = new Set(list.map((r) => r.id));
    const fams = Object.fromEntries(Object.entries(lib.families).filter(([id]) => list.some((r) => r.family === id)));
    const out = { format: "taste-library", version: 1, name: `${lib.name}${list.length !== rows.size ? " (filtered)" : ""}`, made: new Date().toISOString(), cards: [...rows.values()].filter((r) => ids.has(r.id)), families: fams, vocabulary: lib.vocabulary, categories: lib.categories };
    const text = JSON.stringify(out, null, 1);
    const filename = `${String(lib.name || "library").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${list.length}.json`;
    if (mode === "cloud" || downloads) {
      if (!downloads) return toast("Export is not available here.");
      try { await downloads.save({ filename, data: new Blob([text], { type: "application/json" }) }); toast(`Exported ${list.length} references.`); }
      catch (e) { if (e?.code !== "declined") toast(`Not exported: ${e?.message || e?.code || e}`); }
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`Exported ${list.length} references as ${filename}.`);
  }
  async function openFile(file) {
    try {
      const v = JSON.parse(await file.text());
      if (v.format !== "taste-library" || !Array.isArray(v.cards)) throw new Error("this is not a Taste library file (one made with Export)");
      v.families ||= {}; v.vocabulary ||= lib?.vocabulary || []; v.categories ||= lib?.categories || [];
      v.name ||= file.name;
      opened.push({ name: v.name, view: v, prevMode: mode });
      if (pending.size) toast("Your unsaved changes in the other library were set aside.");
      if (!window.__home) window.__home = { lib, mode };
      mode = "file";
      useView(v);
    } catch (e) { toast(`Could not open ${file.name}: ${e.message}`); }
  }

  // ------------------------------------------------------------------ wiring
  $("#q").oninput = (e) => { F.q = e.target.value.trim(); renderAll(true); };
  $("#famQ").oninput = () => renderRail();
  $("#sort").onchange = (e) => { sort = e.target.value; renderAll(true); };
  $("#clearF").onclick = clearFilters;
  $("#moreTags").onclick = () => { allTags = !allTags; renderRail(); };
  $("#exportBtn").onclick = exportView;
  $("#quickBtn").setAttribute("aria-pressed", String(showQuick));
  $("#quickBtn").onclick = (e) => { showQuick = !showQuick; e.currentTarget.setAttribute("aria-pressed", String(showQuick)); try { localStorage.setItem("taste.quick", showQuick ? "on" : "off"); } catch { /* kept for this visit */ } if (!showQuick && F.quick) F.quick = null; renderAll(true); };
  $("#save").onclick = save;
  $("#discard").onclick = () => { pending = new Map(); rebuildRows(); renderAll(false); toast("Changes discarded."); };
  $("#scrim").onclick = closeCard;
  $("#openFile").onchange = (e) => { if (e.target.files[0]) openFile(e.target.files[0]); e.target.value = ""; };
  $("#lib").onchange = (e) => {
    const v = e.target.value;
    if (v.startsWith("file:")) { mode = "file"; useView(opened[+v.slice(5)].view); return; }
    if (window.__home && mode === "file") { mode = window.__home.mode; useView(window.__home.lib); if (v === (new URLSearchParams(location.search).get("lib") || "")) return; }
    if (mode === "local") { if (pending.size && !confirmLeave()) return; location.search = v ? `?lib=${encodeURIComponent(v)}` : ""; }
  };
  const confirmLeave = () => { toast("Save or discard your changes first."); renderLibSelect(); return false; };
  window.addEventListener("beforeunload", (e) => { if (pending.size) { e.preventDefault(); e.returnValue = ""; } });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeCard();
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); $("#q").focus(); }
  });
  if (window.matchMedia("(max-width: 820px)").matches) $("#filters").open = false;
  load();
})();

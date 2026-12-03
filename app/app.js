// The Taste dashboard. One page, four ways to run:
//   local  served by `npm run dashboard`: edits are saved straight into library/ on this machine
//   cloud  published as a private Claude page (`npm run dashboard -- --build`): edits are kept in
//          the page's own store until an agent brings them in (`npm run dashboard -- --apply`)
//   static hosted anywhere with no library inside (`npm run dashboard -- --static`, e.g. Netlify):
//          you open a library file, it stays in this browser (IndexedDB) with your edits, and
//          Export edits hands them to `npm run dashboard -- --apply`. A private copy of it, built
//          with the library beside it (library.json, at the hosting's secret path), loads that
//          instead; your edits still stay in this browser until exported
//   file   a library file opened on a local or cloud page: read and export only
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const KIND_NAMES = { site: "Website", app: "App", poster: "Poster", print: "Print", packaging: "Packaging", object: "Object", type: "Type", illustration: "Illustration", brand: "Brand" };
  const STATUS = [["all", "Everything"], ["review", "To review"], ["picked", "Agent picked"], ["new", "New"], ["star", "Starred"], ["unsure", "Check these"], ["edited", "Changed, not in library yet"], ["untagged", "No tags yet"]];
  const PAGE = 90;
  // Quick finds: the searches a project starts from, one tap each. They combine with the filters.
  // Parts (hero, nav, footer…) are what a page or a screen shows, tagged by looking; the words of
  // your why count too, for a card whose parts nobody has looked at yet.
  const words = (r) => `${r.why} ${r.tags.join(" ")}`.toLowerCase();
  const shows = (r, part, re) => r.parts.includes(part) || (!r.parts.length && re.test(words(r)));
  const QUICK = [
    ["website", "Website", (r) => r.kind === "site"],
    ["live", "Live websites", (r) => !!r.site],
    ["hero", "Hero", (r) => r.format.includes("web-hero") || r.parts.includes("hero")],
    ["page", "Full page", (r) => r.format.includes("web-page")],
    ["nav", "Menu and navigation", (r) => shows(r, "nav", /\b(nav|navigation|menu)\b/) || r.cats.includes("NAV")],
    ["footer", "Footer", (r) => shows(r, "footer", /\bfooter\b/)],
    ["index", "Listings and grids", (r) => r.parts.includes("index")],
    ["article", "Articles and case studies", (r) => r.parts.includes("article")],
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

  let mode = ["cloud", "static"].includes(window.TASTE_MODE) ? window.TASTE_MODE : "local";
  let lib = null;            // the view: { name, cards, vocabulary, parts, categories }
  let rows = new Map();      // id → row as shown (with edits applied)
  let base = new Map();      // id → row as loaded
  let pending = new Map();   // id → edit not saved yet
  let stored = new Map();    // cloud: edits saved in the page, not yet in the library
  let storedAdds = [];       // cloud: websites to add, saved in the page, captured when brought in
  let thumbs = {};           // cloud: id → data URI
  let opened = [];           // libraries opened from files: { name, view }
  let libraries = [];        // local: other libraries the server knows
  const LOOK_NAMES = { light: "Light", dark: "Dark", portrait: "Portrait", landscape: "Landscape", square: "Square", long: "Full page", airy: "Airy", balanced: "Balanced", dense: "Dense", pictures: "Pictures", type: "Type", mixed: "Both" };
  const LOOK_KEYS = ["tone", "shape", "density", "lead"];
  const blank = () => ({ layout: null, face: null, status: "all", quick: null, kind: null, format: null, part: null, colour: null, tone: null, shape: null, density: null, lead: null, project: null, tags: new Set(), q: "" });
  let F = blank();
  // Your selection: references picked to hand to Claude, kept in this browser.
  const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* kept for this visit */ } } };
  let picked = new Set(ls.get("taste.selected", []).map(String));
  let selecting = false;
  let onlyPicked = false;
  // Quick finds you hide or make from your filters, kept in this browser.
  let myQuick = ls.get("taste.quickfinds", { hide: [], own: [] });
  let sort = "new";
  let list = [], shown = 0, cols = [], heights = [];
  let db = null, downloads = null;
  let allTags = false;

  // ------------------------------------------------------------------ helpers
  let toastT;
  function toast(m, ms = 4200) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms); }
  const partName = (p) => (p === "none" ? "No parts yet" : p);
  const editable = () => mode !== "file";
  // An Agent picked card's other states: its pictures sit in pictures/ (served) or states/ (baked).
  const STATE_NAMES = { phone: "On a phone", menu: "Menu open", entry: "On entry", scroll: "Scrolling" };
  const stateSrc = (file) => (mode === "local" ? `pictures/${encodeURIComponent(file.replace(/\.\w+$/, ""))}` : `states/${encodeURIComponent(file)}`);
  const picOf = (r, big) => (r.pic ? r.pic : mode === "cloud" ? thumbs[r.id] || "" : r.thumb ? (big && r.big) || r.thumb : mode === "static" || mode === "file" ? "" : `pictures/${encodeURIComponent(r.id)}`);

  // This browser's own store (static mode): the library file you opened and your edits, kept
  // between visits. Every call can fail (private window, storage blocked): the page then works
  // for this visit only.
  const idb = (() => {
    let dbp = null;
    const open = () => (dbp ||= new Promise((ok, no) => { const q = indexedDB.open("taste", 1); q.onupgradeneeded = () => q.result.createObjectStore("kv"); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }));
    const run = async (how, fn) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction("kv", how); const q = fn(t.objectStore("kv")); t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); }); };
    return {
      get: (k) => run("readonly", (s) => s.get(k)).catch(() => undefined),
      set: (k, v) => run("readwrite", (s) => s.put(v, k)).then(() => true, () => false),
      del: (k) => run("readwrite", (s) => s.delete(k)).catch(() => undefined),
    };
  })();
  const keepLocal = () => idb.set("edits", { edits: [...stored.values()], adds: storedAdds });
  const clone = (x) => JSON.parse(JSON.stringify(x));

  function applyEdit(r, e) {
    const out = { ...r };
    // Any edit makes a card the owner's: an Agent picked card is then kept, no longer a pick.
    delete out.picked;
    if (typeof e.why === "string") out.why = e.why;
    if (e.tags) { out.tags = e.tags.slice(); out.yours = true; }
    if (e.categories) out.cats = e.categories.slice();
    if (typeof e.star === "boolean") out.star = e.star;
    if (e.parts) { out.parts = e.parts.slice(); out.parts_yours = true; out.unsure = false; }
    if (e.status) out.status = e.status;
    if (e.projects) out.projects = e.projects.slice();
    if (typeof e.layout === "string") { out.layout = e.layout || null; out.fields_yours = true; }
    if (typeof e.type === "string") { out.face = e.type || null; out.fields_yours = true; }
    if (typeof e.move === "string") { out.move = e.move || null; out.fields_yours = true; }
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
  // One change to many cards at once (the selection's Edit and Remove): one render, one save.
  function editMany(ids, patchOf) {
    if (!editable()) return toast("This library was opened from a file: it can be read and exported, not edited.");
    let status = false;
    for (const id of ids) {
      const r = rows.get(id);
      const patch = r && patchOf(r);
      if (!patch) continue;
      if (patch.status !== undefined) status = true;
      pending.set(id, { ...(pending.get(id) || { id }), ...patch });
    }
    rebuildRows();
    renderAll(status);
    if (mode === "static") save({ quiet: true });
  }
  // Changed and not in the library yet: unsaved here, or kept in this browser or page.
  const changed = (id) => pending.has(id) || stored.has(String(id));
  function edit(id, patch) {
    if (!editable()) return toast("This library was opened from a file: it can be read and exported, not edited.");
    const e = { ...(pending.get(id) || { id }), ...patch };
    pending.set(id, e);
    rebuildRows();
    renderAll(patch.status !== undefined);
    // In a hosted page every change is kept in this browser at once: nothing to press, nothing lost on a reload.
    if (mode === "static") save({ quiet: true });
  }

  // ------------------------------------------------------------------ loading
  async function load() {
    const sp = new URLSearchParams(location.search);
    if (mode === "static") return loadStatic();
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
  const OPEN_FIRST = `<div class="empty"><b>Open your library to start.</b><p class="muted">Choose <b>Open a file</b> above and pick a Taste library file (made with <code>npm run dashboard -- --file</code>, or with Export). It stays in this browser, with your edits, until you open another one.</p></div>`;
  async function loadStatic() {
    const e = await idb.get("edits");
    stored = new Map((e?.edits || []).map((x) => [String(x.id), x]));
    storedAdds = e?.adds || [];
    if (window.TASTE_BAKED) {
      try {
        const res = await fetch("library.json", { cache: "no-cache" });
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        const v = await res.json();
        if (dropApplied(v)) await keepLocal();
        return useView(v);
      } catch (err) {
        $("#grid").innerHTML = `<div class="empty"><b>The library did not load.</b><p class="muted">${esc(err.message || err)}. Reload to try again.</p></div>`;
        return;
      }
    }
    const v = await idb.get("library");
    if (v?.cards) return useView(v);
    lib = { name: "", cards: [], vocabulary: [], parts: {}, categories: [] };
    renderLibSelect();
    $("#grid").innerHTML = OPEN_FIRST;
  }
  // A private copy's library is rebuilt after your edits are brought in: the edits kept in this
  // browser that it already holds are dropped, so they are not waiting twice.
  const SAME = ["why", "tags", "cats", "star", "parts", "status", "projects", "layout", "face", "move", "yours", "parts_yours", "fields_yours"];
  function dropApplied(v) {
    const byId = new Map(v.cards.map((r) => [String(r.id), r]));
    const norm = (u) => String(u).toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/+$/, "");
    const sites = new Set(v.cards.filter((r) => r.site).map((r) => norm(r.site)));
    const before = stored.size + storedAdds.length;
    for (const [id, e] of stored) {
      const r = byId.get(id);
      if (r && SAME.every((k) => JSON.stringify(applyEdit(r, e)[k]) === JSON.stringify(r[k]))) stored.delete(id);
    }
    storedAdds = storedAdds.filter((a) => !sites.has(norm(a.add)));
    return stored.size + storedAdds.length !== before;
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
      storedAdds = [];
      for (const d of snap.docs) {
        const e = d.data()?.edit;
        if (!e) continue;
        if (e.id !== undefined) stored.set(String(e.id), e);
        else if (typeof e.add === "string") storedAdds.push(e);
      }
      rebuildRows();
      renderNote();
      renderAll(false);
    }, () => renderNote("Could not read the edits saved in this page. Reload to try again."));
  }

  // ------------------------------------------------------------------ saving
  async function save({ quiet = false } = {}) {
    const edits = [...pending.values()];
    if (!edits.length) return;
    $("#save").disabled = true;
    try {
      if (mode === "static") {
        for (const e of edits) stored.set(String(e.id), { ...(stored.get(String(e.id)) || {}), ...e });
        pending = new Map();
        const kept = await keepLocal();
        rebuildRows();
        renderNote();
        renderAll(false);
        if (!kept) toast("Kept for this visit only: this browser does not let the page store anything.", 7000);
        else if (!quiet) toast(`Kept ${edits.length} edits in this browser. Export edits when you want them in your library.`, 7000);
      } else if (mode === "local") {
        const res = await fetch(`api/edits${location.search}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ edits }) });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error || res.statusText);
        lib = out.view;
        base = new Map(lib.cards.map((r) => [r.id, r]));
        pending = new Map();
        rebuildRows();
        renderAll(false);
        toast(`Saved ${out.result.cards.length} cards to the library.${out.result.warnings.length ? ` ${out.result.warnings.join("; ")}` : ""}`, 7000);
      } else if (db) {
        for (const e of edits) {
          const prev = stored.get(String(e.id));
          await db.collection("edits").doc(`card-${e.id}`).set({ edit: { ...(prev || {}), ...e }, at: new Date().toISOString() });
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
    if (onlyPicked && skip !== "picked" && !picked.has(String(r.id))) return false;
    if (skip !== "quick" && F.quick && !(quickList().find(([k]) => k === F.quick)?.[2] || (() => true))(r)) return false;
    // Candidates live only in To review, never mixed into the library.
    if ((F.status === "review") !== (r.status === "review") && skip !== "status") return false;
    if (skip !== "status") {
      if (F.status === "new" && r.status !== "inbox") return false;
      if (F.status === "picked" && !r.picked) return false;
      if (F.status === "star" && !r.star) return false;
      if (F.status === "edited" && !changed(r.id)) return false;
      if (F.status === "untagged" && r.tags.length) return false;
      if (F.status === "unsure" && !r.unsure) return false;
    }
    if (skip !== "kind" && F.kind && r.kind !== F.kind) return false;
    if (skip !== "format" && F.format && !r.format.includes(F.format) && !r.tags.includes(F.format)) return false;
    if (skip !== "part" && F.part && !(F.part === "none" ? !r.parts.length : r.parts.includes(F.part))) return false;
    if (skip !== "tags") for (const t of F.tags) if (!r.tags.includes(t)) return false;
    if (skip !== "colour" && F.colour && !(r.looks && (r.looks.ground === F.colour || (r.looks.accents || []).includes(F.colour)))) return false;
    for (const k of LOOK_KEYS) if (skip !== k && F[k] && r.looks?.[k] !== F[k]) return false;
    if (skip !== "layout" && F.layout && r.layout !== F.layout) return false;
    if (skip !== "face" && F.face && r.face !== F.face) return false;
    if (skip !== "project" && F.project && !(r.projects || []).includes(F.project)) return false;
    if (F.q) {
      const hay = `${r.id} ${r.why} ${r.tags.join(" ")} ${r.cats.join(" ")} ${r.parts.join(" ")} ${r.site || ""} ${KIND_NAMES[r.kind] || ""}`.toLowerCase();
      if (!F.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  }
  // Every word a tag can take: the vocabulary, then the words already on any card in the
  // library (all of it, whatever the filters show), most used first.
  function libraryWords(skipId) {
    const used = new Map();
    for (const r of rows.values()) if (String(r.id) !== String(skipId)) for (const t of r.tags || []) used.set(t, (used.get(t) || 0) + 1);
    const inVocab = new Set(lib.vocabulary.map((v) => v.word));
    const own = [...used].filter(([t]) => !inVocab.has(t)).sort((a, b) => b[1] - a[1])
      .map(([word, n]) => ({ word, field: "your word", means: `on ${n} card${n === 1 ? "" : "s"}` }));
    const parts = Object.entries(lib.parts || {}).map(([word, means]) => ({ word, field: "part", means, part: true }));
    return [...lib.vocabulary, ...own, ...parts];
  }
  function counts(skip, keyOf) {
    const m = new Map();
    for (const r of rows.values()) if (match(r, skip)) for (const k of [].concat(keyOf(r))) m.set(k, (m.get(k) || 0) + 1);
    return m;
  }
  function sorted(l) {
    const byId = (a, b) => b.id.localeCompare(a.id, undefined, { numeric: true });
    if (sort === "old") return l.sort((a, b) => (a.added || "").localeCompare(b.added || "") || -byId(a, b));
    if (sort === "kind") return l.sort((a, b) => (a.kind || "~").localeCompare(b.kind || "~") || byId(a, b));
    return l.sort((a, b) => (b.added || "").localeCompare(a.added || "") || byId(a, b));
  }

  // ------------------------------------------------------------------ rendering
  function facet(el, items, current, onPick) {
    el.innerHTML = items.map(([k, label, n]) => `<button aria-pressed="${current === k}" data-k="${esc(k)}"><span>${esc(label)}</span><span class="n">${n.toLocaleString()}</span></button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => onPick(b.dataset.k === current ? null : b.dataset.k)));
  }
  function renderRail() {
    const all = [...rows.values()];
    const lib_ = all.filter((r) => r.status !== "review");
    const st = {
      all: lib_.filter((r) => match(r, "status")).length,
      review: all.filter((r) => r.status === "review" && match(r, "status")).length,
      new: lib_.filter((r) => r.status === "inbox" && match(r, "status")).length,
      picked: lib_.filter((r) => r.picked && match(r, "status")).length,
      star: lib_.filter((r) => r.star && match(r, "status")).length,
      edited: all.filter((r) => changed(r.id) && match(r, "status")).length,
      untagged: lib_.filter((r) => !r.tags.length && match(r, "status")).length,
      unsure: lib_.filter((r) => r.unsure && match(r, "status")).length,
    };
    facet($("#fStatus"), STATUS.filter(([k]) => k === "all" || st[k] || F.status === k).map(([k, l]) => [k, l, st[k]]), F.status, (k) => { F.status = k || "all"; renderAll(true); });
    const kinds = counts("kind", (r) => r.kind || "none");
    facet($("#fKind"), [...kinds].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, KIND_NAMES[k] || k, n]), F.kind, (k) => { F.kind = k; renderAll(true); });
    const formats = counts("format", (r) => r.format);
    facet($("#fFormat"), [...formats].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, k.replace(/-/g, " "), n]), F.format, (k) => { F.format = k; renderAll(true); });
    // Parts only mean something for pages and screens: the facet counts those.
    const parts = counts("part", (r) => (r.parts.length ? r.parts : r.kind === "site" || r.kind === "app" ? ["none"] : []));
    const order = Object.keys(lib.parts || {});
    const partItems = [...parts].sort((a, b) => (a[0] === "none") - (b[0] === "none") || b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0])).map(([k, n]) => [k, partName(k), n]);
    facet($("#fPart"), partItems, F.part, (k) => { F.part = k; renderAll(true); });
    $("#fPart").querySelectorAll("button").forEach((b) => (b.title = lib.parts?.[b.dataset.k] || ""));
    // Looks, measured from each picture: colour (its ground or an accent), tone, shape, density, what leads.
    const cols = counts("colour", (r) => (r.looks ? [...new Set([r.looks.ground, ...(r.looks.accents || [])].filter(Boolean))] : []));
    const sw = lib.swatches || {};
    $("#fColour").innerHTML = Object.keys(sw).filter((k) => cols.get(k) || F.colour === k).map((k) => `<button class="sw" aria-pressed="${F.colour === k}" data-k="${k}" title="${k} (${cols.get(k) || 0})" style="--c:${sw[k]}"><span class="vh">${k}</span></button>`).join("");
    $("#fColour").querySelectorAll("button").forEach((b) => (b.onclick = () => { F.colour = F.colour === b.dataset.k ? null : b.dataset.k; renderAll(true); }));
    for (const k of LOOK_KEYS) {
      const m = counts(k, (r) => (r.looks?.[k] ? [r.looks[k]] : []));
      const el = $(`#f${k[0].toUpperCase()}${k.slice(1)}`);
      facet(el, [...m].map(([w, n]) => [w, LOOK_NAMES[w] || w, n]), F[k], (w) => { F[k] = w; renderAll(true); });
      el.parentElement.hidden = !m.size && !F[k];
    }
    for (const [k, el, names] of [["layout", "#fLayout", lib.layouts], ["face", "#fFace", lib.types]]) {
      const m = counts(k, (r) => (r[k] ? [r[k]] : []));
      facet($(el), [...m].sort((a, b) => b[1] - a[1]).map(([w, n]) => [w, w.replace(/-/g, " "), n]), F[k], (w) => { F[k] = w; renderAll(true); });
      $(el).querySelectorAll("button").forEach((b) => (b.title = names?.[b.dataset.k] || ""));
      $(el).parentElement.hidden = !m.size && !F[k];
    }
    const projects = counts("project", (r) => r.projects || []);
    $("#projectsBox").hidden = !projects.size && !F.project;
    facet($("#fProject"), [...projects].sort((a, b) => b[1] - a[1]).map(([p, n]) => [p, p, n]), F.project, (p) => { F.project = p; renderAll(true); });
    const tags = counts("tags", (r) => r.tags);
    const top = [...tags].sort((a, b) => b[1] - a[1]);
    const showTags = [...new Set([...F.tags, ...top.slice(0, allTags ? 400 : 24).map(([t]) => t)])];
    $("#fTags").innerHTML = showTags.map((t) => `<button class="chip" aria-pressed="${F.tags.has(t)}" data-t="${esc(t)}" title="${tags.get(t) || 0}">${esc(t)}</button>`).join("");
    $("#fTags").querySelectorAll("button").forEach((b) => (b.onclick = () => { const t = b.dataset.t; F.tags.has(t) ? F.tags.delete(t) : F.tags.add(t); renderAll(true); }));
    $("#moreTags").textContent = allTags ? "Fewer tags" : `More tags (${top.length})`;
  }
  function renderGrid(reset) {
    list = sorted([...rows.values()].filter((r) => match(r)));
    const active = [onlyPicked && "Selected", ...activeNames()].filter(Boolean);
    const pool = [...rows.values()].filter((r) => (F.status === "review") === (r.status === "review")).length;
    $("#count").textContent = `${list.length.toLocaleString()} of ${pool.toLocaleString()}`;
    $("#active").textContent = active.length ? `· ${active.join(" · ")}` : "";
    $("#clearF").hidden = !active.length;
    const nOn = activeNames().length - (F.q ? 1 : 0);
    $("#fN").textContent = nOn; $("#fN").hidden = !nOn;
    $("#sheetDone").textContent = `Show ${list.length.toLocaleString()}`;
    const grid = $("#grid");
    if (reset || !cols.length) {
      const n = Math.max(grid.clientWidth >= 330 ? 2 : 1, Math.min(6, Math.floor(grid.clientWidth / 230)));
      grid.innerHTML = "";
      cols = [...Array(n)].map(() => { const c = document.createElement("div"); c.className = "col"; grid.append(c); return c; });
      heights = cols.map(() => 0);
      shown = 0;
      if (!list.length && mode === "static" && !lib?.cards.length) grid.innerHTML = OPEN_FIRST;
      else if (!list.length) grid.innerHTML = `<div class="empty">Nothing matches. <button class="link" id="clear2">Clear filters</button></div>`, ($("#clear2").onclick = clearFilters);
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
    const on = picked.has(String(r.id));
    return `<button class="card${on ? " sel" : ""}" data-id="${esc(r.id)}" aria-label="${esc(r.why || r.id)}">${selecting || on ? `<span class="tick" aria-hidden="true">${on ? "✓" : ""}</span>` : ""}
      <span class="pic" style="--ar:${ar}"><img data-id="${esc(r.id)}" ${src ? `src="${esc(src)}"` : ""} alt="" loading="lazy">${r.anim ? `<span class="motion" data-anim="${esc(r.anim)}"></span>` : ""}</span>
      <span class="flags">${r.status === "inbox" ? '<span class="newc">New</span>' : ""}${r.status === "review" ? '<span class="newc">To review</span>' : ""}${r.picked ? '<span class="newc">Picked</span>' : ""}${r.star ? "<span>★</span>" : ""}${r.motion ? `<span>${r.anim && /\.mp4$/.test(r.anim) ? "Clip" : "GIF"}</span>` : ""}${r.site ? "<span>Live</span>" : ""}${changed(r.id) ? '<span class="edited">changed</span>' : ""}</span>
      <span class="meta"><span class="why">${esc(r.why || "No why yet")}</span><span class="chips"><span class="chip line">${esc(r.format[0] || KIND_NAMES[r.kind] || "?")}</span>${r.parts.slice(0, 3).map((p) => `<span class="chip">${esc(p)}</span>`).join("")}</span></span>
    </button>`;
  }
  function bindCards() {
    document.querySelectorAll(".card").forEach((el) => (el.onclick = (ev) => {
      if (!selecting) return openCard(el.dataset.id);
      // Shift-click picks every card shown between the last one picked and this one.
      const i = list.findIndex((r) => String(r.id) === el.dataset.id), j = list.findIndex((r) => String(r.id) === lastPick);
      if (ev.shiftKey && i >= 0 && j >= 0) {
        for (const r of list.slice(Math.min(i, j), Math.max(i, j) + 1)) picked.add(String(r.id));
        savePicked(); lastPick = el.dataset.id; renderGrid(false); renderSel(); return;
      }
      togglePick(el.dataset.id);
      if (picked.has(el.dataset.id)) lastPick = el.dataset.id;
      el.outerHTML = cardHTML(rows.get(el.dataset.id));
      bindCards();
    }));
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
    $("#selbar").classList.toggle("up", !!n);
    $("#saveMsg").textContent = `${n} ${n === 1 ? "change" : "changes"} not saved`;
    $("#save").textContent = mode === "cloud" ? "Save in this page" : mode === "static" ? "Keep in this browser" : "Save to library";
  }
  function renderNote(msg) {
    const el = $("#note");
    let text = msg || "";
    const waiting = stored.size + storedAdds.length;
    const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    const what = [stored.size && n(stored.size, "edit", "edits"), storedAdds.length && n(storedAdds.length, "website to add", "websites to add")].filter(Boolean).join(" and ");
    if (!text && mode === "cloud" && waiting) text = `${what} ${waiting === 1 ? "is" : "are"} saved in this page but not yet in your library. To bring them in, tell Claude: bring in my library edits.`;
    if (!text && mode === "static" && waiting) text = `${what} ${waiting === 1 ? "is" : "are"} kept in this browser, not yet in your library. ${window.TASTE_BAKED ? "Export edits and hand the file to Claude; once your library is rebuilt they clear by themselves." : "Export edits, then bring the file in with npm run dashboard -- --apply."}`;
    $("#editsBtn").hidden = !(mode === "static" && waiting);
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
    sel.hidden = mode === "static" && !lib?.cards.length && !window.TASTE_BAKED;
    if (mode === "file" && opened.length) sel.value = `file:${opened.findIndex((o) => o.view === lib)}`;
  }
  function renderQuick() {
    const el = $("#quick");
    el.hidden = !showQuick;
    if (!showQuick) return;
    const pool = [...rows.values()].filter((r) => match(r, "quick"));
    el.innerHTML = quickList().filter(([k]) => !myQuick.hide.includes(k) || F.quick === k).map(([k, label, test]) => [k, label, pool.filter(test).length]).filter(([k, , n]) => n || F.quick === k)
      .map(([k, label, n]) => `<button aria-pressed="${F.quick === k}" data-k="${esc(k)}">${esc(label)}<span class="n">${n.toLocaleString()}</span></button>`).join("") + '<button class="edit" id="qEdit">Edit</button>';
    el.querySelectorAll("button[data-k]").forEach((b) => (b.onclick = () => { F.quick = F.quick === b.dataset.k ? null : b.dataset.k; renderAll(true); }));
    $("#qEdit").onclick = openQuickEdit;
  }
  let showQuick = true;
  try { showQuick = localStorage.getItem("taste.quick") !== "off"; } catch { /* the default */ }
  // Your own quick finds are saved filters: the same test the rail makes, on the filters you saved.
  // A saved quick find may keep one of the built-in ones on (never another of your own).
  const thaw = (f) => ({ ...blank(), ...f, quick: QUICK.some(([k]) => k === f.quick) ? f.quick : null, tags: new Set(f.tags || []) });
  const withF = (f, fn) => { const keep = F, keepOnly = onlyPicked; F = f; onlyPicked = false; try { return fn(); } finally { F = keep; onlyPicked = keepOnly; } };
  let quickCache = null, quickOf = false;
  const saveQuick = () => { quickOf = false; ls.set("taste.quickfinds", myQuick); };
  const quickList = () => {
    if (!quickOf) { quickOf = true; quickCache = [...QUICK, ...myQuick.own.map((q) => { const f = thaw(q.f); return [q.k, q.label, (r) => withF(f, () => match(r))]; })]; }
    return quickCache;
  };
  const quickName = (k) => quickList().find(([x]) => x === k)?.[1] || k;
  const activeNames = () => [F.quick && quickName(F.quick), F.status !== "all" && STATUS.find(([k]) => k === F.status)[1], F.kind && (KIND_NAMES[F.kind] || F.kind), F.format, F.part && partName(F.part), F.layout, F.face, F.colour, ...LOOK_KEYS.map((k) => F[k] && LOOK_NAMES[F[k]]), F.project && `for ${F.project}`, ...F.tags, F.q && `"${F.q}"`].filter(Boolean);
  function openQuickEdit() {
    const A = $("#card");
    const builtIn = !F.quick || QUICK.some(([k]) => k === F.quick);
    const now = builtIn ? activeNames() : [];
    const draw = () => {
      A.innerHTML = `
        <div class="row"><b>Quick finds</b><span class="spacer"></span><button class="btn" id="dClose">Close</button></div>
        <p class="muted small">Untick the ones you do not use. Your own are your filters saved under a name. They are kept in this browser.</p>
        <div class="qlist">${quickList().map(([k, label]) => { const own = myQuick.own.some((q) => q.k === k); return `<label><input type="checkbox" data-k="${esc(k)}" ${myQuick.hide.includes(k) ? "" : "checked"}><span>${esc(label)}</span>${own ? '<span class="spacer"></span><button class="link" data-del="' + esc(k) + '">Delete</button>' : ""}</label>`; }).join("")}</div>
        <div class="field"><label for="qName">Save the filters you have on now${now.length ? `: <span class="muted">${esc(now.join(" · "))}</span>` : ""}</label>
        ${now.length ? `<div class="row"><input type="text" id="qName" placeholder="A name, like Editorial heroes" autocomplete="off"><button class="btn primary" id="qAdd">Add</button></div>` : '<p class="muted small">Choose some filters first (type, parts, tags, a search…), then come back here.</p>'}</div>`;
      $("#dClose").onclick = closeCard;
      A.querySelectorAll("input[data-k]").forEach((c) => (c.onchange = () => { const k = c.dataset.k; myQuick.hide = c.checked ? myQuick.hide.filter((x) => x !== k) : [...myQuick.hide, k]; saveQuick(); renderQuick(); }));
      A.querySelectorAll("button[data-del]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); const k = b.dataset.del; myQuick.own = myQuick.own.filter((q) => q.k !== k); myQuick.hide = myQuick.hide.filter((x) => x !== k); if (F.quick === k) F.quick = null; saveQuick(); renderAll(true); draw(); }));
      if ($("#qAdd")) $("#qAdd").onclick = () => {
        const label = $("#qName").value.trim();
        if (!label) return toast("Give it a name first.");
        const { tags, ...rest } = F;
        myQuick.own.push({ k: `own-${Date.now().toString(36)}`, label, f: { ...rest, tags: [...tags] } });
        saveQuick();
        renderQuick();
        toast(`Added ${label} to your quick finds.`);
        draw();
      };
    };
    draw();
    openDrawer();
  }

  // ------------------------------------------------------------------ your selection
  const savePicked = () => ls.set("taste.selected", [...picked]);
  function togglePick(id) {
    id = String(id);
    picked.has(id) ? picked.delete(id) : picked.add(id);
    savePicked();
    const el = document.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
    if (el) el.classList.toggle("sel", picked.has(id));
    renderSel();
  }
  let lastPick = null;
  function renderSel() {
    const n = picked.size;
    const ed = editable();
    $("#selAll").hidden = !selecting || !list.length;
    $("#selAll").textContent = `Select all ${list.length.toLocaleString()} shown`;
    $("#selEdit").hidden = !ed;
    $("#selBtn").setAttribute("aria-pressed", String(selecting));
    $("#selBtn").textContent = selecting ? "Done" : n ? `Select (${n})` : "Select";
    $("#selbar").hidden = !n && !selecting;
    document.body.classList.toggle("has-sel", !$("#selbar").hidden);
    $("#selbar").classList.toggle("up", !$("#savebar").hidden);
    $("#selMsg").textContent = n ? `${n} selected` : "Tap cards to select";
    for (const b of ["#selShow", "#selClear", "#selCopy", "#selShare", "#selEdit"]) $(b).disabled = !n;
    $("#selShow").setAttribute("aria-pressed", String(onlyPicked));
    $("#selShare").hidden = !navigator.share;
  }
  // What Claude gets: the links and your whys, which any agent can use, and the ids, which an agent
  // with your Taste library exports as a references folder.
  function pickedText() {
    const refs = [...picked].map((id) => base.get(id) || rows.get(id)).filter(Boolean);
    const lines = refs.map((r) => `- ${r.site || r.link || "(no link)"}${r.why ? ` — ${r.why}` : ""} [${r.id}]`);
    return [`References I picked from my Taste library (${refs.length}):`, ...lines, "", `Taste ids: ${refs.map((r) => r.id).join(",")}`, `(With Taste: taste_export with these ids, or npm run -s taste -- export --ids ${refs.map((r) => r.id).join(",")} --out <dir>)`].join("\n");
  }
  async function copyPicked() {
    const text = pickedText();
    try { await navigator.clipboard.writeText(text); toast(`Copied ${picked.size} references. Paste them to Claude.`); }
    catch {
      const A = $("#card");
      A.innerHTML = `<div class="row"><b>Copy these for Claude</b><span class="spacer"></span><button class="btn" id="dClose">Close</button></div><textarea rows="16" readonly id="selText">${esc(text)}</textarea>`;
      $("#dClose").onclick = closeCard; openDrawer(); $("#selText").select();
    }
  }
  async function sharePicked() {
    try { await navigator.share({ title: "References for Claude", text: pickedText() }); } catch { /* closed */ }
  }

  // ------------------------------------------------------------------ edit the selection
  // The cards picked, edited together: star, tags, parts, projects, keep the new ones, or remove.
  // A tag or part on some of them shows how many; pressing it puts it on all, × takes it off all.
  function openBulk() {
    const A = $("#card");
    const sel = () => [...picked].filter((id) => rows.has(id));
    const paint = () => {
      const ids = sel(), rs = ids.map((id) => rows.get(id)), n = rs.length;
      if (!n) { closeCard(); return; }
      const tally = (key) => { const m = new Map(); for (const r of rs) for (const w of r[key] || []) m.set(w, (m.get(w) || 0) + 1); return m; };
      const tags = [...tally("tags")].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const parts = tally("parts"), projs = tally("projects");
      const fresh = rs.filter((r) => r.status === "inbox" || r.status === "review" || r.picked).length;
      const stars = rs.filter((r) => r.star).length;
      const of = (k) => (k === n ? "" : `<span class="n">${k}/${n}</span>`);
      A.innerHTML = `
        <div class="row"><b>Edit ${n} ${n === 1 ? "reference" : "references"}</b><span class="spacer"></span><button class="btn" id="bClose">Close</button></div>
        <p class="muted small">Each change goes on every selected card. A word on only some of them shows how many: press it to put it on all, × to take it off all.</p>
        ${fresh ? `<div class="row"><b>${fresh} new, picked or to review.</b><span class="spacer"></span><button class="btn primary" id="bKeep">Keep ${fresh === 1 ? "it" : "them"}</button></div>` : ""}
        <div class="field"><span class="lab">Star <span class="muted">${stars}/${n} starred</span></span><div class="row"><button class="btn" id="bStar" ${stars === n ? "disabled" : ""}>★ Star all</button><button class="btn" id="bUnstar" ${stars ? "" : "disabled"}>☆ Unstar all</button></div></div>
        <div class="field"><span class="lab">Tags</span><div class="chips" id="bTags">${tags.map(([t, k]) => `<span class="chip"><button class="chip-on" data-t="${esc(t)}" ${k === n ? "disabled" : ""} title="${k === n ? "On all" : "Put on all"}">${esc(t)}</button>${of(k)}<button class="x" data-t="${esc(t)}" aria-label="Take ${esc(t)} off all">×</button></span>`).join("") || '<span class="muted small">No tags yet.</span>'}</div></div>
        <div class="field"><label for="bAdd">Add a tag to all</label><input type="text" id="bAdd" list="bWords" placeholder="Type a word, then Enter" autocomplete="off"><datalist id="bWords">${libraryWords().filter((v) => !v.part).map((v) => `<option value="${esc(v.word)}">`).join("")}</datalist></div>
        <div class="field"><span class="lab">Parts they show</span><div class="chips" id="bParts">${Object.entries(lib.parts || {}).map(([p, what]) => { const k = parts.get(p) || 0; return `<button class="chip" aria-pressed="${k === n ? "true" : k ? "mixed" : "false"}" data-p="${esc(p)}" title="${esc(what)}">${esc(p)}${k && k < n ? ` <span class="n">${k}/${n}</span>` : ""}</button>`; }).join("")}</div></div>
        <div class="field"><label for="bProj">Add to a project</label><input type="text" id="bProj" placeholder="Project name, then Enter" autocomplete="off">${projs.size ? `<div class="chips" style="margin-top:6px">${[...projs].map(([p, k]) => `<span class="chip">${esc(p)}${of(k)}<button class="x" data-p="${esc(p)}" aria-label="Take ${esc(p)} off all">×</button></span>`).join("")}</div>` : ""}</div>
        <div class="row"><span class="spacer"></span><button class="btn bad" id="bRemove">Remove ${n} from library</button></div>
        <p class="muted small">${mode === "static" ? "Changes are kept in this browser as you make them." : "Save when you are done; Discard undoes them all."} Removed cards are kept, marked removed, and never offered again.</p>`;
      const ids_ = sel();
      const tagsAll = (fn) => { editMany(ids_, (r) => { const t = fn(r.tags.slice()); return t ? { tags: t } : null; }); paint(); };
      $("#bClose").onclick = closeCard;
      $("#bStar").onclick = () => { editMany(ids_, (r) => (r.star ? null : { star: true })); paint(); };
      $("#bUnstar").onclick = () => { editMany(ids_, (r) => (r.star ? { star: false } : null)); paint(); };
      if ($("#bKeep")) $("#bKeep").onclick = () => { const k = rs.filter((r) => r.status === "inbox" || r.status === "review" || r.picked).length; editMany(ids_, (r) => (r.status === "inbox" ? { status: "active", tags: r.tags, ...(r.parts.length && !r.parts_yours ? { parts: r.parts } : {}) } : r.status === "review" || r.picked ? { status: "active" } : null)); paint(); toast(`Kept ${k}.${mode === "static" ? "" : " Save to put them in your library."}`); };
      A.querySelectorAll("#bTags .chip-on").forEach((b) => (b.onclick = () => tagsAll((t) => (t.includes(b.dataset.t) ? null : [...t, b.dataset.t]))));
      A.querySelectorAll("#bTags .x").forEach((b) => (b.onclick = () => tagsAll((t) => (t.includes(b.dataset.t) ? t.filter((w) => w !== b.dataset.t) : null))));
      $("#bAdd").onkeydown = (e) => { if (e.key !== "Enter") return; e.preventDefault(); const w = e.target.value.trim().toLowerCase(); if (!w) return;
        // A part typed here goes on as a part, as on one card.
        if (lib.parts?.[w] && !lib.vocabulary.some((v) => v.word === w)) editMany(ids_, (r) => (r.parts.includes(w) ? null : { parts: [...r.parts, w] }));
        else tagsAll((t) => (t.includes(w) ? null : [...t, w]));
        paint(); $("#bAdd").focus(); };
      A.querySelectorAll("#bParts button").forEach((b) => (b.onclick = () => { const p = b.dataset.p, all = b.getAttribute("aria-pressed") === "true"; editMany(ids_, (r) => (all ? { parts: r.parts.filter((x) => x !== p) } : r.parts.includes(p) ? null : { parts: [...r.parts, p] })); paint(); }));
      $("#bProj").onkeydown = (e) => { if (e.key !== "Enter") return; e.preventDefault(); const p = e.target.value.trim(); if (!p) return; editMany(ids_, (r) => ((r.projects || []).includes(p) ? null : { projects: [...(r.projects || []), p] })); paint(); };
      A.querySelectorAll("[data-p].x").forEach((b) => (b.onclick = () => { editMany(ids_, (r) => ((r.projects || []).includes(b.dataset.p) ? { projects: r.projects.filter((x) => x !== b.dataset.p) } : null)); paint(); }));
      $("#bRemove").onclick = (e) => {
        if (!e.currentTarget.dataset.sure) { e.currentTarget.dataset.sure = "1"; e.currentTarget.textContent = `Click again to remove ${n}`; return; }
        editMany(ids_, () => ({ status: "removed" }));
        for (const id of ids_) picked.delete(id);
        savePicked(); onlyPicked = false; closeCard(); renderAll(true);
        toast(mode === "static" ? `Removed ${n}, in this browser (the cards are kept, marked removed).` : `Removed ${n}. Save to take them out (the cards are kept, marked removed).`, 6000);
      };
    };
    paint();
    openDrawer();
  }

  function renderAll(reset) { renderQuick(); renderRail(); renderGrid(reset); renderSave(); renderSel(); }
  function clearFilters() { F = blank(); onlyPicked = false; $("#q").value = ""; renderAll(true); }

  // ------------------------------------------------------------------ one card
  function openCard(id) {
    const r = rows.get(id);
    if (!r) return;
    const A = $("#card");
    const ed = editable();
    A.innerHTML = `
      <div class="row"><span class="muted small">#${esc(r.id)}${r.added ? ` · added ${esc(r.added)}` : ""}</span><span class="spacer"></span>
        <button class="btn" id="dPick" aria-pressed="${picked.has(String(r.id))}">${picked.has(String(r.id)) ? "✓ Selected" : "Select"}</button><button class="btn" id="dStar" ${ed ? "" : "disabled"}>${r.star ? "★ Starred" : "☆ Star"}</button><button class="btn" id="dClose">Close</button></div>
      ${r.status === "review" && ed ? `<div class="row"><b>To review.</b><span class="muted small">${esc([r.found?.from && `Found on ${r.found.from}`, r.found?.project && `for ${r.found.project}`].filter(Boolean).join(", ") || "Found by a search")}. Like it to bring it into your library, or no.</span><span class="spacer"></span><button class="btn primary" id="dLike">Like</button><button class="btn bad" id="dNo">No</button></div>${r.found?.why ? `<p class="muted small">Why it was found: ${esc(r.found.why)}</p>` : ""}` : ""}
      ${r.unsure && ed ? `<div class="row"><b>Check this.</b><span class="muted small">The parts, layout, type and move were proposed by looking, unsure. Fix what is wrong below, or keep them as they are.</span><span class="spacer"></span><button class="btn primary" id="dRight">Looks right</button></div>` : ""}
      ${r.picked && ed ? `<div class="row"><b>Agent picked.</b><span class="muted small">${esc([r.picked.from && `Found on ${r.picked.from}`, r.picked.signal].filter(Boolean).join(", ") || "Found by an agent")}. Keep it to make it yours, or remove it.</span><span class="spacer"></span><button class="btn primary" id="dKeepPick">Keep</button><button class="btn bad" id="dRemovePick">Remove</button></div>${r.picked.why ? `<p class="muted small">Why it was picked: ${esc(r.picked.why)}</p>` : ""}` : ""}
      ${r.status === "inbox" && ed ? `<div class="row"><b>New.</b><span class="muted small">Keep it in your library, or drop it.</span><span class="spacer"></span><button class="btn primary" id="dKeep">Keep</button><button class="btn bad" id="dDrop">Drop</button></div>` : ""}
      ${r.anim && /\.mp4$/.test(r.anim) ? `<video class="big" src="${esc(r.anim)}" poster="${esc(picOf(r, true))}" autoplay loop muted playsinline></video>` : `<img class="big" src="${esc(r.anim || picOf(r, true))}" alt="">`}
      ${r.states?.length ? `<div class="states">${r.states.map((st) => /\.mp4$/i.test(st.file) ? `<figure><video src="${esc(`motion/${st.file}`)}" autoplay loop muted playsinline></video><figcaption>${esc(STATE_NAMES[st.k] || st.k)}</figcaption></figure>` : `<figure><img src="${esc(stateSrc(st.file))}" alt="" loading="lazy"><figcaption>${esc(STATE_NAMES[st.k] || st.k)}</figcaption></figure>`).join("")}</div>` : ""}
      <div class="row small">${r.site ? `<a href="${esc(r.site)}" target="_blank" rel="noopener">Open the site</a><span class="muted">${esc(r.site.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</span>` : ""}${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">${r.status === "review" ? "Open where it was found" : "Open the pin"}</a>` : ""}${r.motion && !r.anim ? '<span class="muted">Moves on the pin: only a still is kept here.</span>' : ""}</div>
      <div class="field"><label for="dWhy">Why</label><textarea id="dWhy" rows="2" ${ed ? "" : "readonly"} placeholder="The move that makes it work">${esc(r.why)}</textarea></div>
      <div class="field"><span class="lab">Tags ${r.yours ? "" : '<span class="muted">(proposed by looking: edit or keep to make them yours)</span>'}</span><div class="chips" id="dTags"></div></div>
      ${ed ? `<div class="field addtag"><label for="dAdd">Add a tag</label><input type="text" id="dAdd" placeholder="Type a word, then Enter" autocomplete="off"><div class="sugg" id="dSugg" hidden></div></div>` : ""}
      <div class="field"><span class="lab">What a designer comes to it for</span><div class="chips" id="dCats"></div></div>
      ${r.looks ? `<div class="field"><span class="lab">Looks <span class="muted">(measured)</span></span><div class="chips">${[r.looks.ground && `${r.looks.ground} ground`, ...(r.looks.accents || []).map((a) => `${a} accent`), ...LOOK_KEYS.map((k) => r.looks[k] && LOOK_NAMES[r.looks[k]])].filter(Boolean).map((w) => `<span class="chip proposed">${esc(w)}</span>`).join("")}</div></div>` : ""}
      <div class="field"><span class="lab">Layout, type and move ${r.fields_yours || !(r.layout || r.face || r.move) ? "" : '<span class="muted">(proposed by looking)</span>'}</span><div class="row"><select id="dLayout" ${ed ? "" : "disabled"} aria-label="Layout"><option value="">Layout</option>${Object.entries(lib.layouts || {}).map(([k, m]) => `<option value="${esc(k)}" title="${esc(m)}" ${r.layout === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select><select id="dFace" ${ed ? "" : "disabled"} aria-label="Type style"><option value="">Type</option>${Object.entries(lib.types || {}).map(([k, m]) => `<option value="${esc(k)}" title="${esc(m)}" ${r.face === k ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></div><input type="text" id="dMove" ${ed ? "" : "readonly"} value="${esc(r.move || "")}" placeholder="The move, in a few words" autocomplete="off"></div>
      ${r.status !== "review" ? `<div class="field"><label for="dProj">Projects <span class="muted">(picked for, comma between)</span></label><input type="text" id="dProj" ${ed ? "" : "readonly"} value="${esc((r.projects || []).join(", "))}" autocomplete="off"></div>` : ""}
      <div class="field"><span class="lab">Parts it shows ${r.parts.length && !r.parts_yours ? '<span class="muted">(proposed by looking)</span>' : ""}</span><div class="chips" id="dParts"></div></div>
      ${r.status !== "inbox" && r.status !== "review" && ed ? `<div class="row"><span class="spacer"></span><button class="link" id="dRemove">Remove from library</button></div>` : ""}`;
    const paintTags = () => {
      const cur = rows.get(id);
      const known = new Set(libraryWords(id).map((v) => v.word));
      $("#dTags").innerHTML = cur.tags.map((t, i) => `<span class="chip ${cur.yours ? "" : "proposed"} ${known.size && !known.has(t) ? "new" : ""}" title="${esc(lib.vocabulary.find((v) => v.word === t)?.means || (known.size ? "your own word, not in the vocabulary" : ""))}">${esc(t)}${ed ? `<button class="x" data-i="${i}" aria-label="Remove ${esc(t)}">×</button>` : ""}</span>`).join("") || '<span class="muted small">No tags yet.</span>';
      $("#dTags").querySelectorAll(".x").forEach((x) => (x.onclick = () => { const t = rows.get(id).tags.slice(); t.splice(+x.dataset.i, 1); edit(id, { tags: t }); paintTags(); }));
      $("#dCats").innerHTML = lib.categories.map((c) => `<button class="chip" aria-pressed="${cur.cats.includes(c)}" data-c="${c}" ${ed ? "" : "disabled"}>${c}</button>`).join("");
      $("#dCats").querySelectorAll("button").forEach((b) => (b.onclick = () => { const cs = rows.get(id).cats.slice(); const i = cs.indexOf(b.dataset.c); i >= 0 ? cs.splice(i, 1) : cs.push(b.dataset.c); edit(id, { categories: cs }); paintTags(); }));
      $("#dParts").innerHTML = Object.entries(lib.parts || {}).map(([p, what]) => `<button class="chip ${cur.parts.includes(p) && !cur.parts_yours ? "proposed" : ""}" aria-pressed="${cur.parts.includes(p)}" data-p="${esc(p)}" title="${esc(what)}" ${ed ? "" : "disabled"}>${esc(p)}</button>`).join("");
      $("#dParts").querySelectorAll("button").forEach((b) => (b.onclick = () => { const ps = rows.get(id).parts.slice(); const i = ps.indexOf(b.dataset.p); i >= 0 ? ps.splice(i, 1) : ps.push(b.dataset.p); edit(id, { parts: ps }); paintTags(); }));
    };
    paintTags();
    $("#dClose").onclick = closeCard;
    if (!ed) return openDrawer();
    $("#dStar").onclick = (e) => { const s = !rows.get(id).star; edit(id, { star: s }); e.target.textContent = s ? "★ Starred" : "☆ Star"; };
    $("#dWhy").oninput = (e) => edit(id, { why: e.target.value });
    // Looks right: what was proposed becomes yours, so the card leaves Check these.
    if ($("#dRight")) $("#dRight").onclick = () => { const k = rows.get(id); edit(id, { parts: k.parts, ...Object.fromEntries([["layout", k.layout], ["type", k.face], ["move", k.move]].filter(([, v]) => v)) }); closeCard(); toast(mode === "static" ? "Kept as it is, in this browser." : `Kept as it is. ${mode === "local" ? "Save" : "Save in this page"} to make it stick.`); };
    if ($("#dKeep")) $("#dKeep").onclick = () => { const k = rows.get(id); edit(id, { status: "active", tags: k.tags, ...(k.parts.length && !k.parts_yours ? { parts: k.parts } : {}) }); closeCard(); toast(mode === "static" ? "Kept, in this browser." : "Kept. Save to put it in your library."); };
    if ($("#dKeepPick")) $("#dKeepPick").onclick = () => { edit(id, { status: "active" }); closeCard(); toast(mode === "local" ? "Kept. It is yours now." : "Kept. Save in this page to make it stick."); };
    if ($("#dRemovePick")) $("#dRemovePick").onclick = () => { edit(id, { status: "removed" }); closeCard(); toast("Removed. It stays out, and is never picked again."); };
    if ($("#dLike")) $("#dLike").onclick = () => { edit(id, { status: "active" }); closeCard(); toast(mode === "local" ? "Liked. Save to bring it in: captured, measured, then tagged by looking." : "Liked. It is brought in when your edits are applied: captured, measured, then tagged."); };
    if ($("#dNo")) $("#dNo").onclick = () => { edit(id, { status: "removed" }); closeCard(); toast("No. Save, and it is never offered again."); };
    if ($("#dLayout")) $("#dLayout").onchange = (e) => edit(id, { layout: e.target.value });
    if ($("#dFace")) $("#dFace").onchange = (e) => edit(id, { type: e.target.value });
    if ($("#dMove")) $("#dMove").onchange = (e) => edit(id, { move: e.target.value });
    $("#dPick").onclick = (e) => { togglePick(id); const on = picked.has(String(id)); e.currentTarget.textContent = on ? "✓ Selected" : "Select"; e.currentTarget.setAttribute("aria-pressed", String(on)); renderGrid(false); };
    if ($("#dProj")) $("#dProj").onchange = (e) => edit(id, { projects: e.target.value.split(",").map((w) => w.trim()).filter(Boolean) });
    if ($("#dDrop")) $("#dDrop").onclick = () => { edit(id, { status: "removed" }); closeCard(); toast("Dropped. Save to take it out (nothing is deleted)."); };
    if ($("#dRemove")) $("#dRemove").onclick = (e) => { if (e.target.dataset.sure) { edit(id, { status: "removed" }); closeCard(); toast("Removed. Save to take it out (the card is kept, marked removed)."); } else { e.target.dataset.sure = "1"; e.target.textContent = "Click again to remove"; } };
    const inp = $("#dAdd"), sg = $("#dSugg");
    let on = 0, opts = [];
    const add = (t, part) => { t = t.trim().toLowerCase(); if (!t) return;
      // A part (hero, nav, footer…) typed here goes on as a part: parts show with the tags on a card.
      if (part || (lib.parts?.[t] && !lib.vocabulary.some((v) => v.word === t))) { const ps = rows.get(id).parts; if (!ps.includes(t)) edit(id, { parts: [...ps, t] }); inp.value = ""; sg.hidden = true; paintTags(); return; }
      const cur = rows.get(id).tags; if (!cur.includes(t)) edit(id, { tags: [...cur, t] }); inp.value = ""; sg.hidden = true; paintTags(); if (lib.vocabulary.length && !libraryWords(id).some((v) => v.word === t)) toast(`"${t}" is a new word: no other card uses it. It is kept as you typed it.`); };
    const paintSugg = () => { sg.innerHTML = opts.map((v, i) => `<button class="${i === on ? "on" : ""}" data-w="${esc(v.word)}" data-part="${v.part ? 1 : 0}"><b>${esc(v.word)}</b><span>${esc(v.field)}${v.means ? `: ${esc(v.means)}` : ""}</span></button>`).join(""); sg.querySelectorAll("button").forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); add(b.dataset.w, b.dataset.part === "1"); })); };
    inp.oninput = () => {
      const v = inp.value.trim().toLowerCase();
      const cur = rows.get(id).tags;
      const words = libraryWords(id);
      // The exact word first, then words that start with it, then the rest: a known word is never
      // pushed out of the list and offered as new.
      const rank = (x) => (x.word === v ? 0 : x.word.startsWith(v) ? 1 : x.word.includes(v) ? 2 : 3);
      opts = v ? words.filter((x) => (x.word.includes(v) || x.means?.toLowerCase().includes(v)) && !(x.part ? rows.get(id).parts : cur).includes(x.word)).sort((a, b) => rank(a) - rank(b)).slice(0, 10) : [];
      if (v && !cur.includes(v) && !words.some((x) => x.word === v)) opts.push({ word: v, field: "new word", means: "used on no card yet" });
      on = 0; sg.hidden = !opts.length; paintSugg();
    };
    inp.onkeydown = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); on = (on + (e.key === "ArrowDown" ? 1 : opts.length - 1)) % Math.max(1, opts.length); paintSugg(); }
      if (e.key === "Enter") { e.preventDefault(); add(opts[on]?.word || inp.value, opts[on]?.part); }
      if (e.key === "Escape") { sg.hidden = true; e.stopPropagation(); }
    };
    inp.onblur = () => setTimeout(() => (sg.hidden = true), 100);
    openDrawer();
  }
  // ------------------------------------------------------------------ a live website
  function openAdd() {
    if (!editable()) return toast("This library was opened from a file: it can be read and exported, not edited.");
    if (mode === "static" && !lib.cards.length) return toast("Open your library file first.");
    const A = $("#card");
    const how = { local: "They are captured now, on this machine (a few seconds each).", cloud: "They are kept in this page and captured when you tell Claude: bring in my library edits.", static: "They are kept in this browser and captured when you export edits and bring them in." }[mode];
    A.innerHTML = `
      <div class="row"><b>Add websites</b><span class="spacer"></span><button class="btn" id="dClose">Close</button></div>
      <p class="muted small">Live sites you want to keep. Each is captured full page and becomes a card that opens the site. ${how}</p>
      <div class="field"><label for="aUrls">Addresses, one per line</label><textarea id="aUrls" rows="6" placeholder="https://…&#10;https://…   (a why after a tab, if you like)" autocomplete="off" spellcheck="false"></textarea></div>
      <div class="field"><label for="aWhy">Why <span class="muted">(optional, for lines without one)</span></label><textarea id="aWhy" rows="2" placeholder="The move that makes it work"></textarea></div>
      <div class="row"><span class="muted small" id="aCount"></span><span class="spacer"></span><button class="btn primary" id="aGo">Add</button></div>
      ${storedAdds.length ? `<div class="field"><span class="lab">Waiting to be captured</span>${storedAdds.map((a) => `<div class="small">${esc(a.add)}</div>`).join("")}</div>` : ""}`;
    $("#dClose").onclick = closeCard;
    const norm = (u) => u.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/+$/, "");
    const parse = () => {
      const known = new Set([...rows.values()].filter((r) => r.site).map((r) => norm(r.site)).concat(storedAdds.map((a) => norm(a.add))));
      const why = $("#aWhy").value.trim();
      const ok = [], bad = [], dup = [];
      for (const line of $("#aUrls").value.split(/\r?\n/)) {
        const t = line.trim();
        if (!t || t.startsWith("#")) continue;
        const m = t.match(/^(\S+)(?:\t+|\s+[-–—]\s+)(.*)$/);
        const url = m ? m[1] : t.split(/\s+/)[0];
        if (!/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(url)) bad.push(url);
        else if (known.has(norm(url))) dup.push(url);
        else { known.add(norm(url)); ok.push({ add: url, why: (m && m[2].trim()) || why }); }
      }
      return { ok, bad, dup };
    };
    $("#aUrls").oninput = () => { const p = parse(); $("#aCount").textContent = [p.ok.length && `${p.ok.length} to add`, p.dup.length && `${p.dup.length} already in`, p.bad.length && `${p.bad.length} not an address`].filter(Boolean).join(" · "); };
    $("#aGo").onclick = async (e) => {
      const { ok, bad, dup } = parse();
      if (!ok.length) return toast(bad.length ? `Not an address: ${bad[0]}. Write it in full, starting with https://` : dup.length ? "Those sites are already in your library." : "Write at least one address.");
      e.target.disabled = true;
      e.target.textContent = mode === "local" ? `Capturing ${ok.length}…` : "Saving…";
      try {
        if (mode === "local") {
          const res = await fetch(`api/edits${location.search}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ edits: ok }) });
          const out = await res.json();
          if (!res.ok) throw new Error(out.error || res.statusText);
          if (!out.result.added?.length) throw new Error(out.result.warnings.join("; ") || "nothing was added");
          lib = out.view;
          base = new Map(lib.cards.map((r) => [r.id, r]));
          rebuildRows();
          F = { ...F, quick: "live" };
          renderAll(true);
          if (out.result.added.length === 1) openCard(out.result.added[0]); else closeCard();
          toast(`Added ${out.result.added.length}.${out.result.failed?.length ? ` Could not capture ${out.result.failed.length}: ${out.result.failed.join("; ")}` : ""} Tag them here, or ask Claude to tag them by looking.`, 8000);
        } else if (mode === "cloud" && db) {
          for (const a of ok) await db.collection("edits").doc(`add-${norm(a.add).replace(/[^a-z0-9]+/g, "-").slice(0, 80)}`).set({ edit: a, at: new Date().toISOString() });
          closeCard();
          toast(`Kept ${ok.length} in this page. Tell Claude: bring in my library edits, and they are captured and added.`, 7000);
        } else if (mode === "static") {
          storedAdds = [...storedAdds, ...ok];
          await keepLocal();
          renderNote();
          closeCard();
          toast(`Kept ${ok.length} in this browser. Export edits to have them captured and added.`, 7000);
        }
      } catch (err) {
        toast(`Not added: ${err.message || err}`, 8000);
        e.target.disabled = false;
        e.target.textContent = "Add";
      }
    };
    openDrawer();
    setTimeout(() => $("#aUrls").focus(), 50);
  }
  function openDrawer() { $("#drawer").hidden = false; $("#card").scrollTop = 0; }
  function closeCard() { $("#drawer").hidden = true; }

  // ------------------------------------------------------------------ export and files
  async function exportView() {
    const ids = new Set(list.map((r) => r.id));
    const out = { format: "taste-library", version: 1, name: `${lib.name}${list.length !== rows.size ? " (filtered)" : ""}`, made: new Date().toISOString(), cards: [...rows.values()].filter((r) => ids.has(r.id)), vocabulary: lib.vocabulary, parts: lib.parts, categories: lib.categories };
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
  // Static mode: what you changed in this browser, as one file `npm run dashboard -- --apply` reads.
  async function exportEdits() {
    const edits = [...stored.values(), ...storedAdds];
    if (!edits.length) return toast("No edits kept in this browser.");
    const text = JSON.stringify({ format: "taste-edits", version: 1, library: lib.name, made: new Date().toISOString(), edits }, null, 1);
    const filename = `taste-edits-${new Date().toISOString().slice(0, 10)}.json`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    $("#card").innerHTML = `
      <div class="row"><b>Edits exported</b><span class="spacer"></span><button class="btn" id="dClose">Close</button></div>
      <p class="small">${edits.length} edits went into <b>${esc(filename)}</b>. Bring them into your library with <code>npm run dashboard -- --apply ${esc(filename)}</code>, or hand the file to Claude.</p>
      <p class="muted small">${window.TASTE_BAKED ? "Once they are in and this site is rebuilt, they clear by themselves the next time you open it." : "Once they are in, open the new library file here and clear these, so they are not applied twice."}</p>
      <div class="row"><span class="spacer"></span><button class="btn" id="eClear">They are in my library: clear them</button></div>`;
    $("#dClose").onclick = closeCard;
    $("#eClear").onclick = async () => { stored = new Map(); storedAdds = []; await keepLocal(); rebuildRows(); renderNote(); renderAll(false); closeCard(); toast("Cleared."); };
    openDrawer();
  }
  async function openFile(file) {
    try {
      const v = JSON.parse(await file.text());
      if (v.format !== "taste-library" || !Array.isArray(v.cards)) throw new Error("this is not a Taste library file (one made with Export)");
      v.vocabulary ||= lib?.vocabulary || []; v.parts ||= lib?.parts || {};
      for (const r of v.cards) r.parts ||= []; v.categories ||= lib?.categories || [];
      v.name ||= file.name;
      if (mode === "static" && !window.TASTE_BAKED) {
        // The file becomes this browser's library, kept until another one is opened.
        if (pending.size) toast("Your unsaved changes were set aside.");
        const kept = await idb.set("library", v);
        useView(v);
        if (stored.size || storedAdds.length) toast(`Opened. ${stored.size + storedAdds.length} edits kept from before still apply: export or clear them.`, 7000);
        else toast(kept ? `Opened ${v.name}. It stays in this browser.` : `Opened ${v.name}, for this visit only (this browser does not let the page store it).`, 6000);
        return;
      }
      opened.push({ name: v.name, view: v, prevMode: mode });
      if (pending.size) toast("Your unsaved changes in the other library were set aside.");
      if (!window.__home) window.__home = { lib, mode };
      mode = "file";
      useView(v);
    } catch (e) { toast(`Could not open ${file.name}: ${e.message}`); }
  }

  // ------------------------------------------------------------------ wiring
  $("#q").oninput = (e) => { F.q = e.target.value.trim(); renderAll(true); };
  $("#addBtn").onclick = openAdd;
  $("#selBtn").onclick = () => { selecting = !selecting; if (!selecting && onlyPicked && !picked.size) onlyPicked = false; renderGrid(false); renderSel(); if (selecting) toast(phone.matches ? "Tap cards to select them. Then Edit, or Copy for Claude." : "Click cards to select them; shift-click picks a run. Then Edit, or Copy for Claude."); };
  $("#selShow").onclick = () => { onlyPicked = !onlyPicked; renderAll(true); };
  $("#selClear").onclick = () => { picked = new Set(); savePicked(); onlyPicked = false; renderAll(false); renderGrid(true); toast("Selection cleared."); };
  $("#selCopy").onclick = copyPicked;
  $("#selEdit").onclick = openBulk;
  $("#selAll").onclick = () => { for (const r of list) picked.add(String(r.id)); savePicked(); renderGrid(false); renderSel(); };
  $("#selShare").onclick = sharePicked;
  // The quick finds and the filters you have on stay in view under the top bar as you scroll.
  const topBar = $("header.top");
  const setTop = () => document.documentElement.style.setProperty("--top", getComputedStyle(topBar).position === "sticky" ? `${topBar.getBoundingClientRect().height}px` : "0px");
  new ResizeObserver(setTop).observe(topBar);
  window.addEventListener("resize", setTop);
  $("#editsBtn").onclick = exportEdits;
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
    if (e.key === "Escape") { closeCard(); if (phone.matches && $("#filters").open) openSheet(false); }
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); $("#q").focus(); }
  });
  // On a phone the filters are a sheet opened from the top bar, and the rarer tools sit behind its "more" button.
  const phone = window.matchMedia("(max-width: 820px)");
  let sheetFrom = "";
  function openSheet(on) {
    $("#filters").open = on;
    $("#sheetScrim").hidden = !on;
    document.documentElement.classList.toggle("sheet-open", on);
    $("#filtersBtn").setAttribute("aria-expanded", String(on));
    if (on) { sheetFrom = activeNames().join("|"); $("#filters").scrollTop = 0; topBar.classList.remove("more"); $("#moreBtn").setAttribute("aria-expanded", "false"); }
    else if (activeNames().join("|") !== sheetFrom) window.scrollTo({ top: 0 });
  }
  const fitFilters = () => { $("#q").placeholder = phone.matches ? "Search why, tags, parts" : "Search why, tags, parts, id   ( / )"; if (phone.matches) openSheet(false); else { $("#filters").open = true; $("#sheetScrim").hidden = true; document.documentElement.classList.remove("sheet-open"); } };
  phone.addEventListener("change", fitFilters);
  fitFilters();
  $("#filtersBtn").onclick = () => openSheet(!$("#filters").open);
  $("#sheetDone").onclick = () => openSheet(false);
  $("#sheetScrim").onclick = () => openSheet(false);
  $("#sheetClear").onclick = clearFilters;
  $("#moreBtn").onclick = (e) => { const on = topBar.classList.toggle("more"); e.currentTarget.setAttribute("aria-expanded", String(on)); };
  load();
})();

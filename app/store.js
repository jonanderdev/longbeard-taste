// The state of the page, and every way it loads and saves. One page, four ways to run:
//   local  served by `npm run dashboard`: edits are saved straight into library/ on this machine
//   cloud  published as a private Claude page (`npm run dashboard -- --build`): each edit is saved
//          to the page's own store as it is made, until an agent brings them in (`--apply`)
//   static hosted anywhere with no library inside (`npm run dashboard -- --static`, e.g. Netlify):
//          you open a library file, it stays in this browser (IndexedDB) with your edits, and
//          Export edits hands them to `npm run dashboard -- --apply`. A private copy of it, built
//          with the library beside it (library.json, at the hosting's secret path), loads that
//          instead; your edits still stay in this browser until exported
//   file   a library file opened on a local or cloud page: read and export only
//
// Components read S through useStore() and call the functions below; each change calls changed().
const KIND_NAMES = { site: "Website", app: "App", poster: "Poster", print: "Print", packaging: "Packaging", object: "Object", type: "Type", illustration: "Illustration", brand: "Brand" };
const STATE_NAMES = { phone: "On a phone", menu: "Menu open", entry: "On entry", scroll: "Scrolling" };
const READ_ONLY = "This library was opened from a file: it can be read and exported, not edited.";

const S = {
  mode: ["cloud", "static"].includes(window.TASTE_MODE) ? window.TASTE_MODE : "local",
  phase: "loading",          // loading | ready | error | open (static, no library opened yet)
  error: "",
  lib: null,                 // the view: { name, cards, vocabulary, parts, categories, ... }
  base: new Map(),           // id → row as loaded
  rows: new Map(),           // id → row as shown (edits applied, removed left out)
  pending: new Map(),        // id → edit not saved yet (local: until Save)
  stored: new Map(),         // cloud and static: edits kept in the page or this browser, not in the library yet
  storedAdds: [],            // cloud and static: websites to add, captured when brought in
  thumbs: {},                // cloud: id → data URI
  libraries: [],             // local: other libraries the server knows
  opened: [],                // libraries opened from files: { name, view }
  home: null,                // the library and mode before a file was opened
  fromFile: false,           // the library shown was opened from a file (no states/ beside it)
  note: "",                  // a message about this mode that overrides the computed one
  db: null, downloads: null, // cloud: the page's store and downloads
  selected: new Set(ls.get("taste.selected", []).map(String)),
  F: null,                   // the filters (filters.js: blank())
  sort: "new",
  cols: ls.get("taste.cols", 4),
  panel: null,               // which drawer or sheet is open (panels.js)
  panelInfo: null,           // what that panel needs (Edits exported: the file's name and count)
  toast: null,               // { text, at }
};

const listeners = new Set();
let version = 0;
function changed() { version++; for (const f of listeners) f((n) => n + 1); }
// A component that renders from S. A change between its render and its subscribing (a fast load,
// a failed fetch) is caught up at once, so no screen is left behind.
function useStore() {
  const [, set] = useState(0);
  const seen = useRef(version);
  seen.current = version;
  useEffect(() => {
    listeners.add(set);
    if (seen.current !== version) set((n) => n + 1);
    return () => listeners.delete(set);
  }, []);
  return S;
}

let toastT;
function toast(text, ms = 4200) {
  S.toast = { text, at: Date.now() };
  changed();
  clearTimeout(toastT);
  toastT = setTimeout(() => { S.toast = null; changed(); }, ms);
}

const editable = () => S.mode !== "file";
const isChanged = (id) => S.pending.has(id) || S.stored.has(String(id));
// A card's picture: inside the row (a file's own pictures), the page's thumbs (a cloud page, even
// once it is read only), its pin, or served.
const picOf = (r, big) => (r.pic ? r.pic : S.thumbs[r.id] ? S.thumbs[r.id] : S.lib?.thumbs ? "" : r.thumb ? (big && r.big) || r.thumb : S.mode === "static" || S.mode === "file" ? "" : `pictures/${encodeURIComponent(r.id)}`);
// A card's lead picture, on the wall and its page: a crop of one of its parts when it has one
// (the part filtered or searched for, else its own main part), shown at its own shape; else its picture.
const leadPicture = (r) => {
  const parts = S.lib?.parts || {};
  const crops = statesOf(r).filter((s) => parts[s.k] && !/\.mp4$/i.test(s.file));
  // With a part filter on (a row pill or the Parts list), its picture of that part leads; else a
  // part named in the search ("menu", "footers").
  const want = S.F?.row?.key === "part" ? S.F.row.value : S.F?.part;
  const typed = String(S.F?.q || "").toLowerCase().split(/\s+/).map((w) => w.replace(/s$/, "")).filter(Boolean);
  // Else the card's own main part: the first of its parts, in its order, that has a picture.
  const own = (r.parts || []).map((k) => crops.find((s) => s.k === k)).find(Boolean);
  const crop = (want && crops.find((s) => s.k === want)) || crops.find((s) => typed.includes(s.k)) || own || crops[0];
  // q: the picture's shape (height over width) when the library knows it, so its place holds.
  return crop ? { src: stateSrc(crop.file), part: crop.k, q: crop.q || null } : { src: picOf(r), part: null, q: r.w && r.h ? r.h / r.w : r.q || null };
};
// A card's other pictures (part crops, phone, menu, scroll) sit in pictures/ (served) or states/
// (a cloud page, a private copy). A library opened from a file, or a hosted page's own library,
// has no states/ beside it: there a card shows only its own picture.
const hasStates = () => !S.fromFile && !(S.mode === "static" && !window.TASTE_BAKED);
const statesOf = (r) => (hasStates() ? r.states || [] : []);
const stateSrc = (file) => (S.mode === "local" ? `pictures/${encodeURIComponent(file.replace(/\.\w+$/, ""))}` : `states/${encodeURIComponent(file)}`);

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
const keepLocal = () => idb.set("edits", { edits: [...S.stored.values()], adds: S.storedAdds });

// ------------------------------------------------------------------------------------ edits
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
  S.rows = new Map();
  for (const [id, r0] of S.base) {
    let r = r0;
    if (S.stored.has(String(id))) r = applyEdit(r, S.stored.get(String(id)));
    if (S.pending.has(id)) r = applyEdit(r, S.pending.get(id));
    if (r.status !== "removed") S.rows.set(id, r);
  }
}
// One change to one card. In a hosted page every change is kept in this browser at once, and on the
// Claude page in the page's store: nothing to press, nothing lost on a reload. Locally it waits in the
// save bar for Save (writing the library is the owner's call).
const savesAsMade = () => S.mode === "static" || (S.mode === "cloud" && !!S.db);
// typing: a field that edits as you type (Why): the page follows each key, the save waits for a
// pause or for the field to let go (saveTyped), so a store is not written once per key.
let typedT;
function edit(id, patch, { typing = false } = {}) {
  if (!editable()) return toast(READ_ONLY);
  S.pending.set(id, { ...(S.pending.get(id) || { id }), ...patch });
  rebuildRows();
  changed();
  clearTimeout(typedT);
  if (!savesAsMade()) return;
  if (typing) typedT = setTimeout(saveTyped, 1500);
  else save({ quiet: true });
}
function saveTyped() { clearTimeout(typedT); if (savesAsMade() && S.pending.size) save({ quiet: true }); }
window.addEventListener("pagehide", saveTyped);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveTyped(); });
// One change to many cards at once (the selection's Edit and Remove): one render, one save.
function editMany(ids, patchOf) {
  if (!editable()) return toast(READ_ONLY);
  for (const id of ids) {
    const r = S.rows.get(id);
    const patch = r && patchOf(r);
    if (patch) S.pending.set(id, { ...(S.pending.get(id) || { id }), ...patch });
  }
  rebuildRows();
  changed();
  if (savesAsMade()) save({ quiet: true });
}
function discard() { S.pending = new Map(); rebuildRows(); changed(); toast("Changes discarded."); }

// Every word a tag can take: the vocabulary, then the words already on any card in the
// library (all of it, whatever the filters show), most used first, then the parts.
function libraryWords(skipId) {
  const used = new Map();
  for (const r of S.rows.values()) if (String(r.id) !== String(skipId)) for (const t of r.tags || []) used.set(t, (used.get(t) || 0) + 1);
  const inVocab = new Set(S.lib.vocabulary.map((v) => v.word));
  const own = [...used].filter(([t]) => !inVocab.has(t)).sort((a, b) => b[1] - a[1])
    .map(([word, n]) => ({ word, field: "your word", means: `on ${n} card${n === 1 ? "" : "s"}` }));
  const parts = Object.entries(S.lib.parts || {}).map(([word, means]) => ({ word, field: "part", means, part: true }));
  return [...S.lib.vocabulary, ...own, ...parts];
}

// ------------------------------------------------------------------------------------ loading
async function load() {
  S.phase = "loading";
  S.error = "";
  changed();
  if (S.mode === "static") return loadStatic();
  const sp = new URLSearchParams(location.search);
  try {
    let v;
    if (S.mode === "cloud") {
      const res = await fetch("library.json");
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      v = await res.json();
    } else {
      const res = await fetch(`api/library${sp.get("lib") ? `?lib=${encodeURIComponent(sp.get("lib"))}` : ""}`);
      if (!res.ok) throw new Error(await res.text());
      v = await res.json();
      try { S.libraries = await (await fetch("api/libraries")).json(); } catch { S.libraries = []; }
    }
    useView(v);
  } catch (err) {
    return failed(err);
  }
  if (S.mode === "cloud") { loadThumbs(); connectCloud(); }
}
function failed(err) {
  S.phase = "error";
  S.error = String(err?.message || err);
  changed();
}
async function loadStatic() {
  const e = await idb.get("edits");
  S.stored = new Map((e?.edits || []).map((x) => [String(x.id), x]));
  S.storedAdds = e?.adds || [];
  if (window.TASTE_BAKED) {
    try {
      const res = await fetch("library.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const v = await res.json();
      if (dropApplied(v)) await keepLocal();
      return useView(v);
    } catch (err) {
      return failed(err);
    }
  }
  const v = await idb.get("library");
  if (v?.cards) return useView(v);
  S.lib = { name: "", cards: [], vocabulary: [], parts: {}, categories: [] };
  S.base = new Map();
  rebuildRows();
  S.phase = "open";
  changed();
}
// A private copy's library is rebuilt after your edits are brought in: the edits kept in this
// browser that it already holds are dropped, so they are not waiting twice.
const SAME = ["why", "tags", "cats", "star", "parts", "status", "projects", "layout", "face", "move", "yours", "parts_yours", "fields_yours"];
const normUrl = (u) => String(u).toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/+$/, "");
function dropApplied(v) {
  const byId = new Map(v.cards.map((r) => [String(r.id), r]));
  const sites = new Set(v.cards.filter((r) => r.site).map((r) => normUrl(r.site)));
  const before = S.stored.size + S.storedAdds.length;
  for (const [id, e] of S.stored) {
    const r = byId.get(id);
    if (r && SAME.every((k) => JSON.stringify(applyEdit(r, e)[k]) === JSON.stringify(r[k]))) S.stored.delete(id);
  }
  S.storedAdds = S.storedAdds.filter((a) => !sites.has(normUrl(a.add)));
  return S.stored.size + S.storedAdds.length !== before;
}
function useView(v) {
  S.lib = v;
  S.base = new Map(v.cards.map((r) => [r.id, r]));
  S.pending = new Map();
  rebuildRows();
  S.phase = "ready";
  changed();
}
async function loadThumbs() {
  for (let i = 0; i < (S.lib.thumbs || 0); i++) {
    try {
      Object.assign(S.thumbs, await (await fetch(`thumbs-${i}.json`)).json());
      changed();
    } catch { /* the cards show without a picture */ }
  }
}
async function connectCloud() {
  const claude = window.claude;
  if (!claude?.use) { S.note = "Read only outside Claude"; S.mode = "file"; return changed(); }
  S.db = await claude.use("db");
  S.downloads = await claude.use("downloads");
  if (!S.db) { S.mode = "file"; S.note = "Saving is not available here: read and export only"; return changed(); }
  S.db.collection("edits").onSnapshot((snap) => {
    S.stored = new Map();
    S.storedAdds = [];
    for (const d of snap.docs) {
      const e = d.data()?.edit;
      if (!e) continue;
      if (e.id !== undefined) S.stored.set(String(e.id), e);
      else if (typeof e.add === "string") S.storedAdds.push(e);
    }
    rebuildRows();
    changed();
  }, () => { S.note = "Could not read the edits saved in this page. Reload to try again"; changed(); });
}

// What this mode has to say, short: shown after the count. Edits waiting outside the library are
// counted for the "···" menu's Export edits (static) and the note (cloud).
function noteText() {
  if (S.note) return S.note;
  const waiting = S.stored.size + S.storedAdds.length;
  if (S.mode === "file") return `Opened from a file: read and export only`;
  if (S.mode === "cloud" && waiting) return `${plural(waiting, "edit", "edits")} saved in this page, not in your library yet`;
  if (S.mode === "static" && waiting) return `${plural(waiting, "edit", "edits")} kept in this browser, not in your library yet`;
  return "";
}
const waitingEdits = () => S.stored.size + S.storedAdds.length;

// ------------------------------------------------------------------------------------ saving
let saving = false;
async function save({ quiet = false } = {}) {
  const edits = [...S.pending.values()];
  if (!edits.length || saving) return;
  saving = true;
  try {
    if (S.mode === "static") {
      for (const e of edits) S.stored.set(String(e.id), { ...(S.stored.get(String(e.id)) || {}), ...e });
      S.pending = new Map();
      const kept = await keepLocal();
      rebuildRows();
      changed();
      if (!kept) toast("Kept for this visit only: this browser does not let the page store anything.", 7000);
      else if (!quiet) toast(`Kept ${plural(edits.length, "edit", "edits")} in this browser. Export edits when you want them in your library.`, 7000);
    } else if (S.mode === "local") {
      const res = await fetch(`api/edits${location.search}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ edits }) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || res.statusText);
      S.lib = out.view;
      S.base = new Map(S.lib.cards.map((r) => [r.id, r]));
      // Only what went out leaves the save bar: an edit made while saving waits, on the new base.
      for (const e of edits) if (S.pending.get(e.id) === e) S.pending.delete(e.id);
      rebuildRows();
      changed();
      toast(`Saved ${plural(out.result.cards.length, "card", "cards")} to the library.${out.result.warnings.length ? ` ${out.result.warnings.join("; ")}` : ""}`, 7000);
    } else if (S.db) {
      for (const e of edits) {
        const prev = S.stored.get(String(e.id));
        await S.db.collection("edits").doc(`card-${e.id}`).set({ edit: { ...(prev || {}), ...e }, at: new Date().toISOString() });
      }
      for (const e of edits) S.stored.set(String(e.id), { ...(S.stored.get(String(e.id)) || {}), ...e });
      for (const e of edits) if (S.pending.get(e.id) === e) S.pending.delete(e.id);
      rebuildRows();
      changed();
      if (!quiet) toast(`Saved ${plural(edits.length, "edit", "edits")} in this page. To put them in your library, tell Claude: bring in my library edits.`, 7000);
    }
  } catch (err) {
    toast(`Not saved: ${err.message || err}. Your edits are still here; try Save again.`, 8000);
  } finally {
    saving = false;
  }
  // Edits made while this save was on its way (a hosted or Claude page saves as you type) go next.
  if (savesAsMade() && S.pending.size) save({ quiet: true });
}

// Websites to add (the Add websites drawer): parse the lines, then add them the way this mode can.
function parseSites(text, why = "") {
  const known = new Set([...S.rows.values()].filter((r) => r.site).map((r) => normUrl(r.site)).concat(S.storedAdds.map((a) => normUrl(a.add))));
  const ok = [], bad = [], dup = [];
  for (const line of String(text).split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const m = t.match(/^(\S+)(?:\t+|\s+[-–—]\s+)(.*)$/);
    const url = m ? m[1] : t.split(/\s+/)[0];
    if (!/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(url)) bad.push(url);
    else if (known.has(normUrl(url))) dup.push(url);
    else { known.add(normUrl(url)); ok.push({ add: url, why: (m && m[2].trim()) || why.trim() }); }
  }
  return { ok, bad, dup };
}
// What happens next to the sites, in this mode: one line under Add websites' fields.
function addNext(n) {
  const they = n === 1 ? "It is" : "They are";
  if (S.mode === "local") return `${they} captured now, on this machine, a few seconds each.`;
  if (S.mode === "cloud") return `${they} kept in this page and captured when an agent brings in your library edits.`;
  return `${they} kept in this browser and captured when an agent brings in your exported edits.`;
}
// Returns the ids added (local), or [] when they were kept to be added later.
async function addSites(ok) {
  if (!editable()) { toast(READ_ONLY); return null; }
  if (S.mode === "local") {
    const res = await fetch(`api/edits${location.search}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ edits: ok }) });
    const out = await res.json();
    if (!res.ok) throw new Error(out.error || res.statusText);
    if (!out.result.added?.length) throw new Error(out.result.warnings.join("; ") || "nothing was added");
    S.lib = out.view;
    S.base = new Map(S.lib.cards.map((r) => [r.id, r]));
    rebuildRows();
    changed();
    toast(`Added ${out.result.added.length}.${out.result.failed?.length ? ` Could not capture ${out.result.failed.length}: ${out.result.failed.join("; ")}` : ""} Tag them here, or ask Claude to tag them by looking.`, 8000);
    return out.result.added;
  }
  if (S.mode === "cloud" && S.db) {
    for (const a of ok) await S.db.collection("edits").doc(`add-${normUrl(a.add).replace(/[^a-z0-9]+/g, "-").slice(0, 80)}`).set({ edit: a, at: new Date().toISOString() });
    toast(`Kept ${ok.length} in this page. Tell Claude: bring in my library edits, and they are captured and added.`, 7000);
    return [];
  }
  if (S.mode === "static") {
    S.storedAdds = [...S.storedAdds, ...ok];
    await keepLocal();
    changed();
    toast(`Kept ${ok.length} in this browser. Export edits to have them captured and added.`, 7000);
    return [];
  }
  return null;
}

// ------------------------------------------------------------------------------------ export and files
function download(text, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// Export: what the wall shows (all, or the filtered view), one press.
async function exportView(list) {
  const ids = new Set(list.map((r) => r.id));
  const all = [...S.rows.values()];
  const out = { format: "taste-library", version: 1, name: `${S.lib.name}${list.length !== all.length ? " (filtered)" : ""}`, made: new Date().toISOString(), cards: all.filter((r) => ids.has(r.id)), vocabulary: S.lib.vocabulary, parts: S.lib.parts, categories: S.lib.categories };
  const text = JSON.stringify(out, null, 1);
  const filename = `${String(S.lib.name || "library").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${list.length}.json`;
  if (S.downloads || (S.mode === "cloud" && window.claude)) {
    if (!S.downloads) return toast("Export is not available here.");
    try { await S.downloads.save({ filename, data: new Blob([text], { type: "application/json" }) }); toast(`Exported ${plural(list.length, "reference", "references")}.`); }
    catch (e) { if (e?.code !== "declined") toast(`Not exported: ${e?.message || e?.code || e}`); }
    return;
  }
  download(text, filename);
  toast(`Exported ${plural(list.length, "reference", "references")} as ${filename}.`);
}
// Static mode: what you changed in this browser, as one file `npm run dashboard -- --apply` reads.
function exportEdits() {
  const edits = [...S.stored.values(), ...S.storedAdds];
  if (!edits.length) { toast("No edits kept in this browser."); return null; }
  const text = JSON.stringify({ format: "taste-edits", version: 1, library: S.lib.name, made: new Date().toISOString(), edits }, null, 1);
  const filename = `taste-edits-${new Date().toISOString().slice(0, 10)}.json`;
  download(text, filename);
  toast(`${plural(edits.length, "edit", "edits")} went into ${filename}. Bring them in with npm run dashboard -- --apply ${filename}, or hand the file to Claude.`, 9000);
  return { count: edits.length, filename };
}
async function clearStoredEdits() {
  S.stored = new Map();
  S.storedAdds = [];
  await keepLocal();
  rebuildRows();
  changed();
  toast("Cleared.");
}
async function openFile(file) {
  try {
    const v = JSON.parse(await file.text());
    if (v.format !== "taste-library" || !Array.isArray(v.cards)) throw new Error("this is not a Taste library file (one made with Export)");
    v.vocabulary ||= S.lib?.vocabulary || []; v.parts ||= S.lib?.parts || {};
    for (const r of v.cards) r.parts ||= []; v.categories ||= S.lib?.categories || [];
    v.name ||= file.name;
    if (S.mode === "static" && !window.TASTE_BAKED) {
      // The file becomes this browser's library, kept until another one is opened.
      if (S.pending.size) toast("Your unsaved changes were set aside.");
      const kept = await idb.set("library", v);
      useView(v);
      if (S.stored.size || S.storedAdds.length) toast(`Opened. ${S.stored.size + S.storedAdds.length} edits kept from before still apply: export or clear them.`, 7000);
      else toast(kept ? `Opened ${v.name}. It stays in this browser.` : `Opened ${v.name}, for this visit only (this browser does not let the page store it).`, 6000);
      return;
    }
    S.opened.push({ name: v.name, view: v });
    if (S.pending.size) toast("Your unsaved changes in the other library were set aside.");
    if (!S.home) S.home = { lib: S.lib, mode: S.mode };
    S.mode = "file";
    S.fromFile = true;
    useView(v);
  } catch (e) { toast(`Could not open ${file.name}: ${e.message}`); }
}
// Switch library (the "···" menu): another the server knows (local), a file opened before, or back home.
function switchLibrary(key) {
  if (key.startsWith("file:")) { S.mode = "file"; S.fromFile = true; return useView(S.opened[+key.slice(5)].view); }
  if (S.home && S.mode === "file") { S.mode = S.home.mode; S.fromFile = false; useView(S.home.lib); if (key === (new URLSearchParams(location.search).get("lib") || "")) return; }
  if (S.mode === "local") {
    if (S.pending.size) return toast("Save or discard your changes first.");
    location.search = key ? `?lib=${encodeURIComponent(key)}` : "";
  }
}

// ------------------------------------------------------------------------------------ the selection
const saveSelected = () => ls.set("taste.selected", [...S.selected]);
function toggleSelected(id) {
  id = String(id);
  S.selected.has(id) ? S.selected.delete(id) : S.selected.add(id);
  saveSelected();
  changed();
}
// Selecting: a selection that is not empty is the selecting state (every brick shows its circle, a
// click or tap selects, the bar shows). Shift picks the run from the last card picked, in the order
// of the list it was picked in.
let lastPicked = null;
function pick(id, { shift = false, list = null } = {}) {
  id = String(id);
  const order = (list || []).map((r) => String(r.id));
  const i = order.indexOf(id), j = order.indexOf(lastPicked);
  if (shift && i >= 0 && j >= 0) {
    for (const x of order.slice(Math.min(i, j), Math.max(i, j) + 1)) S.selected.add(x);
    lastPicked = id;
    saveSelected();
    return changed();
  }
  toggleSelected(id);
  if (S.selected.has(id)) lastPicked = id;
}
const selecting = () => selectedIds().length > 0;
function selectAll(list) { for (const r of list) S.selected.add(String(r.id)); saveSelected(); changed(); }
function clearSelected() { S.selected = new Set(); lastPicked = null; saveSelected(); changed(); }
// The selected cards still in the library (a removed one drops out of every count).
const selectedIds = () => [...S.selected].filter((id) => S.rows.has(id));
// Remove (the selection bar and Edit several): marked removed, never deleted; they leave the selection.
function removeCards(ids) {
  if (!editable()) return toast(READ_ONLY);
  editMany(ids, () => ({ status: "removed" }));
  for (const id of ids) S.selected.delete(String(id));
  saveSelected();
  changed();
  toast(S.mode === "local" ? `Removed ${ids.length}. Save to take them out (the cards are kept, marked removed).` : `Removed ${ids.length}, ${S.mode === "static" ? "in this browser" : "in this page"} (the cards are kept, marked removed).`, 6000);
}

// What Claude gets: the links and your whys, which any agent can use, and the ids, which an agent
// with your Taste library exports as a references folder.
function selectedText(ids = selectedIds()) {
  const refs = ids.map((id) => S.base.get(id) || S.rows.get(id)).filter(Boolean);
  const lines = refs.map((r) => `- ${r.site || r.link || "(no link)"}${r.why ? ` — ${r.why}` : ""} [${r.id}]`);
  return [`References I picked from my Taste library (${refs.length}):`, ...lines, "", `Taste ids: ${refs.map((r) => r.id).join(",")}`, `(With Taste: taste_export with these ids, or npm run -s taste -- export --ids ${refs.map((r) => r.id).join(",")} --out <dir>)`].join("\n");
}
// Copy for Claude: true when it reached the clipboard; else the caller shows the text to copy by hand.
async function copySelected() {
  try { await navigator.clipboard.writeText(selectedText()); toast(`Copied ${selectedIds().length} references. Paste them to Claude.`); return true; }
  catch { return false; }
}

function setCols(n) { S.cols = n; ls.set("taste.cols", n); changed(); }

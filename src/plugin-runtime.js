// Runs inside Figma (use_figma, the Plugin API). outbox.mjs puts `const PAGE_ID = …; const OPS = […];`
// in front of this file and sends the whole as one call. Every op is safe to run twice: each
// one looks before it writes, and does nothing when the board already is as asked.
//
// Ops:
//   { t: "cap", n, s }            the caption text node "taste" under card n reads s
//   { t: "rec", n, r }            card n's shared plugin data taste/record is r
//   { t: "sec", fam, name, desc } a family section "<fam> · <name>" exists (made like the others)
//   { t: "inbox", name }          the Inbox section exists
//   { t: "new", id, key, to, name, h, why, tags, cats, meta, gif, s, r }   a card exists in section `to`
//   { t: "mv", n, to, from }      card n sits in section `to` (a section name, or "<fam> ·" prefix)
//   { t: "mv", n, to, from, lp }  …and `lp`: the page the card is on now, loaded first (a move across pages)
//   { t: "del", kind, n, id }     remove an empty section (kind "section") or page ("page"), or a duplicate
//                                 card the user asked to drop ("card": its record id must be `id`). A
//                                 section or page holding any card is never removed.
//   { t: "name", n, was, name, title, desc }  a family section still named `was` ("F07 · unnamed") takes
//                                 the proposed name; its title and subtitle change only while they
//                                 still show the placeholders. Renamed by you: left as it is.
//   { t: "bal", n, cols, order }  section n's masonry has `cols` columns, its cards dealt in `order`
//                                 (card node ids) to the shortest column; the section fits its content
//   { t: "layout", ids, maxW, gap, x, y }  the sections in `ids` packed in rows, `gap` apart, wrapping
//                                 at maxW, on the sizes they have now
//   { t: "tags", n, was, s }      card n's tags line reads s: the one-off, approved migration of your
//                                 tags lines. Written only if the line still reads exactly `was`, so an
//                                 edit made since the run is never overwritten.
// Never: deletes a node, edits a text node that is not "taste", or moves a card whose current
// section is not in `from` (the Inbox and family sections, unless a regroup was approved).
const R = { done: 0, same: 0, made: {}, moved: [], failed: [] };
const page = await figma.getNodeByIdAsync(PAGE_ID);
if (!page || page.type !== "PAGE") return { error: `no page ${PAGE_ID}` };
await figma.setCurrentPageAsync(page);
for (const id of [...new Set(OPS.map((o) => o.lp).filter(Boolean))]) {
  const other = await figma.getNodeByIdAsync(id);
  if (other && other.type === "PAGE") await other.loadAsync();
}
await figma.loadFontAsync({ family: "Inter", style: "Regular" });
await figma.loadFontAsync({ family: "Inter", style: "Medium" });
await figma.loadFontAsync({ family: "Inter", style: "Semi Bold" });

const GREY = { r: 0.42, g: 0.45, b: 0.5 };
const INK = { r: 0.1, g: 0.1, b: 0.1 };
const sectionOf = (n) => {
  let s = n.parent;
  while (s && s.type !== "SECTION") s = s.parent;
  return s;
};
const sections = () => page.children.filter((c) => c.type === "SECTION");
const findSection = (to) => sections().find((s) => s.name === to || (to.endsWith(" ·") && s.name.startsWith(`${to} `)) || s.name.startsWith(`${to} · `));

function text(name, chars, style, size, color, extra = {}) {
  const t = figma.createText();
  t.name = name;
  t.fontName = { family: "Inter", style };
  t.fontSize = size;
  t.fills = [{ type: "SOLID", color }];
  t.characters = chars;
  Object.assign(t, extra);
  return t;
}
function fillWidth(t, parent) {
  parent.appendChild(t);
  t.textAutoResize = "HEIGHT";
  t.layoutSizingHorizontal = "FILL";
  return t;
}

// The same skeleton the board's sections have: content > header (title, subtitle) + masonry > col 1…6.
function makeSection(name, title, subtitle) {
  const all = sections();
  const right = all.reduce((x, s) => Math.max(x, s.x + s.width), 0);
  const s = figma.createSection();
  s.name = name;
  s.x = all.length ? right + 240 : 0;
  s.y = 0;
  s.fills = [{ type: "SOLID", color: { r: 0.97, g: 0.97, b: 0.96 } }];
  const content = figma.createAutoLayout("VERTICAL", { name: "content", itemSpacing: 48 });
  content.fills = [];
  s.appendChild(content);
  content.x = 80;
  content.y = 80;
  const header = figma.createAutoLayout("VERTICAL", { name: "header", itemSpacing: 12 });
  header.fills = [];
  content.appendChild(header);
  header.appendChild(text("title", title, "Semi Bold", 72, INK));
  header.appendChild(text("subtitle", subtitle, "Regular", 20, { r: 0.45, g: 0.45, b: 0.43 }));
  const masonry = figma.createAutoLayout("HORIZONTAL", { name: "masonry", itemSpacing: 24 });
  masonry.fills = [];
  content.appendChild(masonry);
  for (let i = 1; i <= 6; i++) {
    const col = figma.createAutoLayout("VERTICAL", { name: `col ${i}`, itemSpacing: 40 });
    col.fills = [];
    masonry.appendChild(col);
    col.resize(300, 10);
    col.layoutSizingHorizontal = "FIXED";
    col.layoutSizingVertical = "HUG";
  }
  fit(s);
  return s;
}
// A section does not grow with what is in it: keep it 80 px around its content.
function fit(s, pad) {
  const content = s.children.find((c) => c.name === "content");
  if (!content) return;
  const p = pad ?? Math.max(0, Math.round(content.x));
  s.resizeWithoutConstraints(content.width + 2 * p, content.height + 2 * p);
}
function shortestColumn(s) {
  const content = s.children.find((c) => c.name === "content");
  const masonry = content && content.children.find((c) => c.name === "masonry");
  const cols = masonry ? masonry.children.filter((c) => c.type === "FRAME" && /^col \d+$/.test(c.name)) : [];
  return cols.sort((a, b) => a.height - b.height)[0] || null;
}
function caption(card, s) {
  let t = card.children.find((c) => c.type === "TEXT" && c.name === "taste");
  if (t && t.characters === s) return false;
  if (!t) t = fillWidth(text("taste", s, "Regular", 10, GREY, { lineHeight: { unit: "PERCENT", value: 140 } }), card);
  else t.characters = s;
  return true;
}
function record(card, r) {
  if (card.getSharedPluginData("taste", "record") === r) return false;
  card.setSharedPluginData("taste", "record", r);
  return true;
}

for (const op of OPS) {
  try {
    if (op.t === "cap" || op.t === "rec") {
      const card = await figma.getNodeByIdAsync(op.n);
      if (!card || card.type !== "FRAME") throw new Error("no such card");
      const changed = op.t === "cap" ? caption(card, op.s) : record(card, op.r);
      changed ? R.done++ : R.same++;
    } else if (op.t === "inbox" || op.t === "sec") {
      const name = op.t === "inbox" ? op.name : `${op.fam} · ${op.name || "unnamed"}`;
      const found = op.t === "inbox" ? findSection(op.name) : findSection(op.fam);
      if (found) R.same++;
      else {
        const s = op.t === "inbox" ? makeSection(name, "Inbox", "New references. The sync proposes a family in each caption; npm run sync -- --place moves them.") : makeSection(name, op.name || op.fam, op.desc || "Describe this family. Rename the section to name it.");
        R.made[op.t === "inbox" ? "inbox" : op.fam] = s.id;
        R.done++;
      }
    } else if (op.t === "new") {
      const s = findSection(op.to);
      if (!s) throw new Error(`no section ${op.to}`);
      const prefix = `ref-${op.id} `;
      const there = s.findOne((n) => n.type === "FRAME" && n.name.startsWith(prefix));
      if (there) {
        R.same++;
        R.made[op.id] = there.id;
        continue;
      }
      const col = shortestColumn(s);
      if (!col) throw new Error(`section ${s.name} has no masonry columns`);
      const card = figma.createAutoLayout("VERTICAL", { name: op.name, itemSpacing: 8 });
      card.fills = [];
      card.clipsContent = true;
      col.appendChild(card);
      card.resize(300, 10);
      card.layoutSizingHorizontal = "FIXED";
      card.layoutSizingVertical = "HUG";
      const img = figma.createRectangle();
      img.name = "image";
      img.cornerRadius = 4;
      img.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.89 } }];
      card.appendChild(img);
      img.resize(300, Math.max(40, Math.min(1200, op.h || 300)));
      if (op.gif) {
        const g = fillWidth(text("gif-link", "▶  Play GIF", "Semi Bold", 11, { r: 0.72, g: 0.33, b: 0.13 }), card);
        g.hyperlink = { type: "URL", value: op.gif };
      }
      fillWidth(text("why", op.why || "", "Regular", 13, INK, { lineHeight: { unit: "PERCENT", value: 135 } }), card);
      fillWidth(text("tags", op.tags || "", "Medium", 11, { r: 0.18, g: 0.38, b: 0.6 }), card);
      fillWidth(text("cats", op.cats || "", "Semi Bold", 10, { r: 0.72, g: 0.33, b: 0.13 }, { letterSpacing: { unit: "PERCENT", value: 6 } }), card);
      fillWidth(text("meta", op.meta || "", "Medium", 10, { r: 0.54, g: 0.54, b: 0.52 }, { letterSpacing: { unit: "PERCENT", value: 2 } }), card);
      caption(card, op.s);
      record(card, op.r);
      fit(s);
      R.made[op.id] = card.id;
      R.made[`${op.id}:image`] = img.id;
      R.done++;
    } else if (op.t === "tags") {
      const card = await figma.getNodeByIdAsync(op.n);
      if (!card || card.type !== "FRAME") throw new Error("no such card");
      const t = card.children.find((c) => c.type === "TEXT" && c.name === "tags");
      if (!t) throw new Error("no tags line");
      if (t.characters === op.s) { R.same++; continue; }
      if (t.characters.trim() !== op.was.trim()) throw new Error("tags line changed since the run: left as it is");
      const fonts = t.getStyledTextSegments(["fontName"]).map((x) => x.fontName);
      for (const f of fonts) await figma.loadFontAsync(f);
      t.characters = op.s;
      R.done++;
    } else if (op.t === "bal") {
      const sec = await figma.getNodeByIdAsync(op.n);
      if (!sec || sec.type !== "SECTION") throw new Error("no such section");
      const content = sec.children.find((c) => c.name === "content");
      const masonry = content && content.children.find((c) => c.name === "masonry");
      if (!masonry) throw new Error("no masonry");
      let cols = masonry.children.filter((c) => c.type === "FRAME" && /^col \d+$/.test(c.name));
      const cards = cols.flatMap((c) => c.children.filter((k) => k.type === "FRAME" && /^ref-/.test(k.name)));
      const rank = new Map(op.order.map((id, i) => [id, i]));
      cards.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
      masonry.itemSpacing = op.col_gap ?? masonry.itemSpacing;
      content.x = op.pad ?? content.x;
      content.y = op.pad ?? content.y;
      while (cols.length < op.cols) {
        const col = figma.createAutoLayout("VERTICAL", { name: `col ${cols.length + 1}`, itemSpacing: op.card_gap ?? 40 });
        col.fills = [];
        masonry.appendChild(col);
        col.resize(300, 10);
        col.layoutSizingHorizontal = "FIXED";
        col.layoutSizingVertical = "HUG";
        cols.push(col);
      }
      const keep = cols.slice(0, op.cols);
      const h = keep.map(() => 0);
      for (const card of cards) {
        const i = h.indexOf(Math.min(...h));
        keep[i].appendChild(card);
        h[i] += card.height + (op.card_gap ?? 40);
      }
      for (const col of cols.slice(op.cols)) if (!col.children.length) col.remove();
      keep.forEach((c, i) => ((c.name = `col ${i + 1}`), op.card_gap != null && (c.itemSpacing = op.card_gap)));
      fit(sec, op.pad);
      R.done++;
    } else if (op.t === "layout") {
      const secs = [];
      for (const id of op.ids) {
        const sec = await figma.getNodeByIdAsync(id);
        if (sec && sec.type === "SECTION") secs.push(sec);
      }
      // Where each goes, on the sizes they have now.
      let px = op.x, py = op.y, rowH = 0, moved = 0;
      const at = secs.map((sec) => {
        if (px > op.x && px + sec.width > op.x + op.maxW) (px = op.x), (py += rowH + op.gap), (rowH = 0);
        const spot = [px, py];
        px += sec.width + op.gap;
        rowH = Math.max(rowH, sec.height);
        return spot;
      });
      // Sections never pass over each other: Figma can take a frame into a section it is dropped on.
      // So every section that moves is parked apart, far below, then put in its place.
      const moving = secs.map((sec, i) => Math.abs(sec.x - at[i][0]) > 1 || Math.abs(sec.y - at[i][1]) > 1);
      const bottom = Math.max(py + rowH, ...page.children.map((n) => n.y + n.height)) + 20000;
      secs.forEach((sec, i) => moving[i] && ((sec.x = i * 3000), (sec.y = bottom)));
      secs.forEach((sec, i) => moving[i] && ((sec.x = at[i][0]), (sec.y = at[i][1]), moved++));
      // A section's content frame that has come loose on the page goes back into its empty section.
      for (const c of page.children.filter((n) => n.type === "FRAME" && n.name === "content")) {
        const home = secs.find((sec) => !sec.children.some((k) => k.name === "content") && c.id.split(":")[0] === sec.id.split(":")[0] && Number(c.id.split(":")[1]) === Number(sec.id.split(":")[1]) + 1);
        if (!home) { R.failed.push(["layout", c.id, "a loose content frame with no section to go back to"]); continue; }
        home.appendChild(c);
        c.x = 80;
        c.y = 80;
        fit(home);
      }
      moved ? R.done++ : R.same++;
    } else if (op.t === "name") {
      const sec = await figma.getNodeByIdAsync(op.n);
      if (!sec || sec.type !== "SECTION") throw new Error("no such section");
      if (sec.name !== op.was) { R.same++; continue; }
      sec.name = op.name;
      const content = sec.children.find((c) => c.name === "content");
      const header = content && content.children.find((c) => c.name === "header");
      const fam = op.was.split(" · ")[0];
      for (const t of header ? header.children.filter((c) => c.type === "TEXT") : []) {
        if (t.name === "title" && (t.characters === fam || t.characters === "unnamed")) t.characters = op.title;
        if (t.name === "subtitle" && op.desc && /^Describe this family/.test(t.characters)) t.characters = op.desc;
      }
      fit(sec);
      R.done++;
    } else if (op.t === "del") {
      const node = await figma.getNodeByIdAsync(op.n);
      if (!node) { R.same++; continue; }
      if (op.kind === "card") {
        if (node.type !== "FRAME" || !node.name.startsWith(`ref-${op.id} `)) throw new Error("not that card");
        const rec = node.getSharedPluginData("taste", "record");
        if (!rec || JSON.parse(rec).id !== op.id) throw new Error("its record is not that card's: left");
        const s = sectionOf(node);
        node.remove();
        if (s) fit(s);
      } else {
        if (op.kind === "page" || op.kind === "testpage") {
          if (node.type !== "PAGE" || node.id === page.id) throw new Error("not a page that can go");
          if (op.kind === "testpage" && node.name !== "Taste test") throw new Error("not the test page");
          await node.loadAsync();
        } else if (node.type !== "SECTION") throw new Error("not a section");
        const cards = node.findAll((n) => n.type === "FRAME" && /^ref-/.test(n.name)).length;
        if (cards && op.kind !== "testpage") throw new Error(`still holds ${cards} cards: left`);
        node.remove();
      }
      R.done++;
    } else if (op.t === "mv") {
      const card = await figma.getNodeByIdAsync(op.n);
      if (!card || card.type !== "FRAME") throw new Error("no such card");
      const from = sectionOf(card);
      const to = findSection(op.to);
      if (!to) throw new Error(`no section ${op.to}`);
      if (from && from.id === to.id) {
        R.same++;
        continue;
      }
      const allowed = (op.from || []).some((f) => from && (from.name === f || from.name.startsWith(`${f} `)));
      if (!allowed) throw new Error(`card is in ${from ? from.name : "no section"}, not one the sync may move from`);
      const col = shortestColumn(to);
      if (!col) throw new Error(`section ${to.name} has no masonry columns`);
      col.appendChild(card);
      fit(to);
      if (from) fit(from);
      R.moved.push(op.n);
      R.done++;
    } else throw new Error(`unknown op ${op.t}`);
  } catch (e) {
    R.failed.push([op.t, op.n || op.id || op.fam || op.name, String(e.message || e).slice(0, 120)]);
  }
}
return R;

// What the board should show, compared with what it shows: the ops still needed.
// A second run after the ops are applied finds the board as wanted and makes none.
import { CAPTION } from "./board.mjs";
import { lineOf, readTags } from "./tagline.mjs";

export const RECORD_VERSION = 1;

export const pct = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? "–" : `${Math.round(Number(v))}%`);

// The caption under a card: the family and its standing, the kind, then what was measured.
export function captionOf(c, families = {}) {
  const f = c.family;
  const fam = families[f?.id];
  const famText = !f?.id
    ? f?.nearest_family
      ? `no family yet (nearest ${f.nearest_family}, ${f.distance})`
      : "no family yet"
    : `${f.id}${fam?.name ? ` ${fam.name}` : ""} · ${f.status === "placed" ? "placed" : `proposed${f.confidence !== undefined && f.confidence !== null ? ` ${f.confidence.toFixed(2)}` : ""}`}`;
  const kind = c.kind?.value ? `${c.kind.value}${c.kind.by === "tags" ? "" : "?"}` : "kind?";
  const line1 = [famText, kind, c.motion ? "motion" : ""].filter(Boolean).join(" · ");
  const t = c.profile?.image?.traits;
  const line2 = t ? [t.tone, `empty ${pct(t.empty)}`, `loud ${pct(t.loud)}`, `busy ${Math.round(t.busy ?? 0)}`, c.dates?.measured ? `measured ${c.dates.measured}` : ""].filter(Boolean).join(" · ") : "not measured yet";
  return `${line1}\n${line2}`;
}

export const recordOf = (c) => JSON.stringify({ id: c.id, family: c.family?.id || null, version: RECORD_VERSION });

const titleOf = (c) => {
  const p = c.source?.pins?.[0];
  const t = (p?.title || p?.alt_text || "").replace(/\s+/g, " ").trim();
  return t.length > 90 ? `${t.slice(0, 87)}…` : t;
};

// ops for cards already on the board, cards waiting for one, and pictures still to upload.
// Confident enough to place without asking: an approved regroup, a new family's seed, or a
// proposal at or above config.families.auto_place. Below it a card waits in the Inbox for you.
export const sure = (c, config) => !!c.family?.id && (c.family.approved || c.family.by === "seed" || (c.family.confidence ?? -1) >= (config.families?.auto_place ?? 2));

export function plan({ cards, board, families, config, place = false, date, imageInfo = () => null, pages = {} }) {
  const ops = [];
  const uploads = [];
  const moves = [];
  const blocked = [];
  const migrations = [];
  const observed = new Map(board.cards.map((o) => [o.node_id, o]));
  const libraryPage = Object.keys(config.figma.pages).find((p) => config.figma.pages[p] === "active");
  const inbox = config.figma.inbox;
  const pageOf = new Map(board.sections.map((s) => [s.name, s.page]));
  const fams = families.families || {};
  let needInbox = false;

  for (const c of cards.values()) {
    if (c.status === "removed") continue;
    if (c.figma?.node_id) {
      const o = observed.get(c.figma.node_id);
      if (!o) continue;
      // A duplicate you chose to drop: its card goes, nothing else is written on it.
      if (c.duplicate_of) {
        ops.push({ page: libraryPage, t: "del", kind: "card", n: o.node_id, id: c.id, ...(o.page !== libraryPage && pages[o.page] ? { lp: pages[o.page] } : {}) });
        continue;
      }
      const s = captionOf(c, fams);
      if ((o.caption?.text ?? null) !== s) ops.push({ page: o.page, t: "cap", n: o.node_id, s });
      const r = recordOf(c);
      if (JSON.stringify(o.record) !== r && !(o.record && JSON.stringify({ id: o.record.id, family: o.record.family, version: o.record.version }) === r)) ops.push({ page: o.page, t: "rec", n: o.node_id, r });
      if (!o.image?.hash) {
        const img = imageInfo(c);
        if (img?.path && o.image?.node_id) uploads.push({ id: c.id, node_id: o.image.node_id, file: img.upload || img.path, type: img.upload_type || img.type });
        else blocked.push(`${c.id}: no picture on its card, and none in cache/ to upload (npm run fetch)`);
      }
      // An approved regroup: the card goes to its family's section (or the Inbox, a stray) from
      // wherever it is, across pages too: the batch runs on the Library page and loads the card's.
      const target = c.move_to || (c.family?.migrate && c.family.id ? `${c.family.id} ·` : null);
      const there = target && (target.endsWith(" ·") ? String(o.section || "").startsWith(`${target} `) : o.section === target);
      if (target && !there) {
        const famId = target.endsWith(" ·") ? target.slice(0, -2) : null;
        if (famId && !board.sections.some((x) => x.name.startsWith(`${famId} · `))) ops.push({ page: libraryPage, t: "sec", fam: famId, name: fams[famId]?.name || "", desc: fams[famId]?.description || "" });
        if (!famId && target === inbox) needInbox = true;
        ops.push({ page: libraryPage, t: "mv", n: o.node_id, to: target, from: [o.section], ...(o.page !== libraryPage && pages[o.page] ? { lp: pages[o.page] } : {}) });
        migrations.push(c.id);
      }
      // --place: a card in the Inbox goes to its proposed family's section.
      if (c.status === "inbox" && c.family?.id && o.section === inbox) {
        const fam = fams[c.family.id];
        moves.push({ id: c.id, family: c.family.id, name: fam?.name || "", confidence: c.family.confidence ?? null, placed: place || sure(c, config) });
        if (place || sure(c, config)) {
          if (!board.sections.some((x) => x.name.startsWith(`${c.family.id} · `))) ops.push({ page: o.page, t: "sec", fam: c.family.id, name: fam?.name || "", desc: fam?.description || "" });
          ops.push({ page: o.page, t: "mv", n: o.node_id, to: `${c.family.id} ·`, from: [inbox] });
        }
      }
      continue;
    }
    // A pin with no card yet: a new card in the Inbox, its picture uploaded after.
    if (c.status !== "inbox" || c.duplicate_of) continue;
    // A family you approved (npm run regroup -- --apply): the card is made in that family's section.
    const famTo = sure(c, config) ? `${c.family.id} ·` : null;
    if (famTo && !board.sections.some((x) => x.name.startsWith(`${c.family.id} · `)) && !ops.some((o) => o.t === "sec" && o.fam === c.family.id)) ops.push({ page: libraryPage, t: "sec", fam: c.family.id, name: fams[c.family.id]?.name || "", desc: fams[c.family.id]?.description || "" });
    if (!famTo) needInbox = true;
    const img = imageInfo(c);
    const h = img?.width && img?.height ? Math.round((300 * img.height) / img.width) : 300;
    const p = c.source?.pins?.[0] || {};
    ops.push({
      page: libraryPage,
      t: "new",
      id: c.id,
      to: famTo || inbox,
      name: `ref-${c.id} · ${c.key} [new]`,
      h,
      // The lines a looked-at proposal fills when the card is made; from then on they are yours.
      why: c.proposed?.board?.why || titleOf(c),
      // In Long Beard's words, as every tags line is once migrated.
      ...(c.proposed?.board?.tags?.length ? { tags: (() => { const r = readTags(c.proposed.board.tags); return r ? lineOf(r) : c.proposed.board.tags.join("  "); })() } : {}),
      ...(c.proposed?.board?.categories?.length ? { cats: c.proposed.board.categories.join("  ·  ") } : {}),
      meta: `#${c.id}  ·  added ${c.dates.added}${p.section ? `  ·  Pinterest: ${p.section}` : ""}`,
      ...(c.motion && p.image_url ? { gif: p.image_url } : {}),
      s: captionOf(c, fams),
      r: recordOf(c),
    });
  }
  // Clean-up: on the pages kept, a section that is neither a family nor the Inbox and holds no card
  // (an old category section, emptied by a regroup) goes; a page not kept that holds no card goes, and
  // the test page goes whatever it holds (its cards are copies). Only when config.figma.clean is on.
  if (config.figma.clean) {
    const keep = new Set(config.figma.keep_pages || [libraryPage]);
    const famRe = new RegExp(`^${config.figma.family_prefix || "F"}\\d{2,3} · `);
    for (const sec of board.sections) {
      const famId = famRe.test(sec.name) ? sec.name.split(" · ")[0] : null;
      // An empty family section stays while its family has members (they are on their way); one
      // whose family a re-sort dropped goes.
      if (sec.size || (famId && fams[famId]?.members?.length) || sec.name === inbox || !keep.has(sec.page)) continue;
      if (ops.some((o) => o.t === "mv" && o.from?.includes(sec.name))) continue;
      ops.push({ page: libraryPage, t: "del", kind: "section", n: sec.id, ...(sec.page !== libraryPage && pages[sec.page] ? { lp: pages[sec.page] } : {}) });
    }
    for (const [name, id] of Object.entries(pages)) {
      if (keep.has(name)) continue;
      const cardsOn = board.sections.filter((x) => x.page === name).reduce((t, x) => t + x.size, 0);
      const pending = ops.some((o) => o.t === "mv" && o.lp === id);
      if (name === config.figma.test_page || (!cardsOn && !pending && name in config.figma.pages)) ops.push({ page: libraryPage, t: "del", kind: name === config.figma.test_page ? "testpage" : "page", n: id });
    }
  }
  // A family's proposed name and description go into its section while it still reads "unnamed"
  // and the placeholder subtitle: your own name, once you rename it, is never touched.
  for (const sec of board.sections) {
    const m = sec.name.match(/^([A-Z]\d{2,3}) · unnamed$/);
    const f = m && fams[m[1]];
    if (!f?.proposed_name) continue;
    ops.push({ page: sec.page, t: "name", n: sec.id, was: sec.name, name: `${m[1]} · ${f.proposed_name}`, title: f.proposed_name, desc: f.proposed_description || "" });
  }
  // New sections get the proposed name straight away.
  for (const op of ops) if (op.t === "sec" && !op.name && fams[op.fam]?.proposed_name) Object.assign(op, { name: fams[op.fam].proposed_name, desc: fams[op.fam].proposed_description || op.desc });
  // Layout. Each section's masonry gets a column count that fits its cards (2 for a few, up to
  // cols for many), its cards dealt to the shortest column (the family's most typical first), and
  // the section shrinks to fit ("bal"). Then the Library's sections are packed in rows by their
  // real size, `gap` apart, wrapping at the width of `cols` full sections, the Inbox first, then the
  // families in order ("layout"). Packing runs in Figma after balancing, on the sizes it leaves.
  const layout = config.figma.layout;
  if (layout) {
    const maxCols = layout.max_cols ?? 6, perCol = layout.per_col ?? 4, gap = layout.gap ?? 240;
    const colGap = layout.col_gap ?? 24, cardGap = layout.card_gap ?? 40, pad = layout.pad ?? 80;
    const want = (n) => Math.max(1, Math.min(maxCols, n <= 2 ? n : Math.max(2, Math.ceil(n / perCol))));
    const gone = new Set(ops.filter((o) => o.t === "del" && o.kind === "section").map((o) => o.n));
    const famRe = /^[A-Z]\d{2,3} · /;
    const secs = board.sections.filter((x) => x.page === libraryPage && !gone.has(x.id) && (famRe.test(x.name) || x.name === inbox));
    const byNode = new Map([...cards.values()].filter((c) => c.figma?.node_id).map((c) => [c.figma.node_id, c]));
    let balanced = 0;
    for (const x of secs) {
      const n = x.size;
      if (!n) continue;
      const hs = x.columns.filter((c) => c.count).map((c) => c.height);
      const spaced = (x.spacing?.col_gap == null || x.spacing.col_gap === colGap) && (x.spacing?.pad == null || Math.abs(x.spacing.pad - pad) <= 1) && x.columns.every((c) => c.gap == null || c.gap === cardGap);
      // Even enough: dealing each card to the shortest column leaves columns at most one card apart,
      // so a gap up to the tallest card (and its spacing) is as even as it gets.
      const tallest = Math.max(650, ...board.cards.filter((o) => o.section_id === x.id).map((o) => (o.height || 0) + cardGap));
      const off = !spaced || x.columns.length !== want(n) || (hs.length && Math.max(...hs) - Math.min(...hs) > tallest) || x.columns.some((c) => !c.count);
      if (!off) continue;
      const famId = x.name.split(" · ")[0];
      const typical = fams[famId]?.typical || [];
      const nodes = board.cards.filter((o) => o.section_id === x.id).map((o) => o.node_id);
      const rankOf = (nid) => {
        const i = typical.indexOf(byNode.get(nid)?.id);
        return i === -1 ? typical.length : i;
      };
      nodes.sort((a, b) => rankOf(a) - rankOf(b) || String(byNode.get(a)?.id).localeCompare(String(byNode.get(b)?.id), undefined, { numeric: true }));
      ops.push({ page: libraryPage, t: "bal", n: x.id, cols: want(n), order: nodes, col_gap: colGap, card_gap: cardGap, pad });
      balanced++;
    }
    // Where packing would put each section now (sizes from this read): one row unless wrap is set.
    const rank = (x) => (x.name === inbox ? "0" : `1${x.name}`);
    const order = [...secs].sort((a, b) => rank(a).localeCompare(rank(b), undefined, { numeric: true }));
    const maxW = layout.wrap ? layout.wrap_width ?? 13680 : 1e9;
    let px = layout.x ?? 0, py = layout.y ?? 0, rowH = 0, misplaced = false;
    for (const x of order) {
      if (!x.box) continue;
      if (px > (layout.x ?? 0) && px + x.box.w > (layout.x ?? 0) + maxW) (px = layout.x ?? 0), (py += rowH + gap), (rowH = 0);
      if (Math.abs(x.box.x - px) > 1 || Math.abs(x.box.y - py) > 1) misplaced = true;
      px += x.box.w + gap;
      rowH = Math.max(rowH, x.box.h);
    }
    if (balanced || misplaced) ops.push({ page: libraryPage, t: "layout", ids: order.map((x) => x.id), maxW, gap, x: layout.x ?? 0, y: layout.y ?? 0 });
  }
  // Sections the dedupe of ops would otherwise repeat: one per family, once.
  const seenSec = new Set();
  const out = ops.filter((op) => (op.t !== "sec" ? true : !seenSec.has(op.fam) && seenSec.add(op.fam)));
  if (needInbox && !pageOf.has(inbox)) out.unshift({ page: libraryPage, t: "inbox", name: inbox });
  return { ops: out, uploads, moves, migrations, blocked, captionName: CAPTION };
}

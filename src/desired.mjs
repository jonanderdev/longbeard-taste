// What the board should show, compared with what it shows: the ops still needed.
// A second run after the ops are applied finds the board as wanted and makes none.
import { CAPTION } from "./board.mjs";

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

export function plan({ cards, board, families, config, place = false, date, imageInfo = () => null }) {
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
      const s = captionOf(c, fams);
      if ((o.caption?.text ?? null) !== s) ops.push({ page: o.page, t: "cap", n: o.node_id, s });
      const r = recordOf(c);
      if (JSON.stringify(o.record) !== r && !(o.record && JSON.stringify({ id: o.record.id, family: o.record.family, version: o.record.version }) === r)) ops.push({ page: o.page, t: "rec", n: o.node_id, r });
      if (!o.image?.hash) {
        const img = imageInfo(c);
        if (img?.path && o.image?.node_id) uploads.push({ id: c.id, node_id: o.image.node_id, file: img.upload || img.path, type: img.upload_type || img.type });
        else blocked.push(`${c.id}: no picture on its card, and none in cache/ to upload (npm run fetch)`);
      }
      // An approved regroup: the card goes to its family's section from wherever it is.
      if (c.family?.migrate && c.family.id && !String(o.section || "").startsWith(`${c.family.id} · `)) {
        const fam = fams[c.family.id];
        if (!board.sections.some((x) => x.name.startsWith(`${c.family.id} · `))) ops.push({ page: o.page, t: "sec", fam: c.family.id, name: fam?.name || "", desc: fam?.description || "" });
        ops.push({ page: o.page, t: "mv", n: o.node_id, to: `${c.family.id} ·`, from: [o.section] });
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
    if (c.status !== "inbox") continue;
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
      ...(c.proposed?.board?.tags?.length ? { tags: c.proposed.board.tags.join("  ") } : {}),
      ...(c.proposed?.board?.categories?.length ? { cats: c.proposed.board.categories.join("  ·  ") } : {}),
      meta: `#${c.id}  ·  added ${c.dates.added}${p.section ? `  ·  Pinterest: ${p.section}` : ""}`,
      ...(c.motion && p.image_url ? { gif: p.image_url } : {}),
      s: captionOf(c, fams),
      r: recordOf(c),
    });
  }
  // Sections the dedupe of ops would otherwise repeat: one per family, once.
  const seenSec = new Set();
  const out = ops.filter((op) => (op.t !== "sec" ? true : !seenSec.has(op.fam) && seenSec.add(op.fam)));
  if (needInbox && !pageOf.has(inbox)) out.unshift({ page: libraryPage, t: "inbox", name: inbox });
  return { ops: out, uploads, moves, migrations, blocked, captionName: CAPTION };
}

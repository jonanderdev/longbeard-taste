// The short report at the end of a run: what changed, what the board still needs, what could
// not be done, and, always last, what was not checked.
const list = (ids, n = 12) => (ids.length ? `: ${ids.slice(0, n).join(", ")}${ids.length > n ? ` … (+${ids.length - n})` : ""}` : "");

export function report({ readInfo, changes, fetched, sheets, measured, fam, plan, batches = [], written = [], touched = [], place, notes, cards, families, stopped }) {
  const out = [];
  out.push(`read: ${readInfo}`);
  if (!stopped) {
    const c = changes;
    out.push(`added from the board ${c.added.length}${list(c.added)}`);
    out.push(`new pins for the Inbox ${c.new_pins.length}${list(c.new_pins)}`);
    out.push(`changed ${c.changed.length}${list(c.changed)} · moved ${c.moved.length}${list(c.moved)} · removed ${c.removed.length}${list(c.removed)}${c.restored.length ? ` · back on the board ${c.restored.length}${list(c.restored)}` : ""}`);
    if (c.linked.length || c.by_picture) out.push(`matched to a pin ${c.linked.length}${c.by_picture ? ` (${c.by_picture} with no key in their name, by their picture)` : ""}`);
    if (c.pin_gone.length) out.push(`no longer on Pinterest (kept) ${c.pin_gone.length}${list(c.pin_gone)}`);
    for (const w of c.warnings) out.push(`warning: ${w}`);
    if (fetched) out.push(`pictures fetched ${fetched.fetched} of ${fetched.wanted}${sheets ? ` · board sheets ${sheets.downloaded} downloaded for ${sheets.cards.length} cards` : ""}`);
    if (measured) out.push(`measured ${measured.measured} of ${measured.wanted}`);
    const all = [...cards.values()];
    const by = (s) => all.filter((x) => x.status === s).length;
    out.push(`library: ${all.length} cards (${by("active")} on the Library page, ${by("inbox")} in the Inbox, ${by("archived")} archived, ${by("removed")} removed) · ${all.filter((x) => x.profile).length} measured · ${Object.keys(families.families || {}).length} families`);
    const untagged = all.filter((x) => x.status !== "removed" && !x.mine?.tags?.length && !x.proposed?.board).length;
    if (untagged) out.push(`untagged ${untagged}: npm run tag-board (they are sorted on numbers alone until then)`);
    out.push(`families proposed: ${fam.assigned} joined a family, ${fam.strays} strays${fam.seeds.length ? `, ${fam.seeds.length} new families proposed: ${fam.seeds.map((s) => `${s.id} (${s.size}: ${s.typical.join(", ")})`).join("; ")}` : ""}`);
    const placing = plan.moves.filter((m) => m.placed), waiting = plan.moves.filter((m) => !m.placed);
    if (placing.length) out.push(`placing ${placing.length} cards from the Inbox into their families`);
    if (waiting.length) {
      out.push(`${waiting.length} wait in the Inbox, their family not sure enough (move them in Figma, or npm run sync -- --place):`);
      for (const m of waiting.slice(0, 30)) out.push(`  ${m.id} → ${m.family}${m.name ? ` ${m.name}` : ""}${m.confidence !== null ? ` (${m.confidence.toFixed(2)})` : ""}`);
      if (waiting.length > 30) out.push(`  … ${waiting.length - 30} more`);
    }
    if (plan.migrations?.length) out.push(`moving ${plan.migrations.length} cards into their family sections (an approved regroup)`);
    const kinds = plan.ops.reduce((m, o) => ((m[o.t] = (m[o.t] || 0) + 1), m), {});
    const names = { cap: "captions", rec: "records", new: "new cards", mv: "moves", sec: "family sections", inbox: "Inbox section" };
    out.push(plan.ops.length || plan.uploads.length ? `the board still needs: ${Object.entries(kinds).map(([k, n]) => `${n} ${names[k] || k}`).join(", ")}${plan.uploads.length ? `${plan.ops.length ? ", " : ""}${plan.uploads.length} pictures to upload` : ""} → cache/outbox/ (${batches.length} use_figma batches; see CLAUDE.md)` : "the board is up to date: nothing to write");
    const files = written.filter((w) => ["index", "families", "state"].includes(w));
    out.push(written.length ? `wrote library/: ${touched.length} cards${files.length ? ` + ${files.join(", ")}` : ""}` : "library/ unchanged");
  }
  if (notes.could_not.length) {
    out.push(`could not do (${notes.could_not.length}):`);
    for (const n of notes.could_not.slice(0, 25)) out.push(`  - ${n}`);
    if (notes.could_not.length > 25) out.push(`  … ${notes.could_not.length - 25} more`);
  }
  out.push("not checked:");
  for (const n of notes.not_checked) out.push(`  - ${n}`);
  return out.join("\n");
}

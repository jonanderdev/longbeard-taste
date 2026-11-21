// Families: stable. A normal sync only adds: each new card joins the nearest family (Long
// Beard's families.mjs --assign), and a new family is proposed only when enough cards that
// join none cluster together. Nothing already in a family moves. A full re-sort happens only
// in npm run regroup, as a proposal you approve with --apply.
//
// library/families.json: { spread, families: { F01: { name, description, members, typical,
//   proposed, section_id, created, by } } }. The name and description are yours: once a
// family has a section on the board, they are read from it (the section's name after
// "F01 · ", and its subtitle), and before that you may type them here.
import { join } from "node:path";
import { at, json, readJson, today, writeIfChanged, cacheAt } from "./util.mjs";
import { run } from "./longbeard.mjs";

const IN_FAMILIES = new Set(["active", "inbox"]);
export const familyIds = (families) => Object.keys(families.families || {}).sort();
export const nextFamilyId = (families, prefix = "F") => {
  const n = Math.max(0, ...familyIds(families).map((id) => parseInt(id.slice(prefix.length), 10)).filter(Number.isFinite)) + 1;
  return `${prefix}${String(n).padStart(2, "0")}`;
};

// A profiles.json Long Beard can sort: the measured cards, keyed by id, with the tags proposed for them.
export function profilesOf(cards, { scope = IN_FAMILIES } = {}) {
  const refs = {};
  for (const c of cards) {
    if (!scope.has(c.status) || !c.profile?.image || c.duplicate_of) continue;
    const tags = c.proposed?.eye || c.proposed?.tags;
    refs[c.id] = { ...c.profile, ...(tags ? { tags } : {}) };
  }
  return { refs };
}

// Members from the cards themselves: a card's family is the one source of truth, families.json follows it.
export function membersOf(cards) {
  const m = {};
  for (const c of cards) if (c.family?.id && c.status !== "removed") (m[c.family.id] ||= []).push(c.id);
  return m;
}

// Unchanged proposals keep their old record (and its date), so a run with nothing new rewrites nothing.
const settle = (c, next) => {
  const { since: _a, ...a } = c.family || {};
  const { since: _b, ...b } = next;
  c.family = JSON.stringify(a) === JSON.stringify(b) ? c.family : next;
};

export function assignNew(cards, families, lb, { spread, min, prefix = "F", date }) {
  const out = { assigned: 0, seeds: [], strays: 0, skipped: null };
  const all = [...cards.values()];
  const pending = all.filter((c) => IN_FAMILIES.has(c.status) && c.profile?.image && !c.family?.id);
  const archived = all.filter((c) => c.status === "archived" && c.profile?.image && !c.family?.id);
  if (!pending.length && !archived.length) return out;
  if (!familyIds(families).length) return { ...out, skipped: "no families yet: run npm run regroup to propose the first ones" };
  if (!lb.canAssign) return { ...out, skipped: "this Long Beard's families.mjs has no --assign (npm install, or update LONGBEARD_DIR): family proposals skipped" };
  // Archived cards get a proposal too, so they can be found by family, but never seed one.
  const work = cacheAt("families");
  const scope = new Set([...IN_FAMILIES, "archived"]);
  writeIfChanged(join(work, "profiles.json"), json(profilesOf(all, { scope })));
  const members = membersOf(all);
  writeIfChanged(join(work, "families-in.json"), json({ families: familyIds(families).map((id) => ({ id, members: members[id] || [] })).filter((f) => f.members.length) }));
  const r = run(lb, "families", ["profiles.json", "--assign", "families-in.json", "--spread", String(spread), "--min", String(min), "--out", "assign.json"], { cwd: work });
  if (r.status !== 0) return { ...out, skipped: `families.mjs --assign failed: ${(r.stderr || r.stdout).trim().split("\n").slice(-2).join(" ")}` };
  const a = readJson(join(work, "assign.json"));
  const isArchived = new Set(archived.map((c) => c.id));
  for (const x of a.assigned) {
    const c = cards.get(x.name);
    settle(c, { id: x.family, status: "proposed", by: "assign", confidence: x.confidence, distance: x.distance, nearest: x.nearest.map((n) => n.name), since: date });
    out.assigned++;
  }
  for (const seed of a.seeds) {
    const live = seed.members.filter((id) => !isArchived.has(id));
    if (live.length < min) {
      for (const id of seed.members) settle(cards.get(id), { id: null, status: "stray", by: "assign", nearest_family: null, since: date });
      continue;
    }
    const id = nextFamilyId(families, prefix);
    families.families[id] = { name: "", description: "", proposed: true, by: "seed", created: date, members: [], typical: live.slice(0, 6) };
    for (const m of seed.members) cards.get(m).family = { id, status: "proposed", by: "seed", confidence: null, since: date };
    out.seeds.push({ id, size: seed.members.length, typical: live.slice(0, 6) });
  }
  for (const s of a.strays) {
    settle(cards.get(s.name), { id: null, status: "stray", by: "assign", nearest_family: s.nearest_family, distance: s.distance, since: date });
    out.strays++;
  }
  return out;
}

// families.json follows the cards: members, sizes, names and descriptions from the board's sections.
export function refreshFamilies(families, cards, board, { prefix = "F" } = {}) {
  const members = membersOf([...cards.values()]);
  for (const s of board.sections) {
    const m = s.name.match(new RegExp(`^(${prefix}\\d{2,3})\\s*·\\s*(.*)$`));
    if (!m) continue;
    const f = (families.families[m[1]] ||= { name: "", description: "", created: today(), by: "section", typical: [] });
    f.name = m[2].trim() === "unnamed" ? "" : m[2].trim();
    if (s.subtitle !== undefined && !/^Describe this family/.test(s.subtitle)) f.description = s.subtitle;
    // Your name on the board is the name; the proposal is done with once it is there.
    if (f.name && f.proposed_name && f.name === f.proposed_name) delete f.proposed_name, delete f.proposed_description;
    f.section_id = s.id;
    delete f.proposed;
  }
  // A family left with no member and no section on the board is gone (a re-sort dropped it).
  for (const id of Object.keys(families.families)) if (!members[id]?.length && !board.sections.some((s) => s.name.startsWith(`${id} · `))) delete families.families[id];
  for (const [id, f] of Object.entries(families.families)) {
    f.members = (members[id] || []).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    f.size = f.members.length;
    f.typical = (f.typical || []).filter((x) => f.members.includes(x)).concat(f.members.filter((x) => !(f.typical || []).includes(x))).slice(0, 6);
  }
  return families;
}

// npm run regroup: the whole pool sorted again by families.mjs, as a proposal. New families
// are matched to old ones by how many members they share, so names survive a re-sort.
export function regroup(cards, families, lb, { spread, min, prefix = "F" }) {
  const all = [...cards.values()];
  const work = cacheAt("regroup");
  // The Library's cards and the Inbox's. Tag the Inbox first (npm run tag-board): an untagged card
  // is sorted on its numbers alone and pulls families toward them; the run says how many are untagged.
  // And the Archive's: every reference belongs in the Library's families.
  const profiles = profilesOf(all, { scope: new Set(["active", "inbox", "archived"]) });
  if (Object.keys(profiles.refs).length < 2) return { error: "fewer than two measured cards in the Library: run npm run sync first" };
  writeIfChanged(join(work, "profiles.json"), json(profiles));
  const r = run(lb, "families", ["profiles.json", "--spread", String(spread), "--min", String(min), "--out", "families-lb.json"], { cwd: work });
  if (r.status !== 0) return { error: `families.mjs failed: ${(r.stderr || r.stdout).trim().split("\n").slice(-3).join(" ")}` };
  const lbOut = readJson(join(work, "families-lb.json"));
  const nameOf = (shot) => Object.entries(profiles.refs).find(([, p]) => p.shot === shot)?.[0] || shot;
  const shotToId = new Map(Object.entries(profiles.refs).map(([id, p]) => [p.shot, id]));
  // Shots of one site are folded into one reference ("also"): they go where their lead goes.
  const withAlso = (f) => f.members.flatMap((s) => [shotToId.get(s) || nameOf(s), ...((f.also || {})[s] || [])]);
  const groups = lbOut.families.filter((f) => !f.stray).map((f) => ({ members: withAlso(f), ranges: f.ranges, radius: f.radius, small: f.small }));
  const strayFam = lbOut.families.find((f) => f.stray);
  const strays = strayFam ? withAlso(strayFam) : [];
  const old = membersOf(all);
  const taken = new Set();
  const proposal = [];
  let fresh = nextFamilyId(families, prefix);
  const bump = (id) => `${prefix}${String(parseInt(id.slice(prefix.length), 10) + 1).padStart(2, "0")}`;
  // Greedy: the pairs that share the most members first.
  const pairs = [];
  groups.forEach((g, gi) => {
    for (const [id, ms] of Object.entries(old)) {
      const shared = g.members.filter((x) => ms.includes(x)).length;
      if (shared) pairs.push([shared / new Set([...g.members, ...ms]).size, gi, id]);
    }
  });
  pairs.sort((a, b) => b[0] - a[0]);
  const idOf = new Map();
  for (const [jac, gi, id] of pairs) if (jac >= 0.3 && !idOf.has(gi) && !taken.has(id)) idOf.set(gi, id), taken.add(id);
  groups.forEach((g, gi) => {
    let id = idOf.get(gi);
    if (!id) {
      while (families.families[fresh] || taken.has(fresh)) fresh = bump(fresh);
      id = fresh;
      taken.add(id);
    }
    proposal.push({ id, keeps: idOf.has(gi) ? families.families[id]?.name || id : null, size: g.members.length, small: g.small, radius: g.radius, ranges: g.ranges, typical: g.members.slice(0, 6), members: g.members });
  });
  const placedMoves = all.filter((c) => c.family?.status === "placed").filter((c) => !proposal.find((p) => p.id === c.family.id)?.members.includes(c.id)).length;
  return { spread, groups: proposal, strays, placed_that_would_move: placedMoves, summary: r.stdout.split("\n").slice(0, 3).join("\n") };
}

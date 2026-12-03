// The App: the bars, then the wall or its Empty / Loading / Error message, the panels and the toast.
// Routing is the hash: #card/<id> opens a card (card.js: route, goCard, goWall), anything else is the wall.
// The one part on, when a part is the only filter: its empty state names it.
function onlyPart() {
  const { row, part, tab } = S.F;
  const parts = [row?.key === "part" && row.value, part].filter(Boolean);
  const rest = { ...S.F, row: row?.key === "part" ? null : row, part: null };
  return tab === "library" && parts.length === 1 && !filtersOn(rest) ? parts[0] : null;
}
function emptyMessage() {
  const part = onlyPart();
  if (part) {
    const name = partName(part);
    // A pill for a picture state (the row's Menu: a menu shown open), not a part you tag.
    const state = !S.lib?.parts?.[part] && STATE_NAMES[part];
    const line = state ? `Cards with a "${state.toLowerCase()}" picture show here.` : `Cards you tag with the ${name} part show here.`;
    return { title: `Nothing with ${/^[aeiou]/i.test(part) ? "an" : "a"} ${name.toLowerCase()} yet`, line, action: "Show everything", onAction: clearFilters };
  }
  if (filtersOn()) return { title: "Nothing matches", line: `No card in ${TABS.find(([k]) => k === S.F.tab)[1]} has all of that.`, action: "Show everything", onAction: clearFilters };
  if (S.F.tab === "review") return { title: "Nothing to review", line: "Finds from a search wait here until you like them.", action: "Show the library", onAction: () => setFilter({ tab: "library" }) };
  if (S.F.tab === "picked") return { title: "Nothing picked yet", line: "The daily run's picks show here, each one click to keep or remove.", action: "Show the library", onAction: () => setFilter({ tab: "library" }) };
  if (!editable()) return { title: "No references here", line: "This file holds no cards to show.", action: "Open another file", onAction: pickFile };
  return { title: "Your library is empty", line: "Add websites, or sync your pins, and they show here.", action: "Add websites", onAction: () => { S.panel = "add"; changed(); } };
}

function App() {
  useStore();
  const list = useMemo(shownList, [S.rows, S.F, S.sort, S.mode]);
  const counts = useMemo(tabCounts, [S.rows]);
  const listKey = `${S.F.tab}|${S.F.q}|${S.sort}|${S.lib?.name}|${S.mode}`;
  let body;
  if (S.phase === "loading") body = html`<${Skeleton} />`;
  else if (S.phase === "error") body = html`<${Message} role="alert" title="Your library didn't load" line="Check the connection, then try again. Nothing you changed is lost." action="Try again" black onAction=${load} />`;
  else if (S.phase === "open") body = html`<${Message} title="Open your library to start" line="Pick a Taste library file. It stays in this browser, with your edits." action="Open a file" black onAction=${pickFile} />`;
  else if (!list.length) body = html`<${Message} ...${emptyMessage()} />`;
  else body = html`<${Wall} list=${list} listKey=${listKey} />`;
  // A card's page (card.js) takes the wall's place; the wall stays as it was underneath, so Back
  // finds it at the same scroll with the same bricks.
  const onCard = S.card != null && S.phase === "ready";
  const r = onCard ? S.rows.get(S.card) : null;
  useWallScroll(onCard);
  return html`<${Bars} list=${list} counts=${counts} card=${onCard} />
    <main class="page" hidden=${onCard} data-phase=${S.phase} data-mode=${S.mode} aria-busy=${S.phase === "loading"}>
      <${CountLine} n=${list.length} />
      ${body}
    </main>
    ${onCard && (r ? html`<${CardPage} key=${r.id} r=${r} />`
      : html`<div class="card-missing"><${Message} title=${`No card ${S.card}`} line="It may have been removed, or the address is not quite right." action="Show the library" onAction=${goWall} /></div>`)}
    <${Panels} list=${list} />
    <${Toast} />`;
}

window.addEventListener("beforeunload", (e) => { if (S.pending.size) { e.preventDefault(); e.returnValue = ""; } });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.panel) { S.panel = null; changed(); } });
render(html`<${App} />`, document.getElementById("app"));
load();

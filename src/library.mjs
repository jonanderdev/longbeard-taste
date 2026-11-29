// library/: what is committed. One file per card and an index for search.
//   library/index.json      one line per card: id, kind, tags, parts, star, status
//   library/cards/<id>.json the full record
//   library/pictures/       pictures of cards with no pin (live websites, old board crops)
//   library/motion/         a card's own clip (source.motion), an MP4 that loops; its still is in pictures/
//   library/state.json      the next card number and when the last run finished
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { at, readJson, writeJson, writeIfChanged, stable } from "./util.mjs";

export const SCHEMA = 1;

export function loadLibrary(dir = at("library")) {
  const cards = new Map();
  const cardsDir = join(dir, "cards");
  if (existsSync(cardsDir)) for (const f of readdirSync(cardsDir).filter((f) => f.endsWith(".json"))) {
    const c = readJson(join(cardsDir, f));
    cards.set(c.id, c);
  }
  const state = readJson(join(dir, "state.json"), { schema: SCHEMA, next: null });
  return { dir, cards, state };
}

export const indexLine = (c) => stable({ id: c.id, kind: c.kind?.value || null, tags: c.mine?.tags || [], ...(c.mine?.parts?.length ? { parts: c.mine.parts } : {}), star: !!c.mine?.star, status: c.status, ...(c.motion ? { motion: true } : {}) });

// Returns the ids whose files changed, so a run that changes nothing writes nothing.
export function saveLibrary(lib) {
  const written = [];
  for (const c of lib.cards.values()) if (writeJson(join(lib.dir, "cards", `${c.id}.json`), c)) written.push(c.id);
  const lines = [...lib.cards.values()].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })).map((c) => JSON.stringify(indexLine(c)));
  if (writeIfChanged(join(lib.dir, "index.json"), `[\n${lines.join(",\n")}\n]\n`)) written.push("index");
  if (writeJson(join(lib.dir, "state.json"), lib.state)) written.push("state");
  return written;
}

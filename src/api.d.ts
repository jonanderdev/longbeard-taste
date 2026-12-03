// Types for src/api.mjs: the shape an agent writes code against ("code mode"). The files on
// disk are described in schema/.

export type Kind = "site" | "app" | "poster" | "print" | "packaging" | "object" | "type" | "illustration" | "brand";
export type Part = "hero" | "nav" | "menu" | "footer" | "index" | "article" | "product" | "pricing" | "about" | "contact" | "gallery" | "form" | "cta" | "features" | "testimonial" | "onboarding" | "settings" | "dashboard" | "mobile";
type OneOrMany<T extends string> = T | T[] | string;

/** Filters: a list (or "a,b") inside one filter is OR; filters together are AND. */
export interface Filter {
  kind?: OneOrMany<Kind>;
  part?: OneOrMany<Part>;
  tag?: OneOrMany<string>;
  format?: OneOrMany<string>;
  ids?: string | string[];
  star?: boolean;
  motion?: boolean;
  site?: boolean;
  /** Agent picked, not yet kept by the owner (false leaves them out). */
  picked?: boolean;
  status?: "active" | "inbox" | "review";
  archived?: boolean;
  /** Measured from the picture: a ground or accent colour, or only one of them. */
  colour?: OneOrMany<Colour>;
  ground?: OneOrMany<Colour>;
  accent?: OneOrMany<Colour>;
  tone?: "light" | "dark";
  shape?: OneOrMany<"portrait" | "landscape" | "square" | "long">;
  density?: OneOrMany<"airy" | "balanced" | "dense">;
  lead?: OneOrMany<"pictures" | "type" | "mixed">;
  /** Seen by looking. */
  layout?: OneOrMany<Layout>;
  type?: OneOrMany<TypeStyle>;
  /** What the owner picked for a project. */
  project?: string;
}
export type Colour = "white" | "cream" | "grey" | "black" | "red" | "orange" | "yellow" | "green" | "teal" | "blue" | "purple" | "pink" | "brown";
export type Layout = "split" | "grid" | "columns" | "centred" | "full-bleed" | "stacked" | "asymmetric" | "collage" | "list";
export type TypeStyle = "serif" | "sans" | "mono" | "display" | "script" | "mixed" | "none";
export interface Looks { tone?: "light" | "dark"; ground?: Colour; accents?: Colour[]; shape?: "portrait" | "landscape" | "square" | "long"; density?: "airy" | "balanced" | "dense"; lead?: "pictures" | "type" | "mixed" }
/** A candidate found elsewhere, for To review. */
export interface Candidate { link: string; thumb?: string; image?: string; site?: string; title?: string; from?: string; kind?: Kind; part?: Part; why?: string }

/** How a reference works: only what was measured; not_known says what was not. */
export interface How {
  from: string;
  colour?: { ground?: string; ink?: string; common?: string[]; loud?: string[] };
  space?: { empty?: string; pictures?: string; busy?: string; margin?: string; radius?: string; align?: string };
  /** From a live page. */
  type?: { fonts?: string[]; display?: string; body?: string; scale?: number; largest?: { text: string; face: string; size: string; weight: string; style?: string; tracking?: string; leading?: string; case?: string }[] };
  motion?: { kind: string; on?: string; property?: string; ms?: number; delay?: number; easing?: string; repeat?: string; trigger?: string; uses?: number }[];
  finish?: Record<string, unknown>;
  /** A card's own clip: what was recorded or measured with it. */
  clip?: { file: string; name?: string; seconds?: number; loop_seconds?: number; easing?: string; timeline?: object[]; spec?: object; settings?: object; note?: string; how_measured?: string };
  not_known: string[];
}

/** One reference, compact (schema/ref.schema.json). */
export interface Ref {
  id: string;
  kind: Kind | null;
  format: string[];
  parts: Part[];
  /** In a search for a part: the card's picture of that part (a crop, a menu shown open), to show first. */
  part_picture?: { part: Part; picture: string };
  tags: string[];
  why: string;
  categories: string[];
  star: boolean;
  status: "active" | "inbox" | "review" | "archived";
  /** Whether tags and parts are the owner's own, or proposed by looking. */
  yours: { tags: boolean; parts: boolean };
  motion?: true;
  /** A live website's address. */
  site?: string;
  /** The pin's page. */
  pin?: string;
  /** Agent picked, not yet kept by the owner: where it was found, its signal, the agent's why. */
  picked?: { from?: string; link?: string; signal?: Signal; why?: string; title?: string; run?: string; date: string };
  /** Its other states, only those worth keeping: file names in pictures/ (part crops, phone, menu) and motion/ (entry, scroll). */
  states?: { phone?: string; menu?: string; entry?: string; scroll?: string; [part: string]: string | undefined };
  /** An https address, or library:pictures/<id> for a live site's capture. */
  picture: string | null;
  added: string | null;
  looks?: Looks;
  layout?: Layout;
  type?: TypeStyle;
  move?: string;
  /** Proposed by looking, marked unsure: the owner checks it first. */
  unsure?: true;
  projects?: string[];
}

export interface Taste {
  dir: string;
  info(): { dir: string; references: number; new: number; starred: number; live_sites: number; kinds: Record<string, number>; parts: Record<string, number>; untagged: number; parts_to_look_at: number };
  vocabulary(): { kinds: Kind[]; formats: string[]; parts: Record<Part, string>; categories: string[]; tags: { word: string; field: string; means: string; about: boolean }[] };
  /** q: free words that must all be found. ask: plain words, ranked by how many are found (at least
   * one); context: what the project is, only lifts what shares its words. Ranks by relevance when
   * there are words, else newest first. */
  find(query?: Filter & { q?: string; ask?: string; context?: string; limit?: number; offset?: number; sort?: "new" | "old" }): { total: number; offset: number; cards: Ref[] };
  /** More like one reference: shared parts and tags, then kind, layout, type and looks. */
  similar(id: string, query?: Filter & { limit?: number }): { of: Ref; total: number; cards: Ref[] };
  /** One reference: how it works (the measured values to build from, src/how.mjs) and its whole record (schema/card.schema.json). */
  get(id: string): Ref & { how: How; record: object };
  /** A clip's frames in order, evenly over its length (needs ffmpeg). */
  frames(id: string, opts?: { count?: number; width?: number }): { seconds: number; frames: { at: number; mime: string; data: string }[] } | { error: string };
  /** The picture to look at, base64. */
  picture(id: string): Promise<{ mime: string; data: string; from: string } | { error: string }>;
  /** One card to look at closely: whole, at full size; a long page in slices, top to bottom. */
  look(id: string, opts?: { data?: boolean }): Promise<Ref & { hint: string; proposed: object | null; slices: { path: string; part: string; mime?: string; data?: string }[]; frames?: { path: string; at: number; mime?: string; data?: string }[] }>;
  /** Cards to look at, one at a time. look: parts and the fixed fields. again: those tagged from contact sheets too. */
  toTag(opts?: { what?: "tags" | "parts" | "look"; limit?: number; again?: boolean; redo?: boolean }): { total: number; examples: object[]; cards: (Ref & { hint: string })[] };
  /** What was seen, as a proposal. All rows checked first; any problem and nothing is written. sure: "low" lists it for the owner first. */
  propose(opts:
    | { what: "tags"; rows: { id: string; why: string; tags: string | string[]; categories: string | string[]; layout?: Layout; type?: TypeStyle; move?: string; sure?: "low" }[] }
    | { what: "parts"; rows: { id: string; parts: string | Part[]; format?: string; sure?: "low" }[] }
    | { what: "look"; rows: { id: string; parts?: string | Part[]; layout: Layout; type: TypeStyle; move: string; sure?: "low" }[] }): { merged: number; problems: string[]; left?: number };
  /** Candidates found elsewhere, into the dashboard's To review, each thumbnail's shape measured. Known links, and noes, are skipped. */
  inbox(rows: Candidate[], opts?: { project?: string }): Promise<{ added: string[]; known: string[]; failed: string[]; waiting: number }>;
  /** Live websites captured again from their address, then measured again; cards with part crops or states are skipped. */
  recapture(ids: string[]): Promise<{ recaptured: string[]; skipped: string[]; failed: string[] }>;
  /** Measure the finds still showing their found thumbnail (To review, or liked and not brought in) whose shape is not known yet. */
  shapes(): Promise<{ measured: string[]; failed: string[] }>;
  /** Live websites, captured full page and measured. */
  add(sites: (string | { url: string; why?: string })[]): Promise<{ added: string[]; known: string[]; failed: string[]; cards: Ref[] }>;
  /** New work from the sources that allow it (feeds, sitemaps, public social feeds), for an agent to look at. */
  collect(sources: Source[], opts?: { follow?: { bluesky?: string[]; feeds?: string[] }; since?: number; minLikes?: number }): Promise<{ candidates: Found[]; report: Record<string, { found?: number; error?: string }> }>;
  /** Links a run looked at, so later runs skip them (kept 120 days). */
  screened(links: string[]): { screened: number };
  /** Agent picked: live sites straight into the library, marked, with only the states worth keeping (states: phone, menu, entry, scroll; none by default). Only finds with a public signal that fit. */
  pick(rows: { site: string; link?: string; from?: string; signal?: Signal; why?: string; title?: string; menu?: string; states?: ("phone" | "menu" | "entry" | "scroll")[] | false }[], opts?: { run?: string }): Promise<{ picked: string[]; known: string[]; failed: string[]; states: Record<string, string[]>; cards: Ref[] }>;
  /** A run's picks and To review finds as pictures: an HTML page (pictures inside) and Markdown for the PR. */
  /** Cut the parts a picked page is good at from its full page (top and bottom in percent); one card, several parts. */
  crops(rows: ({ id: string; part: string; top: number; bottom: number } | { id: string; part: string; at: number; top?: number; bottom?: number })[]): { cropped: Record<string, string[]>; problems: string[]; cards: Ref[] };
  report(opts: { run: string; dir: string; url?: (file: string) => string }): Promise<{ html: string; markdown: string | null; picks: number }>;
  /** The owner's edits, as the dashboard makes them (schema/taste-edits.schema.json). Only on their word. */
  edit(edits: object[]): Promise<{ edited: string[]; skipped: string[]; warnings: string[]; added?: string[]; failed?: string[]; brought_in?: string[]; not_brought_in?: string[] }>;
  /** A slice for Long Beard: profiles.json's refs and board.md. */
  export(filter?: Filter, opts?: { dir?: string; root?: string }): { refs: Record<string, object>; board: string; copied: number; skipped: string[] };
}

export type Signal = { type: "award" | "score" | "editor" | "likes" | "studio"; score?: number; design?: number; likes?: number; reposts?: number; top?: boolean };
export type Source = { name: string; type: "rss" | "sitemap" | "links"; url: string; match?: string; part?: string; not?: string[]; page?: boolean; site?: "description" | "page" | "image"; signal: "award" | "score" | "editor"; min?: { score?: number; design?: number }; since?: number; limit?: number; pace?: number };
export type Found = { link: string; site?: string; title?: string; thumb?: string; from: string; date?: string; signal: Signal; also?: string[]; strong: boolean; about?: string; by?: string; part?: string };

/** The library in taste.config.json, or the folder given. */
export function open(dir?: string): Taste;
export function refOf(card: object): Ref;

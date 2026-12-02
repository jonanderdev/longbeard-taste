// Types for src/api.mjs: the shape an agent writes code against ("code mode"). The files on
// disk are described in schema/.

export type Kind = "site" | "app" | "poster" | "print" | "packaging" | "object" | "type" | "illustration" | "brand";
export type Part = "hero" | "nav" | "footer" | "index" | "article" | "product" | "pricing" | "about" | "contact" | "gallery" | "form" | "cta" | "features" | "testimonial" | "onboarding" | "settings" | "dashboard" | "mobile";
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

/** One reference, compact (schema/ref.schema.json). */
export interface Ref {
  id: string;
  kind: Kind | null;
  format: string[];
  parts: Part[];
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
  /** One reference with its whole record (schema/card.schema.json). */
  get(id: string): Ref & { record: object };
  /** The picture to look at, base64. */
  picture(id: string): Promise<{ mime: string; data: string; from: string } | { error: string }>;
  /** One card to look at closely: whole, at full size; a long page in slices, top to bottom. */
  look(id: string, opts?: { data?: boolean }): Promise<Ref & { hint: string; proposed: object | null; slices: { path: string; part: string; mime?: string; data?: string }[] }>;
  /** Cards to look at, one at a time. look: parts and the fixed fields. again: those tagged from contact sheets too. */
  toTag(opts?: { what?: "tags" | "parts" | "look"; limit?: number; again?: boolean }): { total: number; examples: object[]; cards: (Ref & { hint: string })[] };
  /** What was seen, as a proposal. All rows checked first; any problem and nothing is written. sure: "low" lists it for the owner first. */
  propose(opts:
    | { what: "tags"; rows: { id: string; why: string; tags: string | string[]; categories: string | string[]; layout?: Layout; type?: TypeStyle; move?: string; sure?: "low" }[] }
    | { what: "parts"; rows: { id: string; parts: string | Part[]; sure?: "low" }[] }
    | { what: "look"; rows: { id: string; parts?: string | Part[]; layout: Layout; type: TypeStyle; move: string; sure?: "low" }[] }): { merged: number; problems: string[]; left?: number };
  /** Candidates found elsewhere, into the dashboard's To review. Known links, and noes, are skipped. */
  inbox(rows: Candidate[], opts?: { project?: string }): { added: string[]; known: string[]; failed: string[]; waiting: number };
  /** Live websites, captured full page and measured. */
  add(sites: (string | { url: string; why?: string })[]): Promise<{ added: string[]; known: string[]; failed: string[]; cards: Ref[] }>;
  /** The owner's edits, as the dashboard makes them (schema/taste-edits.schema.json). Only on their word. */
  edit(edits: object[]): Promise<{ edited: string[]; skipped: string[]; warnings: string[]; added?: string[]; failed?: string[]; brought_in?: string[]; not_brought_in?: string[] }>;
  /** A slice for Long Beard: profiles.json's refs and board.md. */
  export(filter?: Filter, opts?: { dir?: string; root?: string }): { refs: Record<string, object>; board: string; copied: number; skipped: string[] };
}

/** The library in taste.config.json, or the folder given. */
export function open(dir?: string): Taste;
export function refOf(card: object): Ref;

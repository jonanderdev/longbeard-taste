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
  status?: "active" | "inbox";
  archived?: boolean;
}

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
  status: "active" | "inbox" | "archived";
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
}

export interface Taste {
  dir: string;
  info(): { dir: string; references: number; new: number; starred: number; live_sites: number; kinds: Record<string, number>; parts: Record<string, number>; untagged: number; parts_to_look_at: number };
  vocabulary(): { kinds: Kind[]; formats: string[]; parts: Record<Part, string>; categories: string[]; tags: { word: string; field: string; means: string; about: boolean }[] };
  /** q: free words that must all be found; ranks by relevance when given, else newest first. */
  find(query?: Filter & { q?: string; limit?: number; offset?: number; sort?: "new" | "old" }): { total: number; offset: number; cards: Ref[] };
  /** One reference with its whole record (schema/card.schema.json). */
  get(id: string): Ref & { record: object };
  /** The picture to look at, base64. */
  picture(id: string): Promise<{ mime: string; data: string; from: string } | { error: string }>;
  toTag(opts?: { what?: "tags" | "parts"; limit?: number }): { total: number; cards: (Ref & { hint: string })[] };
  /** What was seen, as a proposal. All rows checked first; any problem and nothing is written. */
  propose(opts: { what: "tags"; rows: { id: string; why: string; tags: string | string[]; categories: string | string[] }[] } | { what: "parts"; rows: { id: string; parts: string | Part[] }[] }): { merged: number; problems: string[]; left?: number };
  /** Live websites, captured full page and measured. */
  add(sites: (string | { url: string; why?: string })[]): Promise<{ added: string[]; known: string[]; failed: string[]; cards: Ref[] }>;
  /** The owner's edits, as the dashboard makes them (schema/taste-edits.schema.json). Only on their word. */
  edit(edits: object[]): Promise<{ edited: string[]; skipped: string[]; warnings: string[]; added?: string[]; failed?: string[] }>;
  /** A slice for Long Beard: profiles.json's refs and board.md. */
  export(filter?: Filter, opts?: { dir?: string; root?: string }): { refs: Record<string, object>; board: string; copied: number; skipped: string[] };
}

/** The library in taste.config.json, or the folder given. */
export function open(dir?: string): Taste;
export function refOf(card: object): Ref;

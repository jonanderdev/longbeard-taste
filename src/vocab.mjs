// The board's own tag dictionary (the README frame on the Library page) and how it reads
// into two things the library needs: a card's kind, and tags in Long Beard's tag.mjs
// vocabulary, so Long Beard reads what you tagged. Your words are never rewritten:
// these are derived values, kept beside them in the JSON.

export const FACETS = {
  FORMAT: ["web-hero", "web-page", "web-section", "app-screens", "dashboard", "poster", "editorial", "cover", "logo-mark", "packaging", "social-post", "brand-system", "type-specimen", "palette", "pattern-icons", "merch-stickers", "deck-slides", "print-collateral"],
  DOMAIN: ["portfolio", "fashion", "art-museum", "food-drink", "film", "tech-saas", "finance", "travel-outdoors", "education", "music-events", "beauty-wellness", "interiors-architecture", "sport-cycling", "agency-studio"],
  LAYOUT: ["editorial-grid", "hero-statement", "collage", "poster-composition", "bento-cards", "split-screen", "full-bleed", "centered-focus", "arch-frames", "long-scroll", "type-as-layout"],
  TYPE: ["serif-display", "grotesk-display", "condensed", "expressive-lettering", "script", "outline-type", "mono-technical", "quiet-sans", "serif-text"],
  COLOR: ["black-white", "warm-neutrals", "one-accent", "saturated", "pastel", "dark-mode", "duotone", "deep-green"],
  HUE: ["red", "orange", "lime", "yellow", "blue", "pink", "purple", "green", "teal", "brown-ochre"],
  DENSITY: ["airy", "balanced", "dense"],
  MOTION: ["kinetic", "blur-grain", "ui-motion", "repetition"],
  MOOD: ["cinematic", "nostalgic", "calm", "playful", "luxe", "raw", "editorial", "minimal", "tech", "bold"],
  IMAGERY: ["portrait", "close-crop", "landscape", "still-life", "classical-art", "cutout", "illustration", "3d-render", "product", "type-only"],
};
// The parts of a product a reference is good for. A card can have several (a full page can show a
// hero, an index and a footer worth borrowing). A part is tagged only when someone looking for that
// part would want this picture: not an inventory of everything on the page. Tagged by eye (npm run tag-board -- --parts), edited in the dashboard.
export const PARTS = {
  hero: "the first screen: headline, opening picture",
  nav: "a closed navigation bar that is itself a design idea (placement, type, shape); a row of plain links or a logo and a menu button is not one",
  menu: "a menu shown open: full screen, dropdown, mega menu, a phone's drawer, in the picture or in a frame of its clip",
  footer: "the end of a page, when its closing band is a design idea; a plain strip of links and copyright is not one",
  index: "a listing: work, products, posts in a grid or list",
  article: "a long read: blog post, case study, story",
  product: "one product or item in detail",
  pricing: "plans and prices",
  about: "about, team, studio, values",
  contact: "contact, location, booking details",
  gallery: "pictures shown as a set",
  form: "sign-up, booking, checkout, any input",
  cta: "a call to action band",
  features: "features or services explained",
  testimonial: "quotes, reviews, logos of clients",
  onboarding: "app first run, walkthrough",
  settings: "settings, account, profile",
  dashboard: "data, charts, an admin view",
  mobile: "the phone version of a site",
};
// Fixed fields beside the free tags, one word each, so a filter can rely on them.
export const LAYOUTS = {
  split: "two halves side by side",
  grid: "a grid of equal tiles or cards",
  columns: "text set in columns, editorial",
  centred: "one centred stack on an empty ground",
  "full-bleed": "one picture runs edge to edge, things set on it",
  stacked: "full-width bands, one under another",
  asymmetric: "off-centre blocks, a deliberate imbalance",
  collage: "overlapping pieces, cut-outs, layered",
  list: "rows of text, an index",
};
export const TYPES = {
  serif: "a serif leads",
  sans: "a sans serif leads",
  mono: "a monospace leads",
  display: "a showy display face leads (condensed, extended, outlined, decorative)",
  script: "handwriting or a script leads",
  mixed: "two voices in contrast (serif with sans, say)",
  none: "no type to speak of",
};

export const CATEGORIES = ["HERO", "LAYOUT", "TYPE", "COLOUR", "IMAGERY", "ILLUSTRATION", "EFFECTS", "MOTION", "APP", "DATA", "NAV", "COMPONENTS", "EDITORIAL", "BRAND"];

// What a reference is. "brand" is added to the eight asked for: 41 cards sit in BRAND & MARKS,
// and a logo is neither type nor illustration. Motion is a flag (a GIF, a video), not a kind:
// a moving site is still a site.
export const KINDS = ["site", "app", "poster", "print", "packaging", "object", "type", "illustration", "brand"];
const KIND_OF_FORMAT = {
  "web-hero": "site", "web-page": "site", "web-section": "site",
  "app-screens": "app", dashboard: "app",
  poster: "poster", cover: "poster",
  editorial: "print", "print-collateral": "print", "deck-slides": "print", "social-post": "print",
  packaging: "packaging", "merch-stickers": "packaging",
  "type-specimen": "type",
  "logo-mark": "brand", "brand-system": "brand",
  "pattern-icons": "illustration", palette: "illustration",
};
// Words in a pin's title, description, alt text or Pinterest section, for a card you have not tagged yet.
const KIND_WORDS = [
  ["app", /\b(app|ios|android|mobile ui|dashboard|saas ui)\b/i],
  ["site", /\b(website|web ?design|landing|homepage|web site|webflow|framer|ui design|hero section)\b/i],
  ["poster", /\b(poster|movie poster|film poster|affiche|gig poster|cover art|album cover)\b/i],
  ["packaging", /\b(packaging|package design|label design|bottle|box design|merch|sticker)\b/i],
  ["brand", /\b(logo|logos|logotype|brand identity|branding|visual identity|monogram|wordmark)\b/i],
  ["type", /\b(typography|typeface|font|lettering|type specimen|type design)\b/i],
  ["print", /\b(editorial|magazine|book|brochure|print|layout design|zine|catalog(ue)?)\b/i],
  ["illustration", /\b(illustration|illustrated|drawing|painting|pattern|icon set)\b/i],
  ["object", /\b(product design|furniture|object|chair|lamp|3d render|industrial design)\b/i],
];

export const splitWords = (line) => String(line || "").replace(/^tags:\s*/i, "").split(/[\s,·]+/).map((w) => w.trim().toLowerCase()).filter(Boolean);

// The rust line: "★  TYPE  ·  IMAGERY" → star and categories, primary first.
export function readCats(line) {
  const text = String(line || "");
  const star = /★/.test(text);
  const categories = text.replace(/★/g, "").split(/[·,]/).map((w) => w.trim().toUpperCase()).filter(Boolean);
  return { star, categories };
}

export function kindOf({ tags = [], text = "", motion = false } = {}) {
  for (const t of tags) if (KIND_OF_FORMAT[t]) return { kind: KIND_OF_FORMAT[t], by: "tags" };
  for (const [kind, re] of KIND_WORDS) if (re.test(text)) return { kind, by: "text" };
  return { kind: motion ? "site" : null, by: motion ? "guess" : "none" };
}

// Board words → tag.mjs fields (picture, photo, type, weight, layout, colour, surface, scale).
// Only fields the board's words say something about are filled; Long Beard compares on what is there.
const MAP = {
  picture: { portrait: "photo", "close-crop": "photo", landscape: "photo", "still-life": "photo", "classical-art": "illustration", cutout: "collage", illustration: "illustration", "3d-render": "render", product: "product", "type-only": "lettering", "expressive-lettering": "lettering", "app-screens": "ui", dashboard: "ui", "pattern-icons": "pattern", "logo-mark": "icon" },
  type: { "serif-display": "serif", "serif-text": "serif", "grotesk-display": "sans", "quiet-sans": "sans", condensed: "display", "expressive-lettering": "display", "outline-type": "display", script: "script", "mono-technical": "mono" },
  layout: { "editorial-grid": "grid", "bento-cards": "grid", "hero-statement": "left", "split-screen": "split", "full-bleed": "full-bleed", "centered-focus": "centred", "arch-frames": "centred", collage: "collage", "poster-composition": "scattered", "type-as-layout": "edge-type", "long-scroll": "grid" },
  colour: { "black-white": "neutral", "dark-mode": "neutral", "warm-neutrals": "muted", pastel: "muted", "deep-green": "muted", "one-accent": "one-accent", saturated: "bright", duotone: "one-accent" },
  surface: { "blur-grain": "grain", kinetic: "flat" },
  photo: { duotone: "duotone" },
  scale: { "type-as-layout": "huge", "hero-statement": "large" },
};
export function lbTags(words) {
  const tags = {};
  for (const [field, map] of Object.entries(MAP)) {
    const got = [...new Set(words.map((w) => map[w]).filter(Boolean))];
    if (got.length) tags[field] = got.slice(0, 2);
  }
  if (tags.picture?.[0] === "photo" && !tags.photo) tags.photo = [words.includes("black-white") ? "mono" : "colour"];
  return tags;
}

export const unknownWords = (words) => {
  const known = new Set(Object.values(FACETS).flat());
  return words.filter((w) => !known.has(w) && !/^family:/.test(w));
};

// Pictures, cached under cache/ (gitignored) and rebuilt on any laptop by npm run fetch.
//   cache/images/<key>.<ext>     the pin's original, from i.pinimg.com (no token needed), by image key
//   cache/images/<key>.736.<ext> a smaller copy, for an upload over Figma's 10 MB limit
//   cache/images/sha1.json       each original's SHA-1, which is what Figma names an image by
//   cache/sheets/<hash>.<ext>    an image fill from the board, for cards with no pin
//   cache/crops/<id>.png         that card's region of its sheet (Long Beard's crops.mjs)
// A card is measured from its pin's original when it has one and you have not replaced its
// picture on the board; otherwise from its crop of the board's own image.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { cacheAt, json, readJson, writeIfChanged } from "./util.mjs";

const TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp" };
export const UPLOAD_LIMIT = 10 * 1024 * 1024;

// Width and height from the file's header: PNG, GIF, JPEG, WebP.
export function dimensions(buf) {
  if (buf.length < 24) return null;
  if (buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.toString("ascii", 0, 3) === "GIF") return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8X") return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (kind === "VP8L") {
      const b = buf.readUInt32LE(21);
      return { width: 1 + (b & 0x3fff), height: 1 + ((b >> 14) & 0x3fff) };
    }
    if (kind === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if ((marker >= 0xc0 && marker <= 0xcf) && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}
export const typeOf = (buf) => {
  if (buf.readUInt32BE(0) === 0x89504e47) return [".png", "image/png"];
  if (buf.toString("ascii", 0, 3) === "GIF") return [".gif", "image/gif"];
  if (buf.toString("ascii", 0, 4) === "RIFF") return [".webp", "image/webp"];
  if (buf[0] === 0xff && buf[1] === 0xd8) return [".jpg", "image/jpeg"];
  return null;
};

const find = (dir, base) => {
  if (!existsSync(dir)) return null;
  const f = readdirSync(dir).find((x) => x.startsWith(`${base}.`) && TYPES[extname(x).toLowerCase()] && !x.slice(base.length + 1).includes("."));
  return f ? join(dir, f) : null;
};

export const sourceOf = (c) => (c.source?.pins?.length && c.picture_from !== "figma" ? "pinterest" : "figma");

// What is cached for a card: the file it is measured from, and the one to upload.
export function imageInfo(c) {
  const from = sourceOf(c);
  const path = from === "pinterest" ? find(cacheAt("images"), c.key) : find(cacheAt("crops"), c.id);
  if (!path) return { from, path: null };
  const buf = readFileSync(path);
  const small = from === "pinterest" ? find(cacheAt("images"), `${c.key}.736`) : null;
  const big = statSync(path).size > UPLOAD_LIMIT;
  return { from, path, type: TYPES[extname(path).toLowerCase()], ...(dimensions(buf) || {}), upload: big ? small : null, ...(big && small ? { upload_type: TYPES[extname(small).toLowerCase()] } : {}), ref: from === "pinterest" ? c.key : c.figma?.image_hash };
}

async function download(url, fetchImpl) {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const t = typeOf(buf);
  if (!t) throw new Error("not an image");
  return { buf, ext: t[0] };
}

// The pins' originals not yet in the cache, by image key. A few at a time, politely.
// `wanted` is a list of { key, pins }: a card, or a pin that has no card yet.
export async function fetchPinImages(wanted, { fetchImpl = fetch, jobs = 4, log = () => {} } = {}) {
  const todo = wanted.filter((w) => w.key && w.pins?.some((p) => p.image_url) && !find(cacheAt("images"), w.key));
  const failed = [];
  let done = 0;
  const work = async (w) => {
    const p = w.pins.find((x) => x.image_url);
    try {
      const { buf, ext } = await download(p.image_url, fetchImpl);
      writeIfChanged(cacheAt("images", `${w.key}${ext}`), buf);
      // Over Figma's upload limit: the 736 px copy, at the address Pinterest keeps it if the export has none.
      const small736 = p.image_736 || p.image_url.replace("/originals/", "/736x/").replace(/\.gif($|\?)/i, ".jpg$1"); // a GIF's 736 copy is a still
      if (buf.length > UPLOAD_LIMIT && small736 !== p.image_url) {
        const small = await download(small736, fetchImpl);
        writeIfChanged(cacheAt("images", `${w.key}.736${small.ext}`), small.buf);
      }
      done++;
    } catch (e) {
      failed.push(`${w.id || w.key}: ${p.image_url} (${e.message})`);
    }
  };
  for (let i = 0; i < todo.length; i += jobs) {
    await Promise.all(todo.slice(i, i + jobs).map(work));
    if (i && i % 100 === 0) log(`  pictures ${i}/${todo.length}`);
  }
  return { fetched: done, failed, wanted: todo.length };
}

// SHA-1 of each cached original, kept so it is computed once.
export function pictureHashes(keys) {
  const path = cacheAt("images", "sha1.json");
  const known = readJson(path, {});
  for (const k of keys) {
    if (known[k]) continue;
    const f = find(cacheAt("images"), k);
    if (f) known[k] = createHash("sha1").update(readFileSync(f)).digest("hex");
  }
  writeIfChanged(path, json(known));
  return known;
}

// Cards with no key in their name (the "ref-n017 · new" ones): matched to a pin by the picture
// itself. Figma names an image by its SHA-1, so a card whose picture was uploaded from a pin's
// original has that original's SHA-1 as its imageHash.
export function matchByPicture(boardCards, keys) {
  const keyless = boardCards.filter((o) => !o.key && o.image?.hash);
  if (!keyless.length) return 0;
  const bySha = new Map(Object.entries(pictureHashes(keys)).map(([k, h]) => [h, k]));
  let n = 0;
  for (const o of keyless) {
    const k = bySha.get(o.image.hash);
    if (k) (o.key = k), (o.key_by = "picture"), n++;
  }
  return n;
}

// The board's own images for cards with no pin: GET image fills (Tier 2) once, then each sheet once.
export async function fetchSheets(cards, rest, fileKey, { fetchImpl = fetch } = {}) {
  const needed = new Map();
  for (const c of cards) if (c.status !== "removed" && sourceOf(c) === "figma" && c.figma?.image_hash && !find(cacheAt("crops"), c.id)) needed.set(c.figma.image_hash, [...(needed.get(c.figma.image_hash) || []), c]);
  const missing = [...needed.keys()].filter((h) => !find(cacheAt("sheets"), h));
  const failed = [];
  if (missing.length) {
    const fills = (await rest.imageFills(fileKey)).meta?.images || {};
    for (const h of missing) {
      if (!fills[h]) {
        failed.push(`sheet ${h}: not in the file's image fills`);
        continue;
      }
      try {
        const { buf, ext } = await download(fills[h], fetchImpl);
        writeIfChanged(cacheAt("sheets", `${h}${ext}`), buf);
      } catch (e) {
        failed.push(`sheet ${h}: ${e.message}`);
      }
    }
  }
  return { cards: [...needed.values()].flat(), sheets: needed.size, downloaded: missing.length - failed.length, failed };
}

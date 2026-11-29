// Small shared helpers: .env without a dependency, stable JSON on disk, dates.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const at = (...p) => join(ROOT, ...p);

// KEY=value lines. Never overrides what the shell already set. Values are never printed.
export function loadEnv(path = at(".env")) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    const value = m[2].replace(/^(['"])(.*)\1$/, "$2");
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

export const readJson = (path, fallback = undefined) => {
  if (!existsSync(path)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`no file at ${path}`);
  }
  return JSON.parse(readFileSync(path, "utf8"));
};

// Written through a temp file, so a run cut short never leaves half a file. Returns true when the content changed.
export function writeIfChanged(path, text) {
  if (existsSync(path) && readFileSync(path, "utf8") === text) return false;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(`${path}.tmp`, text);
  renameSync(`${path}.tmp`, path);
  return true;
}

// Keys sorted, so the same data is always the same bytes and git diffs stay small.
export function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().filter((k) => value[k] !== undefined).map((k) => [k, stable(value[k])]));
  return value;
}
export const json = (value) => `${JSON.stringify(stable(value), null, 1)}\n`;
export const writeJson = (path, value) => writeIfChanged(path, json(value));

export const today = (now = new Date()) => now.toISOString().slice(0, 10);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const equal = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
// cache/ (gitignored): pictures, thumbnails, work files. TASTE_CACHE moves it (the tests use a temp one).
export const cacheAt = (...p) => join(process.env.TASTE_CACHE || at("cache"), ...p);
// A path from the config or the environment: absolute as it is, relative from this folder.
export const fromRoot = (p) => resolve(ROOT, p);
// taste.config.json, or TASTE_CONFIG (a test run uses its own config, library and cache).
// .env is read first, so TASTE_LIBRARY and TASTE_PINTEREST can live there.
export function loadConfig() {
  loadEnv();
  const config = readJson(at(process.env.TASTE_CONFIG || "taste.config.json"));
  if (config.cache && !process.env.TASTE_CACHE) process.env.TASTE_CACHE = fromRoot(config.cache);
  // Your library can live anywhere, e.g. in its own private repo: TASTE_LIBRARY points at its
  // folder. A TASTE_CONFIG run (the tests, a trial) keeps the library its config names.
  const env = process.env.TASTE_CONFIG ? {} : process.env;
  config.library = fromRoot(env.TASTE_LIBRARY || config.library || "library");
  config.pinterest = fromRoot(env.TASTE_PINTEREST || config.pinterest || "sources/pinterest.json");
  return config;
}

// Long Beard's scripts, called where they live, never copied. Found at LONGBEARD_DIR (a
// checkout, for one with unmerged changes) or else the package installed from GitHub
// (package.json follows Long Beard's main; package-lock.json records the commit).
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { at, cacheAt } from "./util.mjs";

export const SCRIPTS = {
  crops: "skills/design-moodboard/scripts/crops.mjs",
  measure: "skills/design-moodboard/scripts/measure.mjs",
  tag: "skills/design-moodboard/scripts/tag.mjs",
  families: "skills/design-moodboard/scripts/families.mjs",
};

export function locate() {
  const candidates = [process.env.LONGBEARD_DIR && resolve(process.env.LONGBEARD_DIR), at("node_modules/@jonandev/longbeard")].filter(Boolean);
  const dir = candidates.find((d) => Object.values(SCRIPTS).every((s) => existsSync(join(d, s))));
  if (!dir) return { dir: null, why: `Long Beard's scripts were not found in ${candidates.join(" or ")}: run npm install, or set LONGBEARD_DIR to a checkout of jonanderdev/longbeard` };
  const families = readFileSync(join(dir, SCRIPTS.families), "utf8");
  return { dir, path: (name) => join(dir, SCRIPTS[name]), canAssign: families.includes('flag("assign"') };
}

export function run(lb, name, args, { cwd = cacheAt(), timeout = 30 * 60 * 1000 } = {}) {
  const r = spawnSync(process.execPath, [lb.path(name), ...args], { cwd, encoding: "utf8", timeout, maxBuffer: 256 * 1024 * 1024, env: process.env });
  return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", error: r.error };
}

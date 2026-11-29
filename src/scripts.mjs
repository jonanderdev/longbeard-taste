// Taste's own measuring and capture scripts, in scripts/. They began as copies of Long Beard's
// and are Taste's now: Taste needs nothing from Long Beard to run.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { at, cacheAt } from "./util.mjs";

export const SCRIPTS = {
  measure: "scripts/measure.mjs",
  tag: "scripts/tag.mjs",
  capture: "scripts/capture.mjs",
  sheet: "scripts/contact-sheet.mjs",
};

export function locate() {
  const dir = at();
  const missing = Object.values(SCRIPTS).filter((s) => !existsSync(join(dir, s)));
  if (missing.length) return { dir: null, why: `Taste's scripts are missing: ${missing.join(", ")}` };
  return { dir, path: (name) => join(dir, SCRIPTS[name]) };
}

export function run(lb, name, args, { cwd = cacheAt(), timeout = 30 * 60 * 1000 } = {}) {
  const r = spawnSync(process.execPath, [lb.path(name), ...args], { cwd, encoding: "utf8", timeout, maxBuffer: 256 * 1024 * 1024, env: process.env });
  return { status: r.status, stdout: r.stdout || "", stderr: r.stderr || "", error: r.error };
}

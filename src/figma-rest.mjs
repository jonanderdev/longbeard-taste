// Read-only Figma REST client: throttled to stay under the plan's limits, and resumable.
// Limits (developers.figma.com/docs/rest-api/rate-limits, checked 2026-11-21): a Full seat
// on a Professional plan gets Tier 1 (GET file, GET file nodes, GET image) 15/min and Tier 2
// (GET image fills) 50/min, counted per user per plan, leaky bucket. A View or Collab seat
// gets Tier 1 only up to 20 a month: this tool needs a Full or Dev seat. The token is read
// from FIGMA_TOKEN and is never printed, logged or written anywhere.
import { sleep } from "./util.mjs";

export class RateLimited extends Error {
  constructor(retryAfter, info) {
    super(`Figma rate limit: retry after ${retryAfter}s (${info})`);
    this.retryAfter = retryAfter;
  }
}

export function client({ token = process.env.FIGMA_TOKEN, base = "https://api.figma.com", perMinute = { 1: 12, 2: 40 }, fetchImpl = fetch, wait = sleep, maxWait = 90, log = () => {} } = {}) {
  if (!token) throw new Error("FIGMA_TOKEN is not set: put it in .env (see .env.example)");
  const last = { 1: 0, 2: 0 };
  let calls = 0;
  async function get(path, tier = 1) {
    const gap = 60000 / perMinute[tier];
    for (let attempt = 1; ; attempt++) {
      const due = last[tier] + gap - Date.now();
      if (due > 0) await wait(due);
      last[tier] = Date.now();
      calls++;
      const res = await fetchImpl(`${base}${path}`, { headers: { "X-Figma-Token": token } });
      if (res.status === 429) {
        const retry = Number(res.headers.get("retry-after")) || 60;
        const info = [res.headers.get("x-figma-plan-tier"), res.headers.get("x-figma-rate-limit-type")].filter(Boolean).join(", ") || "no plan info";
        log(`rate limited on ${path.split("?")[0]} (${info}), retry after ${retry}s`);
        // A short wait is taken here; a long one ends the run, and the next run resumes.
        if (retry > maxWait || attempt >= 3) throw new RateLimited(retry, info);
        await wait(retry * 1000);
        continue;
      }
      if (res.status >= 500 && attempt < 3) {
        await wait(2000 * attempt);
        continue;
      }
      const text = await res.text();
      if (!res.ok) throw new Error(`Figma ${res.status} on ${path.split("?")[0]}: ${text.slice(0, 200)}`);
      return JSON.parse(text);
    }
  }
  return {
    get calls() {
      return calls;
    },
    // Pages and their top-level children (sections): small, and its version says whether anything changed.
    file: (key) => get(`/v1/files/${key}?depth=2`),
    // Whole sections, with the shared plugin data the sync wrote.
    nodes: (key, ids) => get(`/v1/files/${key}/nodes?ids=${encodeURIComponent(ids.join(","))}&plugin_data=shared`),
    // Every image fill in the file: hash → a short-lived download URL. Tier 2.
    imageFills: (key) => get(`/v1/files/${key}/images`, 2),
  };
}

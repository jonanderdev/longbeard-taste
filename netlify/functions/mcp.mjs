// Taste's MCP over HTTP, on a hosted site: the read tools (find, get, similar) over the library the
// site was built with, at /<TASTE_PATH>/mcp. Anything else answers 404, so the address is the key:
// keep TASTE_PATH secret. Stateless JSON-RPC over POST (MCP's Streamable HTTP, answered as JSON);
// the site already sends noindex, and its robots.txt keeps crawlers out.
//
// A library repo's netlify.toml points Netlify at this folder and bundles the library's cards and
// pictures with it (see docs/hosting.md). Clips are too big to bundle: they are given as links to
// the site's own copy.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { server } from "../../src/mcp.mjs";

const secret = (process.env.TASTE_PATH || "").toLowerCase();
const json = (body, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", "x-robots-tag": "noindex, nofollow", "cache-control": "no-store" } });

// Where the bundled library is: TASTE_MCP_LIBRARY, else library/ beside the function's root.
function libraryDir() {
  const tries = [process.env.TASTE_MCP_LIBRARY, resolve(process.cwd(), "library"), process.env.LAMBDA_TASK_ROOT && join(process.env.LAMBDA_TASK_ROOT, "library")].filter(Boolean);
  return tries.find((d) => existsSync(join(d, "cards"))) || tries[0];
}

let mcp = null;
export async function answer(req, { site = process.env.URL } = {}) {
  const [first, rest] = new URL(req.url).pathname.split("/").filter(Boolean);
  if (!secret || secret.length < 16 || first?.toLowerCase() !== secret || rest !== "mcp") return new Response("Not found", { status: 404 });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { allow: "POST, OPTIONS" } });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST, OPTIONS" } });
  let body;
  try { body = await req.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }, 400); }
  mcp ||= server({ library: libraryDir(), curate: false, clipBase: site ? `${site.replace(/\/$/, "")}/${secret}` : null });
  const replies = (await Promise.all([].concat(body).map((m) => mcp.handle(m)))).filter(Boolean);
  if (!replies.length) return new Response(null, { status: 202 });
  return json(Array.isArray(body) ? replies : replies[0]);
}

export default (req) => answer(req);
// Netlify turns away more than 300 requests a minute from one address before the function runs,
// so a flood costs nothing; one agent working, even hard, stays far below it.
export const config = { path: "/:secret/mcp", rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ["ip", "domain"] } };

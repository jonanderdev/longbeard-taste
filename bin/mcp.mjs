#!/usr/bin/env node
// Taste as an MCP server, over stdio. By default it serves what an agent building something needs:
// find references in plain words, get one with its picture, and more like it. With --curate (the
// owner's own sessions, as in this repo's .mcp.json) it also adds sites, lists what waits to be
// tagged, looks, proposes, applies the owner's edits, fills To review and exports.
// It runs on your machine, on your files: no account, no server, no key. The tools are in
// src/mcp.mjs; a hosted site serves the read ones over HTTP (netlify/functions/mcp.mjs).
//
//   npm run mcp                                  the library in taste.config.json, read tools
//   node bin/mcp.mjs --library ~/taste/library   another library folder (or TASTE_LIBRARY)
//   node bin/mcp.mjs --curate                    every tool (or TASTE_CURATE=1)
//
// Claude Code:  claude mcp add taste -- node /path/to/longbeard-taste/bin/mcp.mjs
// Other clients: command "node", args ["/path/to/longbeard-taste/bin/mcp.mjs"].
import { createInterface } from "node:readline";
import { server } from "../src/mcp.mjs";
import { loadEnv } from "../src/util.mjs";

loadEnv();
const argv = process.argv.slice(2);
const library = argv.includes("--library") ? argv[argv.indexOf("--library") + 1] : process.env.TASTE_LIBRARY;
const curate = argv.includes("--curate") || /^(1|true|yes)$/i.test(process.env.TASTE_CURATE || "");
const log = (...a) => console.error("[taste]", ...a);
const mcp = server({ library, curate, log });

const send = (msg) => msg && process.stdout.write(`${JSON.stringify(msg)}\n`);
const rl = createInterface({ input: process.stdin });
const queue = [];
let busy = false;
rl.on("line", async (line) => {
  if (!line.trim()) return;
  let m;
  try { m = JSON.parse(line); } catch { return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }); }
  queue.push(m);
  if (busy) return;
  busy = true;
  while (queue.length) send(await mcp.handle(queue.shift()));
  busy = false;
});
rl.on("close", () => process.exit(0));
log(`ready (library: ${library || "from taste.config.json"}; ${curate ? "every tool" : "read tools, --curate for every tool"})`);

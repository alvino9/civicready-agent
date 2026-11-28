import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.argv[2] || 8080);
const host = process.argv[3] || "127.0.0.1";
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};
const publicArtifacts = new Set([
  "/agent-manifest.json",
  "/civic_ready.network.json",
  "/links.json",
  "/agent-mcp.json",
  "/.well-known/civic-ready.json",
  "/bridge/agent-manifest.json"
]);

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const isPublic = publicArtifacts.has(pathname);
  const cors = isPublic ? { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" } : {};
  if (req.method === "OPTIONS") return send(res, 204, "", cors);
  if (req.method !== "GET") return send(res, 405, "Method not allowed", cors);
  const safePath = normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(root, safePath);
  if (!filePath.startsWith(root)) return send(res, 403, "Forbidden", cors);
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return send(res, 404, "Not found", cors);
    const body = await readFile(filePath);
    return send(res, 200, body, { "Content-Type": types[extname(filePath)] || "application/octet-stream", "Cache-Control": "no-store", ...cors });
  } catch {
    return send(res, 404, "Not found", cors);
  }
});

server.listen(port, host, () => {
  console.log(`CivicReady Agent listening at http://${host}:${port}/`);
});

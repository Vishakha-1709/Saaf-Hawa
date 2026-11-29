// Tiny local dev server: serves the static site and runs api/chat.js (no Vercel login needed).
// Usage: npm run dev   (Node 20.6+; keys are read from .env)
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const handler = require("./api/chat.js");

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const PUBLIC = ["index.html", "css", "js", "lib"]; // only these are served; .env and api/ never are
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function resolvePublic(urlPath) {
  const rel = decodeURIComponent(urlPath.split("?")[0]).replace(/^\/+/, "") || "index.html";
  const full = path.resolve(ROOT, rel);
  const inside = full === ROOT || full.startsWith(ROOT + path.sep);
  const top = path.relative(ROOT, full).split(path.sep)[0];
  return inside && PUBLIC.includes(top) ? full : null;
}

function serveStatic(req, res) {
  let file;
  try {
    file = resolvePublic(req.url);
  } catch {
    file = null;
  }
  if (!file) {
    res.statusCode = 404;
    return res.end("not found");
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.statusCode = 404;
      return res.end("not found");
    }
    res.setHeader("content-type", MIME[path.extname(file)] || "application/octet-stream");
    res.setHeader("x-content-type-options", "nosniff");
    res.end(data);
  });
}

function serveApi(req, res) {
  let raw = "";
  req.on("data", (c) => {
    raw += c;
    if (raw.length > 200000) req.destroy();
  });
  req.on("end", async () => {
    try {
      req.body = raw ? JSON.parse(raw) : undefined;
    } catch {
      req.body = undefined;
    }
    res.status = (c) => {
      res.statusCode = c;
      return res;
    };
    res.json = (o) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(o));
      return res;
    };
    try {
      await handler(req, res);
    } catch (e) {
      console.error(e);
      res.statusCode = 500;
      res.end("{}");
    }
  });
}

const server = http.createServer((req, res) =>
  req.url.split("?")[0] === "/api/chat" ? serveApi(req, res) : serveStatic(req, res)
);
if (require.main === module) server.listen(PORT, () => console.log(`Saaf Hawa running at http://localhost:${PORT}`));
module.exports = { server, resolvePublic };

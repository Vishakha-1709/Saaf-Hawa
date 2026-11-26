// Tiny local dev server: serves index.html and runs api/chat.js, no Vercel login needed.
// Usage: npm run dev   (needs Node 20.6+; keys are read from .env)
const http = require("http"), fs = require("fs"), path = require("path");
const handler = require("./api/chat.js");
const PORT = process.env.PORT || 3000;
http.createServer((req, res) => {
  if (req.url.split("?")[0] === "/api/chat") {
    let raw = ""; req.on("data", c => raw += c);
    req.on("end", async () => {
      try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = undefined; }
      res.status = c => { res.statusCode = c; return res; };
      res.json = o => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); return res; };
      try { await handler(req, res); } catch (e) { console.error(e); res.statusCode = 500; res.end("{}"); }
    });
    return;
  }
  fs.readFile(path.join(__dirname, "index.html"), (e, d) => { if (e) { res.statusCode = 404; return res.end("not found"); } res.setHeader("content-type", "text/html; charset=utf-8"); res.end(d); });
}).listen(PORT, () => console.log(`Saaf Hawa running at http://localhost:${PORT}`));

const http = require("http");
const fs = require("fs");
const path = require("path");

const HOST = "127.0.0.1";
const BASE_PORT = 8090;
const MAX_PORT = 8099;
const ROOT_DIR = path.resolve(__dirname);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".jpg": "image/jpeg"
};

function createServer() {
  return http.createServer((req, res) => {
    const reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
    if (reqPath === "/favicon.ico") {
      res.writeHead(204, { "Cache-Control": "no-store" });
      res.end();
      return;
    }

    const relPath = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
    const resolved = path.resolve(ROOT_DIR, relPath);

    if (resolved !== ROOT_DIR && !resolved.startsWith(ROOT_DIR + path.sep)) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      res.end("Forbidden");
      return;
    }

    fs.readFile(resolved, (err, data) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
        res.end("Not Found");
        return;
      }
      const ext = path.extname(resolved).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store"
      });
      res.end(data);
    });
  });
}

function listenWithFallback(port) {
  const server = createServer();
  server.once("error", (err) => {
    if (err.code === "EADDRINUSE" && port < MAX_PORT) {
      listenWithFallback(port + 1);
      return;
    }
    console.error("Failed to start server:", err);
    process.exit(1);
  });

  server.listen(port, HOST, () => {
    console.log(`Server running at http://localhost:${port}/`);
  });
}

listenWithFallback(BASE_PORT);

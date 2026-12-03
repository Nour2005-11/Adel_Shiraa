/**
 * ADL — zero-dependency static server (Node.js built-ins only).
 * Serves the project folder and falls back to index.html so client-side
 * routes such as /priority/H-10241 work on a hard refresh.
 *
 *   npm run dev        # http://localhost:3000
 *   PORT=8080 npm run dev
 */
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

function sendFile(res, filePath) {
  const ext = extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  createReadStream(filePath).pipe(res);
}

const server = createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    pathname = "/";
  }

  // Resolve inside ROOT only (prevents ../ traversal).
  const target = normalize(join(ROOT, pathname));
  if (!target.startsWith(ROOT)) {
    res.writeHead(403).end("Forbidden");
    return;
  }

  if (existsSync(target) && statSync(target).isFile()) {
    sendFile(res, target);
    return;
  }

  if (existsSync(target) && statSync(target).isDirectory()) {
    const index = join(target, "index.html");
    if (existsSync(index)) {
      sendFile(res, index);
      return;
    }
  }

  // SPA fallback
  sendFile(res, join(ROOT, "index.html"));
});

server.listen(PORT, () => {
  console.log(`\n  عَد ل · ADL\n  ➜  http://localhost:${PORT}\n`);
});

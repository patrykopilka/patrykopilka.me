// Serve two prebuilt sites on loopback. CI uses the bundled public Journal
// as the second site. Pass a second dist directory to exercise the real pair.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const web = fileURLToPath(new URL("../dist", import.meta.url));
const journal = process.argv[2] ? resolve(process.argv[2]) : web;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };

for (const [port, root] of [[4173, web], [4174, journal]]) {
  const host = "127.0.0.1:" + port;
  createServer(async (req, res) => {
    try {
      if (req.headers.host !== host) return res.writeHead(403).end();
      const path = decodeURIComponent(new URL(req.url, "http://" + host).pathname);
      const fixture = port === 4174 && journal === web && path === "/";
      const file = resolve(root, fixture ? "blog/index.html" : "." + path + (path.endsWith("/") ? "index.html" : ""));
      if (!file.startsWith(root + sep)) return res.writeHead(404).end();
      let body = await readFile(file);
      if (fixture) {
        body = body.toString().replace("<html ", '<html data-portfolio="http://127.0.0.1:4173" data-journal="http://127.0.0.1:4174" ')
          .replaceAll('href="/"', 'href="http://127.0.0.1:4173/#orbital"');
      }
      res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(port, "127.0.0.1", () => console.log("http://" + host + "/"));
}

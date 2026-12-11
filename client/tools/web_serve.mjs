// A small static server for the web build on this computer (127.0.0.1 only): `node client/tools/web.mjs` and the
// web smoke test (client/tests/web_smoke.mjs) use it. It sends no cross-origin isolation headers (COOP/COEP): the
// web build uses Godot's template without threads, which runs on any static host without them.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm',
  '.pck': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};

// Serves `dir` on 127.0.0.1. `port` 0 takes any free port; another port that is taken moves on to the next one, up
// to `tries` ports (unless `exact`). Resolves to { server, port, url } once it listens.
export function serveDir(dir, { port = 0, tries = 20, exact = false, log = false } = {}) {
  const root = resolve(dir);
  const server = createServer((req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400, { 'content-type': 'text/plain' });
      return res.end('bad request');
    }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('not found');
    }
    const size = statSync(file).size;
    if (log) console.log(`${req.method} ${path} ${size}`);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'content-length': size,
      'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).pipe(res);
  });
  return new Promise((ok, fail) => {
    let left = exact || port === 0 ? 1 : tries;
    const attempt = (p) => {
      server.once('error', (e) => {
        if (e.code === 'EADDRINUSE' && --left > 0) return attempt(p + 1);
        fail(e);
      });
      server.listen(p, '127.0.0.1', () => {
        const at = server.address().port;
        ok({ server, port: at, url: `http://127.0.0.1:${at}/` });
      });
    };
    attempt(port);
  });
}

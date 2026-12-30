// SPDX-License-Identifier: Apache-2.0
// The workbench: this computer only. Hands out public/, tools/ and work/, takes files into work/ (pictures, light), and
// passes everything that belongs to the office on to an Office Server, so that page and office have one address as they
// have in real life.
//   PORT=4320 OFFICE=http://127.0.0.1:8080 node web/tools/serve.mjs      then http://localhost:4320/world/?as=alice
// OVER=<folder>: another page that is made from this one's parts. Its own public/, tools/ and work/ are looked at first.
// INDEX=<file>: which page it is, when that folder has several (web/clubs: padel.html, soccer.html).
// http://localhost:4320/house/ and /tower/ are the demo (demo/), as the web page has it: it needs no Office Server. /repo/?repo=owner/name
// is the office of that public repository.
import { createServer, request } from 'node:http'
import { createReadStream, createWriteStream, readFileSync, statSync, mkdirSync } from 'node:fs'
import { connect } from 'node:net'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { page } from '../demo/page.mjs'
const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), over = process.env.OVER ? resolve(process.env.OVER) : null, roots = [...(over ? [over] : []), root], port = +(process.env.PORT ?? 4320), office = new URL(process.env.OFFICE ?? 'http://127.0.0.1:8080')
export const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' }
const theirs = /^\/(v0|\.well-known|play|board|join|oauth|healthz|mcp|admin|packs)(\/|$|\?)/
const pass = (req, res) => {
  const out = request({ host: office.hostname, port: office.port, method: req.method, path: req.url, headers: { ...req.headers, host: office.host, ...(req.headers.origin && { origin: office.origin }) } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
  out.on('error', () => { if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' }); res.end('{"error":"office_down","message":"No Office Server answers at the address of OFFICE."}') }); req.pipe(out)
}
const server = createServer((req, res) => {
  if (theirs.test(req.url)) return pass(req, res); let file = ''
  try { file = normalize(decodeURIComponent(req.url.split('?')[0])) } catch { return res.writeHead(404).end() }
  if (req.method === 'PUT') {
    const to = join(roots[0], 'work', file); if (!to.startsWith(join(roots[0], 'work') + sep) || !/^(127\.0\.0\.1|localhost)(:|$)/.test(req.headers.host ?? '')) return res.writeHead(403).end()
    mkdirSync(dirname(to), { recursive: true }); return void req.pipe(createWriteStream(to)).on('finish', () => res.writeHead(200).end('ok')).on('error', () => res.writeHead(500).end())
  }
  // the page's address in real life is /world/<build>/: here the build is always the files as they are now
  if (file === '/world') return res.writeHead(302, { location: '/world/' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '') }).end(); if (file.startsWith('/world/')) file = file.slice(6)
  if (['/house/', '/tower/', '/repo/'].includes(file)) return res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache' }).end(page(readFileSync(join(root, 'public/index.html'), 'utf8'), { look: file === '/tower/' ? 'tower' : 'house', repo: file === '/repo/', files: '/world/' }))
  // a tool that node reads too names the page's scripts by their place in the folders: ../../public/office/x.js
  if (file.startsWith('/public/')) file = file.slice(7)
  for (const base of file.startsWith('/demo/') ? [root] : ['public', 'tools', 'work'].flatMap(b => roots.map(r => join(r, b)))) {
    const at = join(base, file.endsWith('/') ? file + (file === '/' && process.env.INDEX || 'index.html') : file); if (!at.startsWith(base + sep)) continue
    let info; try { info = statSync(at) } catch { continue } if (!info.isFile()) continue
    res.writeHead(200, { 'content-type': TYPES[extname(at)] ?? 'application/octet-stream', 'content-length': info.size, 'cache-control': 'no-cache' }); return void createReadStream(at).pipe(res)
  }
  res.writeHead(404).end()
})
// the live line goes through as it is
server.on('upgrade', (req, sock, head) => {
  const far = connect(+office.port, office.hostname, () => { far.write(`${req.method} ${req.url} HTTP/1.1\r\n${Object.entries({ ...req.headers, host: office.host, ...(req.headers.origin && { origin: office.origin }) }).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n`); if (head.length) far.write(head); far.pipe(sock); sock.pipe(far) })
  for (const s of [far, sock]) s.on('error', () => { far.destroy(); sock.destroy() })
})
server.listen(port, '127.0.0.1', () => console.log(`workbench on http://localhost:${port}/world/ for the office at ${office.origin}`))

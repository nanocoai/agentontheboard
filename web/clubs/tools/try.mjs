// SPDX-License-Identifier: Apache-2.0
// "Try it" on this computer, from the files as they are now: no club's server is needed.
//   PORT=4385 node web/clubs/tools/try.mjs      http://localhost:4385/padel/   http://localhost:4385/soccer/   (?calm, ?look, ?gl)
import { createServer } from 'node:http'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { page } from '../demo/page.mjs'
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream' }
const clubs = fileURLToPath(new URL('..', import.meta.url)), port = +(process.env.PORT ?? 4385)
createServer((req, res) => {
  let file = ''; try { file = normalize(decodeURIComponent(req.url.split('?')[0])) } catch { return res.writeHead(404).end() } const [, sport] = file.match(/^\/(padel|soccer)\/$/) ?? []
  if (sport) { let html; try { html = page(sport, readFileSync(join(clubs, `public/${sport}.html`), 'utf8'), { files: '/files/' }) } catch (e) { return res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(e.message) } return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }).end(html) }
  if (file.startsWith('/files/')) for (const [base, name] of [[join(clubs, 'public'), file.slice(7)], [join(clubs, '../public'), file.slice(7)], [clubs, file.startsWith('/files/demo/') ? file.slice(7) : '']]) {
    const at = join(base, name); if (!name || !at.startsWith(join(base, sep))) continue; let info; try { info = statSync(at) } catch { continue } if (!info.isFile()) continue
    res.writeHead(200, { 'content-type': TYPES[extname(at)] ?? 'application/octet-stream', 'content-length': info.size, 'cache-control': 'no-cache' }); return void createReadStream(at).pipe(res)
  }
  res.writeHead(404).end()
}).listen(port, '127.0.0.1', () => console.log(`"Try it" on http://localhost:${port}/padel/ and /soccer/`))

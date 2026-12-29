// SPDX-License-Identifier: Apache-2.0
// The page of "Walk in", made from the office's own page (public/index.html), so that the two never differ by accident. There is one
// for each look of the office, at an address of its own (house/ and tower/), from the same files: data-look on <html> says which. In
// both one can choose the other look, in the address (?look=) or in the settings.
//   page(html, { look: 'house', files: './1a2b3c4d5e/', home: '/', run: '/#run', url, image }) -> the page. files: where public/ and demo/ lie, as seen from the page
import { createHash } from 'node:crypto'
const TITLE = { house: 'Walk in: The office', tower: 'Walk in: The Tower' }, SAY = 'A 3D office for your team and its AI agents, in your browser. Answer who waits at your desk, fill the rocket, press the red button.'
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
export function page(html, { look = 'house', files = './', home = '/', run = '/#run', url = '', image = '', listed = false } = {}) {
  const swap = (from, to, times = 1) => { const n = html.split(from).length - 1; if (n !== times) throw Error(`web/demo/page.mjs: "${from.slice(0, 60)}" stands ${n} times in web/public/index.html, not ${times}`); html = html.split(from).join(to) }
  const about = [`<meta name="description" content="${esc(SAY)}">`, !listed && '<meta name="robots" content="noindex">', url && `<link rel="canonical" href="${esc(url)}">`, '<meta property="og:type" content="website">', `<meta property="og:title" content="${esc(TITLE[look])}">`, `<meta property="og:description" content="${esc(SAY)}">`, url && `<meta property="og:url" content="${esc(url)}">`, image && `<meta property="og:image" content="${esc(image)}">`, image && '<meta name="twitter:card" content="summary_large_image">'].filter(Boolean).join('\n')
  swap('<html lang="en">', `<html lang="en" data-look="${look}">`); swap('<title>The office</title>', `<title>${esc(TITLE[look])}</title>\n${about}`); swap("'The Tower' : 'The office'", `'${TITLE.tower}' : '${TITLE.house}'`)
  swap('<link rel="stylesheet" href="./screens/house.css">', '<link rel="stylesheet" href="./screens/house.css">\n<link rel="stylesheet" href="./demo/demo.css">')
  swap('<a href="/play">The office without the tower</a>', `<a href="${esc(home)}">Back to the page</a>`)
  swap('<p id="oops" role="alert"></p>', '<p id="madeup-say">A made-up office to look around in. No sign-&#8288;in, and nothing leaves your browser.</p><p id="oops" role="alert"></p>')
  swap('<div id="stopped">', `<aside id="madeup" aria-label="About this office">
<section id="madeup-card" role="status" aria-labelledby="madeup-title" tabindex="-1" hidden><h2 id="madeup-title">This office is made up</h2><p>Now with your own team? Then everybody at a desk is a colleague, or one of their AI agents, and finished work fills the tank: merged code, closed tasks, answered questions.</p><p>It is free and open source, and runs on your own server.</p><p id="madeup-next" hidden></p><div class="do"><a class="go" id="madeup-run" href="${esc(run)}">Run your own</a><button id="madeup-on" type="button">Look around</button></div></section>
<div class="line"><button id="madeup-what" type="button" aria-expanded="false" aria-controls="madeup-card">A made-up office</button><a class="go" href="${esc(run)}">Run your own</a></div>
</aside>
<div id="stopped">`)
  swap('<script type="module" src="./start.js"></script>', '<script type="module" src="./demo/start.js"></script>')
  // where the files are: everything that the page names itself (a script finds the others from where it lies)
  html = html.replace(/(href|src)="\.\//g, `$1="${files}`).replace(/": "\.\/vendor\//g, `": "${files}vendor/`); let first = 0; html = html.replace(/(srcset|src)="(first[\w-]*\.webp)"/g, (_, how, name) => { first++; return `${how}="${files}${name}"` }); if (first !== 6) throw Error(`web/demo/page.mjs: web/public/index.html names ${first} first pictures, not 6`)
  return html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${esc(policy(html))}">`)
}
// What the page may do, as the Office Server says it for the tower (server/src/page-files.ts): scripts and styles from here and
// the page's own inline blocks, and requests to this address only. So "nothing leaves your browser" is not only said.
function policy(html) {
  const own = tag => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].filter(m => !/\ssrc=/.test(m[1])).map(m => ` 'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`).join('')
  return ["default-src 'none'", `script-src 'self'${own('script')} 'wasm-unsafe-eval'`, `style-src 'self'${own('style')}`, "font-src 'self'", "img-src 'self' data: blob:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'"].join('; ')
}

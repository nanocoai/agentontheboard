// SPDX-License-Identifier: Apache-2.0
// The pages of "Try it", made from the clubs' own pages (public/padel.html, public/soccer.html), so that they never differ by accident.
//   page('padel', html, { files: './1a2b3c4d5e/', home: '/', run: '/#run', url, image }) -> the page. files: where public/ and demo/ lie, as seen from the page
import { createHash } from 'node:crypto'
export const ABOUT = {
  padel: { name: 'The Court on the Whale', say: 'A padel club on the back of a sleeping whale, in your browser. What you move in real life wakes it. Tell your club, ring the bell, and it carries all of you to the moon.', more: 'With your own friends, every robot here is one of you. You move, the club hears it, and the whale carries you all a little further.' },
  soccer: { name: 'The Ring', say: 'A football club in a ring between the planets, in your browser. What you move in real life fills the stands. Tell your club, blow the whistle, and play the Cup Night together.', more: 'With your own friends, every robot here is one of you. You move, the club hears it, and the stands fill up for the Cup Night.' }
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
export function page(sport, html, { files = './', home = '/', run = '/#run', url = '', image = '', listed = false } = {}) {
  const { name, say, more } = ABOUT[sport], title = `Try it: ${name}`, swap = (from, to, times = 1) => { const n = html.split(from).length - 1; if (n !== times) throw Error(`web/clubs/demo/page.mjs: "${from.slice(0, 60)}" stands ${n} times in web/clubs/public/${sport}.html, not ${times}`); html = html.split(from).join(to) }
  const about = [`<meta name="description" content="${esc(say)}">`, !listed && '<meta name="robots" content="noindex">', url && `<link rel="canonical" href="${esc(url)}">`, '<meta property="og:type" content="website">', `<meta property="og:title" content="${esc(title)}">`, `<meta property="og:description" content="${esc(say)}">`, url && `<meta property="og:url" content="${esc(url)}">`, image && `<meta property="og:image" content="${esc(image)}">`, image && '<meta name="twitter:card" content="summary_large_image">'].filter(Boolean).join('\n')
  swap('<html lang="en">', `<html lang="en" data-club="${sport}">`); const [was] = html.match(/<title>[^<]*<\/title>/) ?? ['<title>']; swap(was, `<title>${esc(title)}</title>\n${about}`)
  swap(`<link rel="stylesheet" href="./${sport}/look.css">`, `<link rel="stylesheet" href="./${sport}/look.css">\n<link rel="stylesheet" href="./demo/demo.css">`)
  swap('<p id="oops"></p>', '<p id="madeup-say">A made-up club to try. No sign-&#8288;in, and nothing leaves your browser.</p><p id="oops"></p>')
  swap('<div id="stopped">', `<aside id="madeup" aria-label="About this club">
<section id="madeup-card" role="status" aria-labelledby="madeup-title" tabindex="-1" hidden><h2 id="madeup-title">This club is made up</h2><p>${esc(more)}</p><p>It is free and open source, and runs on your own server.</p><div class="do"><a class="go" id="madeup-run" href="${esc(run)}">Run your own</a><button id="madeup-on" type="button">Play on</button></div></section>
<div class="line"><button id="madeup-what" type="button" aria-expanded="false" aria-controls="madeup-card">A made-up club</button><a class="go" href="${esc(run)}">Run your own</a></div>
</aside>
<div id="stopped">`)
  swap(`<script type="module" src="./${sport}.js"></script>`, `<script type="module" src="./demo/start-${sport}.js"></script>\n<noscript><p>This page needs JavaScript. <a href="${esc(home)}">Back to the page</a></p></noscript>`)
  // where the files are: everything that the page names itself (a script finds the others from where it lies)
  html = html.replace(/(href|src|srcset)="(?:\.\/)?(?=[a-z]+\/[^:]*")/g, `$1="${files}`).replace(/": "\.\/vendor\//g, `": "${files}vendor/`)
  return html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${esc(policy(html))}">`)
}
// What the page may do, as the Office Server says it for a club's page (server/src/page-files.ts): scripts and styles from here and
// the page's own inline blocks, and requests to this address only. So "nothing leaves your browser" is not only said.
function policy(html) {
  const own = tag => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].filter(m => !/\ssrc=/.test(m[1])).map(m => ` 'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`).join('')
  return ["default-src 'none'", `script-src 'self'${own('script')} 'wasm-unsafe-eval'`, `style-src 'self'${own('style')}`, "font-src 'self'", "img-src 'self' data: blob:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'"].join('; ')
}

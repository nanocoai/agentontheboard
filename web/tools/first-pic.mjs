// first-pic.mjs [house|tower] : writes the first picture into the page: a tiny soft copy inside the page, the sharp one as an <img> (tools/first-pic.sh)
// The office's page has two looks, each with its own pictures (<template id="first-…">): there only the soft copies of that look are written.
// PLACE: the folder of the pictures, for a page that keeps them in one ("class/")
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
const dir = mkdtempSync(tmpdir() + '/first-'), page = 'public/index.html', place = process.env.PLACE ?? '', look = process.argv[2], soft = (from, x, y) => { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', `scale=${x * 8}:${y * 8}:flags=area,gblur=sigma=11,scale=${x}:${y}:flags=area`, '-frames:v', '1', `${dir}/s.png`]); execFileSync('cwebp', ['-quiet', '-q', '70', `${dir}/s.png`, '-o', `${dir}/s.webp`]); return `url(data:image/webp;base64,${readFileSync(`${dir}/s.webp`).toString('base64')})` }
const rule = (who, from, wide = 24) => `${who} { background-image: ${soft(`work/${from}-wide.png`, 48, 27)} } @media (max-aspect-ratio: 10/11) { ${who} { background-image: ${soft(`work/${from}-tall.png`, wide, 52)} } }`
const style = look === 'house' ? `<style id="soft-house">${rule('.house #first', 'first-house-day', 42)} ${rule('.house[data-hour=evening] #first', 'first-house-evening', 42)}</style>\n` : `<style id="soft">${rule('#first', 'first')}</style>\n`
let html = readFileSync(page, 'utf8'); const id = look === 'house' ? 'soft-house' : 'soft', old = new RegExp(`<style id="${id}">[^<]*</style>\\n`)
if (look) { if (!old.test(html)) throw new Error(`no <style id="${id}"> in ${page}`); html = html.replace(old, () => style) } else {
  html = html.replace(/<style id="soft">[\s\S]*?<div id="first"[\s\S]*?<\/div>\n/, ''); const at = html.indexOf('<canvas id="view"'); if (at < 0) throw new Error('no canvas in ' + page)
  html = html.slice(0, at) + style + `<div id="first" aria-hidden="true"><picture><source media="(max-aspect-ratio: 10/11)" srcset="${place}first-tall.webp"><img src="${place}first.webp" alt=""></picture></div>\n` + html.slice(at)
}
writeFileSync(page, html); console.log(page, style.length, 'letters')

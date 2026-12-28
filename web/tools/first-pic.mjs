// first-pic.mjs : writes the first picture into the page: a tiny soft copy inside the page, the sharp one as an <img> (tools/first-pic.sh)
// PLACE: the folder of the pictures, for a page that keeps them in one ("class/")
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
const dir = mkdtempSync(tmpdir() + '/first-'), page = 'public/index.html', place = process.env.PLACE ?? '', soft = (from, x, y) => { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', `scale=${x * 8}:${y * 8}:flags=area,gblur=sigma=11,scale=${x}:${y}:flags=area`, '-frames:v', '1', `${dir}/s.png`]); execFileSync('cwebp', ['-quiet', '-q', '70', `${dir}/s.png`, '-o', `${dir}/s.webp`]); return `url(data:image/webp;base64,${readFileSync(`${dir}/s.webp`).toString('base64')})` }
const own = `<style id="soft">#first { background-image: ${soft('work/first-wide.png', 48, 27)} } @media (max-aspect-ratio: 10/11) { #first { background-image: ${soft('work/first-tall.png', 24, 52)} } }</style>\n<div id="first" aria-hidden="true"><picture><source media="(max-aspect-ratio: 10/11)" srcset="${place}first-tall.webp"><img src="${place}first.webp" alt=""></picture></div>\n`
let html = readFileSync(page, 'utf8').replace(/<style id="soft">[\s\S]*?<div id="first"[\s\S]*?<\/div>\n/, ''); const at = html.indexOf('<canvas id="view"'); if (at < 0) throw new Error('no canvas in ' + page); writeFileSync(page, html.slice(0, at) + own + html.slice(at)); console.log(page, own.length, 'letters')

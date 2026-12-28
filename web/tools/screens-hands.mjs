// SPDX-License-Identifier: Apache-2.0
// Hands in front of the real page, for screens-walk.mjs and screens-deeds.mjs: a test browser, a real mouse, real keys. A press only
// counts when nothing lies over the button. The page stands still (?still) and the world makes a few coarse pictures after each step,
// so that the graphics card stays free. Importing this file opens the page: node <script> <session> <as> <w> <h>
// WORLD=0: the same screens over a still picture (tools/screens.html), without the tower: quick, and nothing for the graphics card.
//   page(code)      runs code on the page (S = the screens, L = the link)      click(selector, word)   key(k)   type(text)   turn(pictures)
//   step(name, go, want)   one step: what to do, and what must be true then     end()   the errors of the page, and how many steps were wrong
// A test browser without a window sends a key that no page takes again and again, thousands of times a second. KEYS takes each one
// at the very start, and still lets everybody after it see it as a fresh one.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const KEYS = `addEventListener('keydown',e=>{if(e.target.closest?.('input,textarea,select')||['Tab','Enter',' '].includes(e.key)||/^[a-z]$/i.test(e.key)&&document.querySelector('.side .search input'))return;e.preventDefault();Object.defineProperty(e,'defaultPrevented',{value:false})},true)`
export const base = `http://localhost:${process.env.SERVE ?? 4320}`, [s, as, w, h] = process.argv.slice(2), pause = ms => new Promise(r => setTimeout(r, ms)), b = (...a) => execFileSync('agent-browser', ['--session', s, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
export const page = code => { const out = execFileSync('agent-browser', ['--session', s, 'eval', '--stdin'], { encoding: 'utf8', input: `(async()=>{const S=game.office.screens,L=game.office.link,all=q=>[...document.querySelectorAll(q)],seen=e=>e.checkVisibility({opacityProperty:true})&&e.getBoundingClientRect().width>0;${code}})().then(r=>JSON.stringify(r??null),e=>JSON.stringify({wrong:String(e.stack??e)}))` }).trim(); let r = out; for (let i = 0; i < 2 && typeof r === 'string'; i++) try { r = JSON.parse(r) } catch { break } if (r?.wrong) throw Error(r.wrong); return r }
let bad = 0; const lines = [], tell = (name, text, ok = true) => { if (!ok) bad++; lines.push(text); console.log(`${ok ? '  ' : '! '}${name.padEnd(24)} ${text}`) }
// a press with the mouse on what a selector and a word find: the first that one can see. It may take a moment to be there, and to stand still
export async function click(q, word = '') {
  const at = page(`let e;for(let i=0;i<30&&!e;i++){if(i)await new Promise(r=>setTimeout(r,100));e=all(${JSON.stringify(q)}).find(e=>seen(e)&&(e.textContent+' '+(e.getAttribute('aria-label')??'')).includes(${JSON.stringify(word)}))}if(!e)throw Error('nothing there: ${q} ${word}');e.scrollIntoView({block:'nearest'});let r,was='';for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,60));r=e.getBoundingClientRect();const now=r.x.toFixed()+' '+r.y.toFixed();if(now===was)break;was=now}const x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return{x,y,free:!!t&&(e.contains(t)||t.contains(e)),over:t?.className?.baseVal??t?.className??t?.id??'nothing'}`)
  if (!at.free) throw Error(`"${q} ${word}" lies under ".${at.over}"`); b('mouse', 'move', String(Math.round(at.x)), String(Math.round(at.y))); b('mouse', 'down'); b('mouse', 'up'); await pause(120)
}
export const turn = (n = 8) => page(`for(let i=0;i<${n};i++){game.frame(1/30);await new Promise(r=>setTimeout(r,8))}return 1`), key = async k => { b('press', k); await pause(120) }, type = async t => { b('keyboard', 'type', t); await pause(200) }
export const now = () => page(`return{panel:S.panel?.name??null,deep:S.stack.length,title:document.querySelector('#side-title')?.textContent??'',coins:L.coins,wait:S.waitCard.shown,typing:S.typing,busy:S.busy,at:game.game.me.pos.toArray().map(v=>+v.toFixed(2)),focus:(a=>a?.className||a?.id||a?.localName)(document.activeElement)}`)
// one step: what to do, and what must be true then
export async function step(name, go, want) {
  try {
    await go(); turn(); let r = now(), no = want?.(r); for (let i = 0; i < 12 && no; i++) { await pause(200); turn(3); r = now(); no = want(r) }
    const over = page('await still();return covers()'); tell(name, no ? `${no} (${JSON.stringify(r)})` : over === 'fine' ? r.title || 'fine' : over, !no && over === 'fine')
  } catch (e) { tell(name, String(e.message).split('\n').slice(0, 3).join(' '), false) }
}
export const is = (panel, more) => r => r.panel !== panel ? `the panel is ${r.panel}, not ${panel}` : more?.(r), none = r => r.panel ? `${r.panel} is still open` : null

b('open', 'about:blank'); b('set', 'viewport', w, h, '1'); b('open', `${base}/${process.env.WORLD === '0' ? `screens.html?as=${as}&bar=0` : `world/?as=${as}&still`}`)
let open = false; for (let i = 0; i < 360 && !open; i++) { let r = ''; try { r = execFileSync('agent-browser', ['--session', s, 'eval', '--stdin'], { encoding: 'utf8', input: 'globalThis.game?.failed || document.body?.classList.contains("failed") ? "FAILED " + (document.getElementById("oops")?.textContent || globalThis.game?.failed) : globalThis.game?.ready && globalThis.game.office?.screens ? "open" : ""' }).trim() } catch {} if (r.includes('FAILED')) { console.log(`the page does not open: ${r}`); process.exit(1) } open = r === '"open"'; if (!open) await pause(250) } if (!open) { console.log('the page did not open in time: is the computer busy?'); process.exit(1) }
execFileSync('agent-browser', ['--session', s, 'eval', '--stdin'], { input: readFileSync(new URL('./screens-covers.js', import.meta.url), 'utf8') + ';"ok"' }); page(`const p=game.picture;p.want='fast';p.share=0.25;p.size();${KEYS};return 1`); turn(40); await key('w'); turn(20); page('await still();return 1')
export const phone = +w < 700 || +h < 520, world = process.env.WORLD !== '0' // is the tower there?
export function end() { const errors = b('errors').trim(), broken = page('return[...S.broken]'); for (const e of broken) { bad++; console.log(`! a part broke: ${e}`) } console.log(errors ? errors.split('\n').slice(0, 8).join('\n') : 'no errors on the page'); console.log(bad ? `${bad} of ${lines.length} steps are wrong` : `all ${lines.length} steps are fine`); process.exitCode = bad ? 1 : 0 }

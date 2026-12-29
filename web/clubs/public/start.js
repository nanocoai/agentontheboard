// SPDX-License-Identifier: Apache-2.0
// The first thing a club's page runs: who are we, which club is this? Then its world opens, with the panels over it.
//   ?as=ada   in a test club that lets everybody choose: who one is
import { Link } from './link/link.js'
import { Club, first } from './club/club.js'
const ask = new URLSearchParams(location.search), $ = id => document.getElementById(id)
const sorry = { gone: 'This club is not here any more.', forbidden: 'This club does not know you yet. Ask somebody who plays here to invite you.' }
// The panels did not come (the line broke just then): the world would stand there without a button. Only opening the page again helps,
// and only when there is a line again: without one the page would be gone
const again = e => {
  const open = () => fetch(location.href).then(r => r.ok ? location.reload() : Promise.reject(r.status)).catch(() => { b.textContent = 'The line is weak just now. Try again' })
  console.warn('no panels:', e.message); const b = Object.assign(document.createElement('button'), { textContent: 'A part of the page did not come. Open it again', onclick: open })
  Object.assign(b.style, { position: 'fixed', left: '50%', bottom: 'max(24px, env(safe-area-inset-bottom))', transform: 'translateX(-50%)', zIndex: 50, width: 'max-content', maxWidth: '88vw', textWrap: 'balance', padding: '14px 24px', border: 0, borderRadius: '99px', background: '#ffa64d', color: '#2b1500', font: 'inherit', fontWeight: 800, cursor: 'pointer' }); document.body.append(b); return null
}
export async function begin(run, { link = new Link({ as: ask.get('as') }) } = {}) {
  try { await link.open() } catch (e) { if (link.state === 'signed-out') return link.signIn(); $('oops').textContent = sorry[link.state] ?? 'The club does not answer. Try again in a moment.'; document.body.classList.add('failed'); return }
  const club = globalThis.club = new Club(link), me = first(club.person(club.me)?.name)
  // whose club it is, while it opens
  if (club.name) { const e = document.querySelector('#curtain h1'); e.dir = 'auto'; e.textContent = document.title = club.name } if (me) $('whose').textContent = `Hello, \u2068${me}\u2069!`
  return run(club, import('./panels/panels.js').then(p => place => globalThis.panels = new p.Panels(place, club).open(), again))
}

// SPDX-License-Identifier: Apache-2.0
// Puts the real panels over a still picture, with a stand-in for the world (panels-stand-in.js).
// In the console: panels.show('shop')   place.tell('use', { kind: 'person', id: 'ben' })   club.link.earn(20, 'x', 'Moved')
import { Link } from './link/link.js'
import { Club } from './club/club.js'
import { Panels } from './panels/panels.js'
import { chime } from './panels/sounds.js'
import { Sound } from './engine/sound.js'
import { StandIn } from './panels-stand-in.js'
import { line, made, unknown } from './panels-feeds.js'
const ask = new URLSearchParams(location.search), wrong = globalThis.wrong = [], scene = document.getElementById('scene'), CASTS = ['mint', 'blue', 'gold', 'violet', 'coral', 'sky']
addEventListener('error', e => wrong.push(e.message)); addEventListener('unhandledrejection', e => wrong.push(String(e.reason?.stack ?? e.reason))); addEventListener('securitypolicyviolation', e => wrong.push(`policy: ${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber} ${e.sample}`))
try {
  if (!ask.has('keep')) for (const k of Object.keys(localStorage)) if (k.startsWith('aob.')) localStorage.removeItem(k)
  const fake = ask.get('fake'), feed = fake && made(ask.get('sport') ?? 'padel', fake), link = fake ? line(ask.has('guest') ? unknown(feed) : feed) : new Link({ as: ask.get('as') ?? 'ada' }); if (!fake) await link.open(); if (ask.has('checker')) link.checker = true
  const club = globalThis.club = new Club(link), tall = innerHeight > innerWidth * 1.1; /* (a picture of the world as it is now, if somebody took one into work/) */ scene.style.backgroundImage = `url(./panels-${club.sport}${tall ? '-tall' : ''}.jpg), url(./assets/${club.sport}-first${tall ? '-tall' : ''}.webp)`; const cast = club.person(club.me)?.cast ?? `bot-${CASTS[0]}`; scene.firstElementChild.style.backgroundImage = `url(./screens/faces/${cast}.webp)`; scene.firstElementChild.style.backgroundPosition = '25% 0'; scene.firstElementChild.hidden = !club.me
  const score = document.createElement('div'); score.id = 'stand-score'; document.body.append(score); const place = globalThis.place = new StandIn(club, { scene, fast: +(ask.get('fast') ?? 1), song: new Sound(), chime }); for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => place.song.wake(), true); if (ask.has('seen')) localStorage.setItem('aob.tower.screens', JSON.stringify({ done: Object.fromEntries(['look', 'moved', 'played'].map(k => [`${link.feed.office.id} ${club.me} ${k}`, 1])) }))
  const panels = globalThis.panels = new Panels(place, club).open(); if (ask.get('show')) panels.show(ask.get('show'), JSON.parse(ask.get('with') ?? '{}'), { root: true }); if (ask.get('mode')) place.be(ask.get('mode'))
  // the lift-off: the film begins by the club's clock, and what the server says of it comes a moment later
  if (fake) { let up = null; setInterval(() => { const n = link.feed.flight?.next; if (!n || n.at === up || Date.parse(n.at) > link.now) return; up = n.at; place.fly(); setTimeout(() => link.land(), 700) }, 60) }
} catch (e) { console.error(e); wrong.push(String(e.stack)) } finally { document.body.classList.add('open') }

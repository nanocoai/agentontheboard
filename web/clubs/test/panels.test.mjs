// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/panels.test.mjs : every panel of both clubs, in every state of a club that we could think of, over a
// stand-in world and in a page that paints nothing (panels-page.mjs). What a person would stumble over is found here.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { openClub, pause } from './panels-page.mjs'
import { STATES } from '../tools/panels-feeds.js'
const here = path => fileURLToPath(new URL(path, import.meta.url)), SPORTS = ['padel', 'soccer'], sample = sport => JSON.parse(readFileSync(here(`../../../spec/v0/examples/feed.${sport}.sample.json`), 'utf8'))
const quiet = async (sport, state, how) => { const p = await openClub(sport, state, how), { now } = p.link; p.link.quick = true; Object.defineProperty(p.link, 'now', { get: () => now }); return p } // (its clock stands still)

// what one can open, with everything that it can be opened with
function cases({ club, place }) {
  const l = [], add = (name, data = {}, tabs = [null]) => { for (const tab of tabs) l.push([name, tab ? { ...data, tab } : data]) }, other = club.players.find(p => !p.me)?.id, games = [club.fixture.live, club.fixture.next, club.fixture.last, ...club.played.slice(0, 2)].filter(Boolean)
  add('moved'); add('believe'); add('shop'); for (const t of club.shop.things.filter((_, i) => i % 9 === 0)) add('shop', { id: t.id }); add('journey'); add('play', {}, ['all', 'solo', 'duel']); if (other) add('play', { person: other, tab: 'duel' }); add('pause'); for (const m of games) add('match', { id: m.id }, ['now', 'plays', null]); add('match')
  for (const won of [true, false, null]) add('result', { room: 'open', seats: [{ id: club.me, name: 'Ada', me: true, side: 0 }, { id: null, name: '', robot: true, side: 1 }], result: { won, score: won === null ? [2, 2] : won ? [5, 3] : [1, 5], coins: won ? 10 : 0, best: won ? 0 : 1 } })
  add('people'); for (const id of [club.me, other, 'bot:sky', 'nobody-at-all']) if (id) add('person', { id }); add('me', {}, ['me', 'week', 'coins']); add('board', {}, ['notes', 'moves', 'news']); for (const id of ['t_a', 't_gm', 't_m1', 't_unknown']) add('talk', { id }); add('note'); add('prefs', {}, ['you']); for (const way of ['keys', 'touch', 'pad']) add('prefs', { tab: 'hands', way }); void place; return l
}
// what is wrong with what stands there: nothing, as a rule
const RTL = /[\u0590-\u08ff]/, called = e => (e.getAttribute('aria-label') ?? e.getAttribute('title') ?? '') || [...e.childNodes].map(c => c.nodeType === 3 ? c.data : c.getAttribute('aria-hidden') === 'true' ? '' : c.getAttribute('aria-label') ?? called(c)).join('') || e.getAttribute('placeholder') || ''
function faults({ panels, wrong }) {
  const out = wrong.splice(0).map(e => `error: ${e.slice(0, 400)}`), { side, el } = panels; if (!side) return [...out, 'nothing is open']; if (!side.querySelector('#side-title')?.textContent.trim()) out.push('no title')
  const ids = new Set(), look = n => {
    if (n.nodeType === 3) { const t = n.data; if (/undefined|\bNaN\b|\[object|\bnull\b|Infinity/.test(t)) out.push(`a word that nobody wrote: "${t}"`); if (/\u2014/.test(t)) out.push(`a long dash: "${t}"`); if (RTL.test(t) && !/\u2068/.test(t)) { let p = n.parentElement; while (p && p.localName !== 'bdi' && p.getAttribute('dir') !== 'auto') p = p.parentElement; if (!p) out.push(`a name that may turn the line round: "${t}"`) } return }
    if (/undefined|\bNaN\b|\[object|\bnull\b/.test(n.getAttribute?.('aria-label') ?? '')) out.push(`a label that nobody wrote: "${n.getAttribute('aria-label')}"`); const id = n.getAttribute?.('id'); if (id) { if (ids.has(id)) out.push(`#${id} twice`); ids.add(id) }
    if (n.closest?.('svg') && n.localName !== 'svg') return; if (/^(button|a|input|textarea|select)$/.test(n.localName) && !n.closest('[hidden]') && !called(n).trim() && n.type !== 'file') out.push(`a ${n.localName} without a name: ${n.outerHTML.slice(0, 160)}`); for (const c of n.childNodes) look(c)
  }; look(el); for (const e of side.querySelectorAll('[aria-labelledby], [aria-controls], [aria-describedby]')) for (const k of ['aria-labelledby', 'aria-controls', 'aria-describedby']) { const id = e.getAttribute(k); if (id && !el.querySelector(`#${id}`)) out.push(`${k} leads to nothing: ${id}`) } return out
}

describe('every panel in every club', () => {
  for (const sport of SPORTS) for (const state of [...STATES, 'the sample feed']) it(`${sport}, ${state}`, async () => {
    const page = await quiet(sport, state === 'the sample feed' ? sample(sport) : state, STATES.indexOf(state) % 2 ? { w: 390, h: 844 } : {}), bad = []; assert.deepEqual(page.wrong.splice(0), [], 'home')
    for (const [name, data] of cases(page)) {
      page.panels.show(name, data, { root: true }); if (/board|talk|me|believe/.test(name)) await pause(5); const say = `${name} ${JSON.stringify(data).slice(0, 80)}`; page.panels.redraw(); bad.push(...faults(page).map(f => `${say}: ${f}`))
      // drawn again, and nothing happened: then nothing changes
      const was = page.side?.innerHTML; page.panels.redraw(); if (page.side?.innerHTML !== was) bad.push(`${say}: changes although nothing happened`)
    }
    page.panels.shut(); await pause(8); bad.push(...page.wrong.splice(0)); page.close(); assert.deepEqual([...new Set(bad)], [])
  })
})

// for people who like it calm nothing rolls to its place, it stands there at once: so things happen in another order
it('with less motion every panel opens too', async () => {
  for (const sport of SPORTS) for (const state of ['filling', 'ready', 'live']) {
    const page = await quiet(sport, state), { settings } = page.panels; settings.calm = 'on'; assert.equal(document.documentElement.classList.contains('calm'), true); assert.deepEqual(page.wrong.splice(0), [], 'home')
    for (const [name, data] of cases(page)) { const say = `${sport} ${state} ${name} ${JSON.stringify(data).slice(0, 80)}`; try { page.panels.show(name, data, { root: true }) } catch (e) { page.wrong.push(e) } await pause(1); assert.deepEqual(page.wrong.splice(0), [], say); assert.equal(page.panels.panel?.name, name, say) }
    page.panels.show('moved', {}, { root: true }); assert.equal(page.side.querySelector('.dial').getAttribute('aria-valuenow'), '45'); settings.calm = 'auto'; page.close()
  }
})

it('a tank that ran over: nobody has more lights than there are', async () => {
  const p = await quiet('soccer', 'ready'), f = p.link.feed.flight; Object.assign(f, { goal: 60, fuel: 240, ready: true, by: { [p.club.me]: 160, ben: 80 } }); p.link.set('flight'); p.panels.show('journey', {}, { root: true })
  assert.equal(p.side.querySelector('.givers .roll .vh').textContent, '40'); assert.match(p.side.querySelector('.givers').textContent, /of these seats are yours/); p.close()
})

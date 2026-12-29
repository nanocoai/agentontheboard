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
  }; look(el); for (const [t] of side.textContent.matchAll(/You (?!always\b|miss\b|pass\b|press\b|guess\b)[a-z]+s\b/g)) out.push(`the verb does not go with it: "${t}"`); if (/ and \S+ and (?:\d+|[a-z]+) more/.test(side.textContent)) out.push('"and" twice in one list'); for (const e of side.querySelectorAll('[aria-labelledby], [aria-controls], [aria-describedby]')) for (const k of ['aria-labelledby', 'aria-controls', 'aria-describedby']) { const id = e.getAttribute(k); if (id && !el.querySelector(`#${id}`)) out.push(`${k} leads to nothing: ${id}`) } return out
}

describe('every panel in every club', () => {
  for (const sport of SPORTS) for (const state of [...STATES, 'the sample feed']) it(`${sport}, ${state}`, async () => {
    const page = await quiet(sport, state === 'the sample feed' ? sample(sport) : state, STATES.indexOf(state) % 2 ? { w: 390, h: 844 } : {}), bad = []; assert.deepEqual(page.wrong.splice(0), [], 'home')
    for (const [name, data] of cases(page)) {
      page.panels.show(name, data, { root: true }); if (/board|talk|me|believe/.test(name)) await pause(5); const say = `${name} ${JSON.stringify(data).slice(0, 80)}`; page.panels.redraw(); bad.push(...faults(page).map(f => `${say}: ${f}`))
      const end = [...page.side?.querySelectorAll('button') ?? []].find(b => /how it ended/.test(b.textContent)); if (end) { end.click(); await pause(2); page.panels.redraw(); bad.push(...faults(page).map(f => `${say}, told: ${f}`)) }
      // drawn again, and nothing happened: then nothing changes
      const was = page.side?.innerHTML; page.panels.redraw(); if (page.side?.innerHTML !== was) bad.push(`${say}: changes although nothing happened`)
    }
    page.panels.shut(); await pause(8); bad.push(...page.wrong.splice(0)); page.close(); assert.deepEqual([...new Set(bad)], [])
  })
})

// A guest only looks around: every panel stands there too, without a word that somebody wrote for the people of the club, and whatever
// one presses in it, nobody asks the server for anything (it would say no)
const THEIRS = ['moved', 'believe', 'me', 'talk', 'note'] // no way leads a guest to these
describe('every panel for a guest', () => {
  for (const sport of SPORTS) for (const state of ['filling', 'fresh', 'empty', 'soon', 'live', 'ready', 'over']) it(`${sport}, ${state}`, async () => {
    const page = await quiet(sport, state, { guest: true, ...(state === 'filling' && { w: 390, h: 844 }) }), { panels, place, link } = page, bad = [], pressed = new Set(['result']), all = () => [...page.side.querySelectorAll('button')], open = async (name, data) => { place.stop(); if (place.game) place.leave(); panels.shut(); panels.show(name, data, { root: true }); await pause(1) }; assert.deepEqual(page.wrong.splice(0), [], 'home')
    for (const [name, data] of cases(page).filter(([name]) => !THEIRS.includes(name))) {
      const say = `${name} ${JSON.stringify(data).slice(0, 80)}`; await open(name, data); bad.push(...faults(page).map(f => `${say}: ${f}`)); const text = page.side.textContent, own = /\byour\b(?! best)|\bYour\b|I moved|to go\b|\bare yours/.exec(name === 'prefs' ? '' : text); if (own) bad.push(`${say}: "${text.slice(Math.max(0, own.index - 40), own.index + 40)}"`)
      if (!pressed.has(name)) for (let i = 0; i < all().length; i++) { const b = all()[i], what = called(b); b.click(); await pause(0); if (THEIRS.includes(panels.panel?.name)) bad.push(`${say}: "${what}" leads to ${panels.panel.name}`); if (link.did) { bad.push(`${say}: "${what}" asks for ${JSON.stringify(link.did.pop())}`); link.did = undefined } await open(name, data) } pressed.add(name)
    }
    bad.push(...page.wrong.splice(0)); page.close(); assert.deepEqual([...new Set(bad)], [])
  })
})

// what a phone really has: its browser takes a part of the window. There the head of a panel is lower, so that the shop shows its things
it('a short window has a low head, a usual one has the high one', async () => {
  for (const [w, h, short, long] of [[375, 553, true, 620], [390, 664, true, 620], [844, 340, true, 620], [390, 844, false, 460], [1280, 720, false, 460], [900, 640, false, 460], [600, 960, false, 600], [768, 1024, false, 780], [600, 690, true, 780]]) {
    const page = await quiet('padel', 'filling', { w, h }), { panels } = page; panels.show('shop', {}, { root: true }); panels.draw(); const lines = page.side.querySelector('.head-lines').getAttribute('viewBox'); assert.equal(panels.el.classList.contains('short'), short, `${w}x${h}`); assert.equal(lines, `0 0 ${long} 96`, `the lines reach to the end of the panel, ${w}x${h}`); assert.deepEqual(page.wrong, []); page.close()
  }
})

// on a phone the faces stand where nothing covers them: above the card, or beside it when the phone lies
it('the world hears which part of a phone is free, with a card and without one', async () => {
  for (const [w, h, way] of [[390, 844, 'stands'], [844, 390, 'lies'], [1280, 720, 'wide']]) {
    const page = await quiet('padel', 'filling', { w, h }), { panels } = page, free = () => { panels.draw(); return panels.free }; assert.ok(panels.hud.now, 'a card is there'); const with_ = free(), whole = { x: 0, y: 0, w, h }
    if (way === 'lies') assert.deepEqual([with_.y, with_.h, with_.x + with_.w, with_.x > 0], [0, h, w, true]); else if (way === 'stands') assert.ok(with_.x === 0 && with_.w === w && with_.h < h); else assert.deepEqual(with_, whole)
    panels.hud.away = { has: () => true, add() {}, delete() {} }; panels.draw(); await pause(20); if (way !== 'stands') assert.deepEqual(free(), whole, 'the card is gone'); assert.deepEqual(page.wrong, []); page.close()
  }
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

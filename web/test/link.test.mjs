// SPDX-License-Identifier: Apache-2.0
// The line to the office against a real Office Server (web/tools/office.sh): the feed, a new event, an action that costs
// coins, a refusal, the board, and a lost line that comes back.   node --test web/test/link.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Link } from '../public/link/link.js'
const base = process.env.OFFICE ?? 'http://127.0.0.1:8490', life = (...a) => new Promise((ok, no) => execFile('fnm', ['exec', '--using', '24', '--', 'node', fileURLToPath(new URL('../dev/life.mjs', import.meta.url)), ...a], (e, o, x) => e ? no(Error(x)) : ok(o)))
const until = async (what, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { const r = what(); if (r) return r; await new Promise(r => setTimeout(r, 40)) } throw Error('waited too long') }
test('the line to the office', async t => {
  const ada = new Link({ base, as: 'ada' }), ben = new Link({ base, as: 'ben' }); t.after(() => { ada.end('gone'); ben.end('gone') }); await ada.open(); await ben.open()
  await t.test('who we are and who is here', () => { assert.equal(ada.me, 'ada'); assert.ok(ada.feed.people.length >= 13); assert.equal(ada.person('ada-bot').owner, 'ada'); assert.ok(ada.can('buy')) })
  await t.test('the live line', async () => { await until(() => ada.state === 'live' && ben.state === 'live') })
  await t.test('something happens and both hear it once', async () => {
    const heard = []; const off = ada.on('event', e => heard.push(e)); await life('merge', 'dora'); const e = await until(() => heard.find(e => e.kind === 'merged' && e.actor === 'dora')); off(); assert.ok(e.score?.xp > 0, 'it pays'); assert.equal(ada.feed.events.filter(x => x.id === e.id).length, 1)
  })
  await t.test('buying costs coins, and everybody sees it', async () => {
    const before = ada.coins, item = ada.feed.shop.catalog.find(c => c.price > 0 && c.price <= before && !c.locked && !(ada.feed.shop.inventory.ada?.owned ?? []).includes(c.id)); if (!item) return t.skip?.('nothing left to buy')
    const seen = until(() => ben.feed.shop.inventory.ada?.owned?.includes(item.id)), r = await ada.act('buy', { item: item.id }); assert.ok(r.ok, r.error?.message); assert.equal(r.coins, before - item.price); await seen
    const again = await ada.act('buy', { item: item.id }); assert.equal(again.ok, false); assert.equal(again.error.code, 'already_owned')
  })
  await t.test('a clap reaches the other one', async () => { let got = null; ben.on('clap', m => { got = m }); const before = ben.feed.live?.claps ?? 0, r = await ada.act('clap', {}); assert.ok(r.ok, r.error?.message); await until(() => got || (ben.feed.live?.claps ?? 0) > before) })
  await t.test('an ask on the board makes a wait, an answer ends it', async () => {
    assert.ok(ada.board, 'the test office has a board'); const th = await ada.board.post({ title: 'Which colour for the lift?', body: 'Red or blue?', ask: ['ben'] }); const waiting = async () => (await ben.board.list('waiting')).threads.some(x => x.id === th.id); assert.ok(await waiting(), 'the board says at once that it waits (the feed only after 20 minutes)'); await ben.board.reply(th.id, { body: 'Red, please. It fits the button.' }); assert.equal(await waiting(), false)
  })
  await t.test('a lost line comes back', async () => { ada.sock.close(); await until(() => ada.state === 'live' && ada.sock?.readyState === 1, 9000) })
})

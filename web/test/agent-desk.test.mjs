// SPDX-License-Identifier: Apache-2.0
// The desk of an AI agent of mine: who is asked whom a thing is for, what the one button says and does (public/screens/for-agent.js), what the agent says
// (office/thanks.js), how a new thing comes (office/desk.js), and where the eye goes (house/at-desk.js). What an office allows is tested at the server
// (server/test/agent-desks.test.ts), and how the demo office plays it in demo.test.mjs. No browser.
//   node --test web/test/agent-desk.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { after, test } from 'node:test'
import { all, paper, press, says } from './dom.mjs'
const web = new URL('../public/', import.meta.url), THREE = { three: 'build/three.webgpu.js', 'three/webgpu': 'build/three.webgpu.js', 'three/tsl': 'build/three.tsl.js' }; registerHooks({ resolve: (name, at, next) => next(THREE[name] ?? (name.startsWith('three/addons/') ? name.replace('three/addons', 'examples/jsm') : 0) ? new URL(`vendor/three/${THREE[name] ?? name.replace('three/addons', 'examples/jsm')}`, web).href : name, at) })
const pen = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: 9 * String(t).length }) : () => ({ addColorStop() {} }), set: (o, k, v) => { o[k] = v; return true } })
const free = paper('house'), make = document.createElement; document.createElement = t => Object.assign(make(t), { width: 0, height: 0, getContext: () => pen }); document.fonts = { ready: Promise.resolve() }; after(() => free())
globalThis.location = new URL('http://office.test/house/'); globalThis.innerWidth = 1440; globalThis.innerHeight = 900; let less = false; globalThis.matchMedia = () => ({ matches: less, addEventListener() {} })
const T = await import('three/webgpu'), { Theirs, forDesk, mates, whom } = await import('../public/screens/for-agent.js'), { whose } = await import('../public/screens/words.js'), { Goods, deed, sheet } = await import('../public/screens/item.js'), { Market, Ware } = await import('../public/screens/shop.js'), { Folk } = await import('../public/screens/people.js'), { Person } = await import('../public/screens/person.js'), { speak } = await import('../public/screens/words.js'), { thanks } = await import('../public/office/thanks.js')
const { Desk } = await import('../public/office/desk.js'), { Director } = await import('../public/office/director.js'), { AtDesk } = await import('../public/house/at-desk.js'), { DESKS, RISE, planOf } = await import('../public/house/plan.js'), { Crew } = await import('../public/house/staff.js'); speak('en')

// the catalogue as the office has it: every thing with its slot and price
const YAML = readFileSync(new URL('../../server/catalog/default.yaml', import.meta.url), 'utf8').split('\nupgrades:')[0], CATALOG = [...YAML.matchAll(/^  - \{ id: ([\w-]+), name: "?([^",}]+)"?,(.*)\}/gm)].map(([, id, name, rest]) => ({ id, name, tab: /tab: (\w+)/.exec(rest)?.[1], slot: /slot: (\w+)/.exec(rest)?.[1] ?? /place: (\w+)/.exec(rest)?.[1], price: +(/price: (\d+)/.exec(rest)?.[1] ?? 0), level_min: +(/level_min: (\d+)/.exec(rest)?.[1] ?? 1) })).filter(i => i.slot), TABS = [...YAML.matchAll(/^  - \{ id: ([a-z]+), name: ([^,}]+)( \}|, icon)/gm)].map(m => ({ id: m[1], name: m[2].trim() }))
const thing = id => CATALOG.find(i => i.id === id) ?? assert.fail(`no ${id} in the catalogue`)
/** An office in which I ("ana") have the agents of this list. inventory: who has what. */
function office({ agents = ['Beep'], can = ['buy', 'give'], coins = 500, level = 3, inventory = {}, me = 'ana' } = {}) {
  const people = [{ id: 'ana', kind: 'human', name: 'Ana' }, { id: 'bo', kind: 'human', name: 'Bo' }, ...agents.map(name => ({ id: name.toLowerCase().replaceAll(' ', '-'), kind: 'agent', name, owner: 'ana' })), { id: 'rusty', kind: 'agent', name: 'Rusty', owner: 'bo' }], full = Object.fromEntries(Object.entries(inventory).map(([id, v]) => [id, { owned: [], shown: [], worn: {}, ...v }]))
  const feed = { office: { name: 'Test Office', rules: {}, layout: { wings: [] } }, people, presence: {}, events: [], scores: {}, shop: { tabs: TABS, catalog: CATALOG, inventory: full, desk: { spots: 3, big_spots: 5, big_desks: ['big-desk'], floor_spots: 2, shelf_spots: 3 } } }, link = { feed, me, coins, now: Date.UTC(2026, 5, 17), person: id => people.find(p => p.id === id), has: k => k === 'shop', can: k => can.includes(k), score: () => ({ level: { n: level } }) }
  const did = [], heard = [], s = { link, folk: new Folk(link), panels: {}, once: new Set(), settings: { seen: () => null, see() {}, do() {} }, hud: { from() {} }, stack: [], sound: k => heard.push(k), soon() {}, redraw() {}, shut() {}, toast: t => heard.push(says(t.text)), show: (...a) => did.push(['show', ...a]), ask_: async (id, el, go) => go() }
  s.office = { trying: null, waits: { mine: [], asked: [] }, worn: () => full.ana?.worn ?? {}, try: i => did.push(['try', i?.id ?? null]), go() {}, forAgent: async (what, i, who) => { did.push([what, i.id, who]); if (what === 'back') { const from = full[who], to = full.ana ??= { owned: [], shown: [], worn: {} }; from.owned = from.owned.filter(x => x !== i.id); to.owned.push(i.id) } return { ok: true } }, show: async i => { did.push(['show mine', i.id]); return { ok: true } }, wear: async i => { did.push(['wear mine', i.id]); return { ok: true } } }
  s.goods = new Goods(s); return { s, link, feed, did, heard, inventory: full }
}
const button = (s, id, how) => { const e = deed(new Theirs(s, 'beep'), thing(id), how); return { e, says: e && says(e), label: e?.getAttribute('aria-label'), shut: e?.getAttribute('aria-disabled') === 'true' } }, chips = l => all(l, 'button.pick').map(e => says(e) + (e.classList.contains('on') ? ' *' : ''))

test('only whoever has an agent is asked whom it is for, and only for a desk', () => {
  const at = (o, tab = 'desk', who) => { const { s } = office(o), m = new Market(s, { tab, who }); m.open(); return { m, chips: chips(m.foot() ?? []) } }
  assert.deepEqual(at({}).chips, ['For me *', 'For Beep']); assert.deepEqual(at({}, 'desk', 'beep').chips, ['For me', 'For Beep *']); assert.deepEqual(at({ agents: ['Beep', 'Mila'] }, 'desk', 'mila').chips, ['For me', 'For Beep', 'For Mila *'])
  assert.deepEqual(at({ agents: [] }).chips, [], 'I have no agent'); assert.deepEqual(at({ can: ['buy'] }).chips, [], 'an office that cannot do it: an older server, a classroom, a club, a public repository'); assert.deepEqual(at({}, 'wear').chips, [], 'an agent has its look for that')
  assert.deepEqual(mates(office({}).link).map(p => p.id), ['beep'], 'never the agent of somebody else'); assert.equal(whom(at({ me: 'bo', agents: [] }).m) && mates(office({ me: 'bo' }).link)[0].id, 'rusty')
  // somebody asks for the desk of an agent that is not theirs, or one that has left: then it is my own shop
  for (const who of ['rusty', 'nobody']) { const { m } = at({}, 'desk', who); assert.equal(m.mate, null); assert.equal(m.title, 'Shop') }
})

test('the one button: buy it for them, give them mine, take back what they have', () => {
  const has = (beep, ana) => office({ inventory: { beep, ana } }).s, lamp = 'lava-lamp'
  const buy = button(office().s, lamp); assert.equal(buy.says, 'Buy for Beep 20 coins'); assert.equal(buy.label, 'Buy for Beep, 20 coins'); assert.equal(buy.shut, false); assert.equal(button(office().s, lamp, { small: true }).says, 'Buy 20 coins', 'at the foot of the list, where the chips say for whom'); assert.equal(button(office().s, lamp, { small: true }).label, 'Buy for Beep, 20 coins')
  assert.equal(button(has({}, { owned: [lamp] }), lamp).says, 'Give it to Beep'); assert.equal(button(has({ owned: [lamp], shown: [lamp] }), lamp).says, 'Take it back'); assert.equal(button(has({ owned: [lamp] }), lamp).says, 'Use it')
  // I have the same one: it cannot come back to me, so it is put away there
  assert.equal(button(has({ owned: [lamp], shown: [lamp] }, { owned: [lamp] }), lamp).says, 'Put it away'); assert.equal(button(has({ owned: ['big-desk'], worn: { deskset: 'big-desk' } }), 'big-desk').says, 'Take it back')
  // what I cannot buy yet: my coins and my level count, not the agent's
  assert.ok(button(office({ coins: 5 }).s, lamp).shut); const throne = button(office().s, 'throne'); assert.ok(throne.shut); assert.equal(all(throne.e, 'svg').length + all(throne.e, 'i.icon').length > 0, true, 'a lock'); assert.equal(button(office({ level: 4 }).s, 'throne').shut, false)
  assert.equal(button(office({ agents: [] }).s, lamp).says.startsWith('Buy for'), true); const long = office({ agents: ['Sir Testalot the Third'] }); assert.equal(says(new Theirs(long.s, 'sir-testalot-the-third').deed(thing(lamp))), 'Buy 20 coins', 'a long name does not fit into a button')
})
test('a full desk says so before anything is paid', () => {
  const three = ['rubber-duck', 'pizza', 'globe'], { s } = office({ inventory: { beep: { owned: three, shown: three } } }), lamp = button(s, 'lava-lamp'); assert.ok(lamp.shut); assert.match(says(sheet(new Theirs(s, 'beep'), thing('lava-lamp'))), /Beep's desk is full\. Take something back first\./)
  const m = new Market(s, { tab: 'desk', who: 'beep' }); m.now = 'lava-lamp'; assert.match(says(m.foot()), /Beep's desk is full\. Take something back first\./); assert.equal(button(s, 'big-desk').shut, false, 'another desk fits always'); assert.equal(button(s, 'pizza').says, 'Take it back')
  const big = office({ inventory: { beep: { owned: [...three, 'big-desk'], shown: three, worn: { deskset: 'big-desk' } } } }); assert.equal(button(big.s, 'lava-lamp').shut, false, 'a big desk has room for five'); const two = ['monstera', 'mini-fridge'], floor = office({ inventory: { beep: { owned: two, shown: two } } }); assert.match(says(sheet(new Theirs(floor.s, 'beep'), thing('arcade'))), /No more room beside Beep's desk\./)
})
test('a press does it for the agent, once: the button is another one right after, and a double press must not undo it', async () => {
  const { s, did, heard } = office(), goods = new Theirs(s, 'beep'); await goods.does('buy', thing('lava-lamp'), null); await goods.does('back', thing('lava-lamp'), null); assert.deepEqual(did, [['buy', 'lava-lamp', 'beep']]); assert.deepEqual(heard, ['buy'])
  goods.done = 0; s.office.forAgent = async () => ({ ok: false, error: { message: 'no' } }); await goods.does('give', thing('globe'), null); assert.equal(goods.done, 0, 'what was refused can be tried again at once')
})
test('what comes back stands on my own desk again, where there is a place for it', async () => {
  const back = async (id, ana) => { const { s, did, heard } = office({ inventory: { beep: { owned: [id], shown: [id] }, ana } }); await new Theirs(s, 'beep').does('back', thing(id), null); assert.equal(did[0][0], 'back'); assert.ok(heard.includes(`${thing(id).name} is yours again.`)); return did.slice(1) }
  assert.deepEqual(await back('rubber-duck', {}), [['show mine', 'rubber-duck']]); assert.deepEqual(await back('rubber-duck', { owned: ['pizza', 'globe', 'bonsai'], shown: ['pizza', 'globe', 'bonsai'] }), [], 'my desk is full: it waits in the shop')
  assert.deepEqual(await back('big-desk', {}), [['wear mine', 'big-desk']]); assert.deepEqual(await back('big-desk', { owned: ['standing-desk'], worn: { deskset: 'standing-desk' } }), [], 'I have another desk, and like it')
  // a real office answers first, and its feed says a moment later that the thing is mine
  const { s, did } = office({ inventory: { beep: { owned: ['globe'], shown: ['globe'] } } }); s.office.forAgent = async () => ({ ok: true }); await new Theirs(s, 'beep').does('back', thing('globe'), null); assert.deepEqual(did, [['show mine', 'globe']])
})

test('the shop for an agent: its name, only things for a desk, and what is there or could be given stands first', () => {
  const { s, did } = office({ inventory: { beep: { owned: ['globe'], shown: ['globe'] }, ana: { owned: ['rubber-duck', 'crown'] } } }), m = new Market(s, { tab: 'desk', who: 'beep' }); m.open(); assert.equal(m.title, 'Beep\'s desk')
  const wares = () => all(m.draw(), 'button.ware'), names = wares().map(e => e.getAttribute('data-id')); assert.ok(names.length > 20 && names.every(id => forDesk(thing(id))), names.join()); const said = id => wares().find(e => e.getAttribute('data-id') === id); assert.match(says(said('globe')), /On show.*Has it/); assert.match(says(said('rubber-duck')), /Yours$/); assert.equal(said('rubber-duck').getAttribute('aria-label'), 'Rubber duck, yours'); assert.equal(said('globe').getAttribute('aria-label'), 'Globe, has it, in use')
  const onDesk = names.filter(id => thing(id).slot === 'desk'); assert.deepEqual(new Set(onDesk.slice(0, 2)), new Set(['globe', 'rubber-duck']))
  // a press on a thing shows what it is, and dresses nobody: not me either. The thing stays when one asks for whom
  m.now = 'racing-chair'; m.wears(); assert.deepEqual(did, []); press(all(m.foot(), 'button.pick')[0]); assert.equal(m.mate, null); assert.equal(m.title, 'Shop'); assert.equal(m.want, 'racing-chair'); press(all(m.foot(), 'button.pick')[1]); assert.equal(m.mate, 'beep')
  // its own page is about the same agent
  m.now = 'racing-chair'; press(all(m.foot(), 'button.tray-look')[0]); assert.deepEqual(did.at(-1), ['show', 'ware', { id: 'racing-chair', who: 'beep' }]); const page = new Ware(s, did.at(-1)[2]); assert.equal(page.mate, 'beep'); assert.match(says(page.draw()), /Its chair.*Buy for Beep 160/); assert.doesNotMatch(says(page.draw()), /Try it on|\byour\b/i)
  assert.match(says(new Ware(s, { id: 'racing-chair' }).draw()), /Your chair.*Try it on/)
})
test('a name that ends in s', () => {
  const { s } = office({}), { of } = s.folk; s.folk.of = id => id === 'beep' ? { ...of.call(s.folk, id), name: 'Team reviews' } : of.call(s.folk, id)
  assert.equal(new Market(s, { tab: 'desk', who: 'beep' }).title, 'Team reviews\' desk'); assert.match(new Theirs(s, 'beep').noRoom(thing('globe')), /^Team reviews' desk is full/); assert.equal(whose('Beep'), 'Beep\'s')
})
test('who has many agents: the chosen one stands in the middle of the row, and after that the row is mine to move', () => {
  const { s } = office({}), m = new Market(s, { tab: 'desk', who: 'beep' }); m.want = m.to = null; const box = (left, top, width, height) => ({ getBoundingClientRect: () => ({ left, top, width, height }) })
  const row = { scrollLeft: 0, scrollTop: 0, ...box(0, 0, 386, 48), querySelector: () => box(700, 4, 200, 40) }, el = { querySelector: q => q === '.whom' ? row : null }
  m.drawn(el); assert.deepEqual([row.scrollLeft, row.scrollTop], [607, 0]); row.scrollLeft = 20; m.drawn(el); assert.equal(row.scrollLeft, 20); m.who = null; m.drawn(el); assert.equal(row.scrollLeft, 627, 'another one: once more')
})
test('one comes from the card of one\'s own agent, and of no other', () => {
  const card = (id, o) => { const { s, did } = office(o), p = new Person(s, { id }), l = all(p.deeds(p.p, {}), 'button.deed'), b = l.find(e => says(e) === 'Build its desk'); return { b, did } }, { b, did } = card('beep'); press(b); assert.deepEqual(did, [['show', 'market', { tab: 'desk', who: 'beep' }]])
  for (const [id, o] of [['rusty'], ['bo'], ['ana'], ['beep', { can: ['buy'] }], ['beep', { me: null }]]) assert.equal(card(id, o).b, undefined, `${id} ${JSON.stringify(o ?? '')}`)
})

test('the agent says something about each thing for a desk: one short line of its own, and another one the very first time', () => {
  const l = CATALOG.filter(forDesk), lines = l.map(i => thanks(i.id)), any = new Set([0, 1, 2, 3, 4, 5].map(n => thanks('not-in-the-catalogue', false, n))); assert.ok(l.length > 20 && any.size === 4); assert.equal(new Set(lines).size, l.length, 'nobody says the same twice'); for (const [k, t] of lines.entries()) { assert.ok(!any.has(t), `${l[k].id} has no line of its own`); assert.ok(t.length <= 40 && /[.!?]$/.test(t), t) }
  assert.equal(thanks('globe', true), 'For me? I only wanted more tokens.')
  // once, whether the feed knows of the new thing already or not. And an office without jokes hears only what it is
  const said = [], gets = (owned, feed = {}) => { Director.prototype.thanks.call({ robot: () => ({}), sees: () => true, party() {}, stage: { names: { say: (p, t) => said.push(t) } }, link: { feed: { office: {}, shop: { inventory: { beep: owned && { owned } } }, ...feed } } }, 'beep', { ref: 'globe', title: 'Globe' }); return said.at(-1) }
  for (const first of [null, [], ['globe']]) assert.equal(gets(first), thanks('globe', true)); for (const more of [['pizza'], ['pizza', 'globe']]) assert.equal(gets(more), 'Hello, world!'); assert.equal(gets([], { office: { features: { ambient_banter: false } } }), 'Globe!')
})
test('what is new on a desk pops up; what stood there stands still, and so does everything for whoever wants it calm', () => {
  const at = (...l) => ({ id: 'beep', list: l.map(name => ({ name, R: Float32Array.of(0, 0, 0, 2) })) }), { comes, pop } = Desk.prototype, sizes = s => s.list.map(q => +q.R[3].toFixed(2)), old = at('duck'), now = at('duck', 'lamp'); comes(now, old); assert.deepEqual(sizes(now), [2, 0])
  const [, lamp] = now.list; let most = 0; for (let t = 0; t < 1 && lamp.pop; t += 1 / 60) { pop(lamp, 1 / 60); most = Math.max(most, lamp.R[3]) } assert.equal(lamp.pop, null); assert.equal(lamp.R[3], 2); assert.ok(most > 2.1 && most < 2.5, `a little too large on the way: ${most}`)
  const first = at('lamp'); comes(first, null); assert.deepEqual(sizes(first), [0], 'the first thing of an empty desk'); for (const [s, was] of [[at('lamp'), undefined], [at('lamp'), { id: 'somebody else', list: [] }]]) { comes(s, was); assert.deepEqual(sizes(s), [2], 'whoever comes in finds everything standing') }
  less = true; const calm = at('lamp'); comes(calm, null); less = false; assert.deepEqual(sizes(calm), [2])
})

// ---- the eye
const people = [...Array.from({ length: 20 }, (_, i) => ({ id: `p${i}`, kind: 'human', name: `P${i}`, wing: i < 10 ? 'a' : 'b', joined_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() })), { id: 'beep', kind: 'agent', name: 'Beep', owner: 'p12', wing: 'b', joined_at: '2026-02-01T00:00:00Z' }], plan = planOf({ office: { layout: { wings: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }] } }, people, presence: {}, events: [] })
function view({ mode = 'me', floor = 0, market = false } = {}) {
  const went = [], stack = [], eye = { mode: mode === 'me' ? 'floor' : 'house', floor, go(mode, o) { went.push(['eye', mode, o.floor]); Object.assign(this, { mode, shot: o.shot }) }, pan0() {} }, game = { mode, go(f, o) { went.push(['go', f, o]); this.mode = 'me'; eye.floor = f; eye.mode = 'floor' }, whole() { went.push(['whole']); this.mode = 'house'; eye.mode = 'house' } }, aimed = [], by = new Map([['beep', { id: 'beep' }], ['p3', { id: 'p3' }]])
  const s = { items: { bring() {} }, office: { screens: { stack } }, closer: { page: null, look(page, o) { this.page = page; went.push(['look', page]); this.at = o; eye.mode = 'shot' } }, eye, game, launch: { film: null }, market: { on: market }, people: { staff: { by, plan, aim: p => aimed.push(p.id), wanted: null } } }; return { s, a: new AtDesk(s), went, stack, aimed, eye }
}
test('while one builds a desk the eye stands before it, on the right floor, and the agent sits there', () => {
  const { s, a, went, stack, aimed, eye } = view(), seat = plan.seats.get('beep'); assert.notEqual(seat.f, 0, 'its desk is on another floor than the one I am on'); a.update(); assert.deepEqual(went, []); stack.push({ name: 'market', mate: 'beep' }); a.update(); a.update()
  assert.deepEqual(went.map(w => w.slice(0, 2)), [['go', seat.f], ['look', 'market']]); assert.equal(s.people.staff.wanted, 'beep'); assert.deepEqual(aimed, ['beep']); const { c } = s.closer.at; assert.ok(Math.hypot(c.x - DESKS[seat.i].x, c.z - DESKS[seat.i].z) < 0.6); assert.ok(c.y > seat.f * RISE && c.y < seat.f * RISE + 2)
  // and afterwards one is where one was, and the agent does what it wants again
  stack.length = 0; went.length = 0; a.update(); assert.deepEqual(went, [['go', 0, { bring: false }]]); assert.equal(s.people.staff.wanted, null); assert.deepEqual(aimed, ['beep', 'beep']); assert.equal(eye.floor, 0)
})
test('afterwards: the whole house for whoever looked at the whole house, and nothing for whoever stands before the mirror now', () => {
  const far = view({ mode: 'house' }); far.stack.push({ mate: 'beep' }); far.a.update(); far.stack.length = 0; far.went.length = 0; far.a.update(); assert.deepEqual(far.went, [['whole']]); const same = view({ floor: plan.seats.get('beep').f }); same.stack.push({ mate: 'beep' }); same.a.update(); assert.deepEqual(same.went, [['look', 'market']], 'I am on its floor already'); same.stack.length = 0; same.went.length = 0; same.a.update(); assert.deepEqual(same.went, [['eye', 'floor', same.s.eye.floor]])
  // whoever comes by the link (?desk=beep, screens.js) was on the way in, from the whole house: afterwards they are on their floor
  const link = view({ mode: 'house' }); link.s.game.opens = { t: 0 }; link.stack.push({ mate: 'beep' }); link.a.update(); link.stack.length = 0; link.went.length = 0; link.a.update(); assert.deepEqual(link.went, [['go', 0, { bring: false }]])
  assert.match(readFileSync(new URL('../public/screens/screens.js', import.meta.url), 'utf8'), /desk && mates\(link\)\.some\(p => p\.id === desk\)\) this\.show\('market', \{ tab: 'desk', who: desk \}\)/, 'the link opens the shop, and only for an agent of mine')
  const me = view(); me.stack.push({ mate: 'beep' }); me.a.update(); me.stack.length = 0; me.went.length = 0; me.s.market.on = true; me.a.update(); assert.deepEqual(me.went, [], '"For me": the mirror has the eye'); const film = view(); film.s.launch.film = {}; film.stack.push({ mate: 'beep' }); film.a.update(); assert.deepEqual(film.went, [], 'the crane goes first'); const wait = view({ market: true }); wait.stack.push({ mate: 'beep' }); wait.a.update(); assert.deepEqual(wait.went, [], 'the mirror lets go first')
})
test('an agent in its break comes back to its desk for this, and one at work goes on', () => {
  const goal = (state, wanted) => Crew.prototype.goal.call({ wanted, feed: {}, desk: () => ({ place: { id: 1 }, i: 4 }), pause: () => ({ key: 'coffee' }) }, { state, soul: { id: 'beep' } }, 1e9).key; assert.equal(goal('around', null), 'coffee'); assert.equal(goal('around', 'beep'), 'desk rest 1 4'); assert.equal(goal('around', 'p3'), 'coffee', 'only the one it is about'); assert.equal(goal('working', 'beep'), 'desk work 1 4')
})

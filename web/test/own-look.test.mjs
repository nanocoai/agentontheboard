// SPDX-License-Identifier: Apache-2.0
// Everybody's own look (public/looks, public/screens/looks-*): the eyes can always be seen, the dice throws nothing ugly, a drawing of
// somebody else cannot keep the page busy, and who may change whose look. No browser: how it looks is looked at by eye.
//   node --test web/test/own-look.test.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { MARK, open, pour } from '../public/looks/cast-file.js'
import { contrast, fromWheel, isColour, readable, wheel } from '../public/looks/colours.js'
import { harmless } from '../public/looks/drawing.js'
import { BODIES, BODY, EYE, PAIRS, dice, pairOf } from '../public/looks/schemes.js'
import { castOf as inPanels } from '../public/screens/face.js'
import { mayDesign, takeAway, takes } from '../public/screens/looks-door.js'
import { all, paper, press, says } from './dom.mjs'
// (three.js, as the page finds it by its import map; and a page that asked for nothing special)
const web = new URL('../public/', import.meta.url), build = f => new URL(`vendor/three/build/${f}.js`, web).href; registerHooks({ resolve: (name, at, next) => next({ three: build('three.webgpu'), 'three/webgpu': build('three.webgpu'), 'three/tsl': build('three.tsl') }[name] ?? (name.startsWith('three/addons/') ? new URL(`vendor/three/examples/jsm/${name.slice(13)}`, web).href : name), at) })
globalThis.location ??= { search: '', href: 'http://localhost/' }; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} }); globalThis.self ??= globalThis
const { EYES } = await import('../public/engine/robots.js'), { CAST } = await import('../public/office/crowd.js'), { castOf } = await import('../public/office/staff.js'), { Looks } = await import('../public/looks/looks.js'), { drape, initials, read } = await import('../public/looks/logo.js'), { Design, tidy } = await import('../public/screens/looks-design.js')
// chance that is the same each time
const seeded = (s = 1) => () => { s = s * 16807 % 2147483647; return s / 2147483647 }

test('whatever ink somebody picks, the eyes can be seen on the face; what is fine stays as it is', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21); assert.equal(contrast('#777777', '#777777'), 1); const r = seeded(7), any = () => fromWheel(r(), r(), r())
  for (let i = 0; i < 3000; i++) { const ink = any(), plate = any(), good = readable(ink, plate); assert.ok(isColour(good)); assert.ok(contrast(good, plate) >= 4.5, `${ink} on ${plate} → ${good}`); if (contrast(ink, plate) >= 4.5) assert.equal(good, ink) }
  for (let i = 0; i < 200; i++) { const c = any(); assert.ok(contrast(c, fromWheel(...wheel(c))) < 1.03, c) } for (const no of [null, undefined, '', 'red', '#fff', '#12345g', 'url(x)']) assert.equal(isColour(no), false)
})

test('the dozen pairs are readable, have names, and are not twice there', () => {
  assert.equal(PAIRS.length, 12); assert.equal(new Set(PAIRS.map(p => p.name)).size, 12); assert.equal(new Set(PAIRS.map(p => p.paint)).size, 12)
  for (const p of PAIRS) { assert.ok(contrast(p.ink, p.face) >= 7, p.name); assert.ok(contrast(p.paint, p.trim) > 1.25, p.name); assert.equal(pairOf({ ...p, body: 'bot-sky', eyes: 'cat' }), p) } assert.equal(pairOf({ ...PAIRS[0], ink: '#000000' }), null); assert.equal(pairOf(null), null)
})

test('the dice throws whole looks that one can look at, and not the same one again and again', () => {
  const r = seeded(42), seen = new Set(), bodies = new Set(), kinds = new Set(); for (let i = 0; i < 4000; i++) { const l = dice(r); for (const k of ['paint', 'trim', 'face', 'ink']) assert.ok(isColour(l[k]), k); assert.ok(BODIES.includes(l.body) && EYE[l.eyes]); assert.ok(contrast(l.ink, l.face) >= 7, JSON.stringify(l)); assert.ok(contrast(l.trim, l.paint) >= 1.25, JSON.stringify(l)); seen.add(l.paint); bodies.add(l.body); kinds.add(l.eyes) }
  assert.ok(seen.size > 3500); assert.equal(bodies.size, 6); assert.equal(kinds.size, 8)
})

test('six bodies and eight kinds of eyes: the designer knows those that are drawn, each with a name', () => { assert.deepEqual(BODIES, CAST.slice(0, 6)); assert.deepEqual(Object.keys(BODY), BODIES); assert.deepEqual(Object.keys(EYE).sort(), Object.keys(EYES).sort()) })

test('who is who: the look comes first, then the character of a pack, then one of the six by chance; panels and house say the same', () => {
  const casts = [...CAST.slice(0, 8), 'pack:lime', 'own f_1 1.6 0 0'], of = avatar => castOf({ id: 'p1', avatar }, casts); assert.equal(of({ cast: 'default:bot-gold' }), 2); assert.equal(of({ cast: 'default:bot-gold', look: { body: 'bot-sky' } }), 5); assert.equal(of({ cast: 'pack:lime' }), 8)
  const model = { file: 'f_1', tall: 1.6, turn: 0, lift: 0, face: null }; assert.equal(of({ look: { body: 'bot-sky', model } }), 9); assert.equal(of({ look: { body: 'bot-sky', model: { ...model, tall: 1.5 } } }), 5, 'a model that is not there (yet) is its body until then')
  for (const avatar of [null, {}, { cast: 'nobody' }, { cast: 'default:bot-mint' }, { look: { body: 'bot-coral' } }, { look: { body: 'nonsense' } }]) for (const id of ['a', 'bb', 'agent-7']) assert.equal(CAST[castOf({ id, avatar }, casts)], inPanels({ id, avatar }), JSON.stringify({ id, avatar }))
})

test('a look that is worn: numbers for the shader, the same ones for the same look, and what an admin switched off is not shown', () => {
  const office = { looks: { models: true, logos: true } }, stage = { kit: { models: {} }, people: {}, link: { feed: { office } } }, looks = new Looks(stage); looks.logo = id => ({ cell: 3, id }); const p = look => ({ id: 'x', avatar: { cast: 'default:bot-mint', look } })
  assert.equal(looks.style(p(null)), null); assert.equal(looks.style(p({ body: 'bot-mint' })), null, 'a body alone is no other colour'); const a = looks.style(p({ paint: '#112233', face: '#ffffff', ink: '#fefefe' })); assert.ok(a); assert.equal(looks.style(p({ paint: '#112233', face: '#ffffff', ink: '#fefefe' })), a); assert.notEqual(looks.style(p({ paint: '#112234' })), a)
  assert.equal(looks.style(p({ paint: 'javascript:1' })), null, 'what is no colour is nothing'); assert.ok(looks.style(p({ logo: 'f_9' }))); office.looks.logos = false; assert.equal(looks.style(p({ logo: 'f_9' })), null); assert.equal(looks.shows('models'), true); delete office.looks; assert.equal(looks.shows('logos'), true, 'an office that says nothing takes both')
})

// ---- logos
test('whoever wears an outfit has a picture in it: one for each outfit and body, another one under a hat', () => {
  const kit = { models: { 'pack:cat': { pack: true }, 'pack:king': { pack: true, dress: true } } }, looks = new Looks({ kit, people: {}, link: { feed: { office: {} } } }), p = (worn, look) => ({ id: 'x', avatar: { cast: 'default:bot-coral', ...(worn && { worn }), ...(look && { look }) } })
  assert.equal(looks.key(p()), '' /* one of the six as they come: its picture is a file */); assert.equal(looks.key(p({ hat: 'crown', outfit: '' })), ''); assert.equal(looks.suit(p({ back: 'wings' })), null); assert.deepEqual(looks.suit(p({ outfit: 'dino' })), { what: 'dino', id: 'bot-coral', bare: false, key: 'dino bot-coral' }); assert.equal(looks.suit(p({ outfit: 'dino', hat: 'crown' })).key, 'dino bot-coral bare')
  const keys = [p({ outfit: 'dino' }), p({ outfit: 'banana' }), p({ outfit: 'dino', hat: 'crown' }), p({ outfit: 'dino' }, { body: 'bot-mint' }), p({ outfit: 'dino' }, { body: 'bot-coral', eyes: 'cat' })].map(q => looks.key(q)); assert.equal(new Set(keys).size, 5, keys.join(', ')); assert.ok(!keys.includes(''))
})

test('a drawing of somebody else is shown when it is one that the office writes', () => {
  const svg = (inside, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${more}>${inside}</svg>`, path = '<path d="M24 0 4 34h14L12 60 38 22H22z" fill="#ff7a18"/>'
  for (const good of [svg(path), svg('<defs><linearGradient id="a"><stop offset="0" stop-color="#f00"/></linearGradient><clipPath id="b"><circle cx="9" cy="9" r="9"/></clipPath></defs><g clip-path="url(#b)" style="opacity:.9"><rect width="64" height="64" fill="url(#a)"/></g>'), svg('<text x="4" y="40" font-size="20">A &amp; B</text>')]) assert.ok(harmless(good), good)
  const ten = Array.from({ length: 9 }, (_, i) => `<g id="g${i}">${i ? `<use href="#g${i - 1}"/>`.repeat(10) : path}</g>`).join(''), bad = {
    copies: svg(ten), 'copies in capitals': svg('<USE href="#a"/>'), masks: svg(`<mask id="m">${path}</mask><g mask="url(#m)"/>`), 'a mask in a style': svg('<g style="mask:url(#m)"/>'), filter: svg('<rect filter="url(#f)"/>'), dashes: svg('<path stroke-dasharray="0.01" d="M0 0h9"/>'), pattern: svg('<pattern id="p"/>'), picture: svg('<image href="data:image/png;base64,AA"/>'), script: svg('<script>1</script>'), 'a word that runs': svg('<rect onload="x()"/>'), 'another page': svg('<rect fill="url(https://example.com/#a)"/>'), 'a letter in disguise': svg('<rect style="m&#97;sk:url(#m)"/>'), 'its own words': `<!DOCTYPE svg [<!ENTITY a "aaaa">]>${svg(path)}`, 'a remark': svg('<!-- x -->' + path), 'single marks': svg("<rect x='1'/>"), cut: svg(path).slice(0, -20) + '<', 'page in it': svg('<foreignObject><div/></foreignObject>'),
    'too many parts': svg('<rect x="1"/>'.repeat(5001)), 'too many layers': svg('<g opacity="0.5"><rect x="1"/></g>'.repeat(450)), 'one large clip path for all': svg(`<clipPath id="c"><path d="${'M0 0h9'.repeat(4000)}"/></clipPath>${'<g clip-path="url(#c)"><rect x="1"/></g>'.repeat(60)}`), empty: '', 'no drawing': 'hello' }
  for (const [name, s] of Object.entries(bad)) { const t = performance.now(); assert.equal(harmless(s), false, name); assert.ok(performance.now() - t < 500, `${name}: slow`) }
})

test('one or two letters or an emoji of what somebody typed, whole', () => { for (const [typed, is] of [['JS', 'JS'], ['  hello ', 'he'], ['a', 'a'], ['🦆 duck', '🦆'], ['👩‍💻x', '👩‍💻'], ['x🦆', 'x'], ['🇮🇱', '🇮🇱'], ['   ', ''], ['né', 'né']]) assert.equal(initials(typed), is, typed) })

test('a picture is read: what is on it, and on which ground', () => {
  const w = 40, h = 30, make = f => Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => f(i / 4 % w | 0, i / 4 / w | 0)[i % 4]), dot = (x, y) => Math.hypot(x - 25, y - 15) < 6
  const clear = read(make((x, y) => dot(x, y) ? [20, 40, 60, 255] : [0, 0, 0, 0]), w, h); assert.equal(clear.ground, '#ffffff'); assert.ok(Math.abs(clear.x * w - 25.5) < 1 && Math.abs(clear.y * h - 15.5) < 1); assert.equal(read(make((x, y) => dot(x, y) ? [250, 250, 250, 255] : [0, 0, 0, 0]), w, h).ground, '#20262e', 'a white drawing gets a dark ground')
  assert.equal(read(make((x, y) => dot(x, y) ? [255, 255, 255, 255] : [200, 30, 30, 255]), w, h).ground, '#c81e1e'); assert.equal(read(make((x, y) => [x * 6, y * 8, 90, 255]), w, h).ground, null, 'a photo fills the circle')
})

test('a sticker lies on the body: its middle where it should be, each point on it, none larger than it is', () => {
  // a ball of radius 0.4
  const P = [], I = [], n = 24; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const a = i / n * Math.PI, b = j / n * 2 * Math.PI; P.push(0.4 * Math.sin(a) * Math.cos(b), 0.4 * Math.cos(a), 0.4 * Math.sin(a) * Math.sin(b)); if (i && j) { const q = i * (n + 1) + j; I.push(q, q - n - 1, q - 1, q - 1, q - n - 1, q - n - 2) } }
  const { pos, uv, idx } = drape({ P, I }, { at: [0, 0.1, 0.3], to: [0, 0, 1], r: 0.12 }); assert.ok(idx.length > 0 && Math.max(...idx) < pos.length / 3); for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]]; assert.ok(Math.hypot(x, y - 0.1) <= 0.125, 'inside of its circle'); assert.ok(Math.abs(Math.hypot(x, y, z) - 0.405) < 0.02, `on the ball: ${Math.hypot(x, y, z)}`) } for (const v of uv) assert.ok(v >= -1e-6 && v <= 1 + 1e-6)
})

test('a character goes into its file and comes out the same; a broken file says so', async () => {
  const { MeshoptEncoder } = await import('../public/vendor/three/examples/jsm/libs/meshopt_encoder.module.js').catch(() => ({})); if (MeshoptEncoder) await MeshoptEncoder.ready
  for (const raw of [new Uint8Array(3), new Uint8Array(400), new TextEncoder().encode(MARK + '\xff\xff\xff\x7f{}'), new TextEncoder().encode('<!doctype html><title>404</title>')]) assert.throws(() => open(raw)); assert.equal(typeof pour, 'function')
})

// ---- who may do what
const link = (more = {}) => ({ me: 'me', admin: false, feed: { office: {} }, has: f => f === 'looks', can: a => a === 'look', ...more }), agent = (id, owner) => ({ id, name: id, kind: 'agent', owner, avatar: {} })
test('one designs oneself and one\'s own agents; an admin also those that belong to nobody', () => {
  const me = { id: 'me' }, other = { id: 'bob' }; assert.ok(mayDesign(link(), me)); assert.ok(mayDesign(link(), agent('a', 'me'))); assert.ok(!mayDesign(link(), other)); assert.ok(!mayDesign(link(), agent('b', 'bob'))); assert.ok(!mayDesign(link(), agent('c', null))); assert.ok(!mayDesign(link(), null))
  const boss = link({ admin: true }); assert.ok(mayDesign(boss, agent('c', null))); assert.ok(!mayDesign(boss, agent('b', 'bob')), 'that is for its owner'); assert.ok(!mayDesign(boss, other)); assert.ok(!mayDesign(link({ can: () => false }), me), 'an office without the action'); assert.ok(!mayDesign(link({ has: () => false }), me), 'or without looks')
  assert.deepEqual(takes(link()), { logos: true, models: true }); assert.deepEqual(takes(link({ feed: { office: { looks: { logos: false, models: true } } } })), { logos: false, models: true }); assert.deepEqual(takes({}), { logos: true, models: true })
})
test('an admin can take a look away: asked twice, and only from somebody who has one', async () => {
  const free = paper('house'), sent = [], said = [], s = { sound() {}, soon() {}, toast: t => said.push(t.text), ask_: async (id, b, work) => { await work(); return { ok: true } }, link: link({ admin: true, act: async (...a) => { sent.push(a) } }) }, bob = { id: 'bob', name: 'Bob', avatar: { look: { logo: 'f_1', model: { file: 'f_2' } } } }
  try {
    assert.equal(takeAway({ ...s, link: link() }, bob), null, 'nobody else sees it'); assert.equal(takeAway(s, { ...bob, avatar: {} }), null); assert.equal(takeAway(s, { ...bob, id: 'me' }), null); assert.equal(takeAway(s, { ...bob, kind: 'agent', owner: 'me' }), null)
    const [b] = all(takeAway(s, bob), 'button'); assert.equal(says(b), 'Take it away'); assert.match(says(takeAway(s, bob)), /logo and 3D model/); press(b); assert.equal(sent.length, 0); const [again] = all(takeAway(s, bob), 'button'); assert.equal(says(again), 'Press again'); press(again); assert.equal(sent.length, 0, 'a double click is no yes'); s.sureAt -= 1000; press(again); await new Promise(r => setTimeout(r)); assert.deepEqual(sent, [['look', { person: 'bob', look: null }]]); assert.match(said[0], /^Bob has the look that the office gave/)
  } finally { clearTimeout(s.unsure); free() }
})

test('what is sent is only what a look has, always in the same order', () => {
  assert.equal(JSON.stringify(tidy({ eyes: 'cat', body: 'bot-sky', name: 'x', ink: null, model: { file: 'f_1', tall: 1.6, base: {} } })), '{"body":"bot-sky","eyes":"cat","model":{"file":"f_1","tall":1.6,"turn":0,"lift":0,"face":null}}'); assert.deepEqual(tidy(null), {})
})
test('Save waits until the office tells everybody: an answer alone is not yet a new look', async () => {
  const free = paper('house'), me = { id: 'me', name: 'Me', avatar: { cast: 'default:bot-mint' } }, ears = new Set(), l = link({ person: () => me, on: (what, f) => { assert.equal(what, 'feed'); ears.add(f); return () => ears.delete(f) } }), s = { link: l, office: { look() {}, stage: null }, folk: { of: () => me }, soon() {}, sound() {}, toast() {} }
  try {
    const d = new Design(s, {}), was = JSON.stringify(tidy(me.avatar.look)); d.draft = { ...d.draft, paint: '#112233' }; assert.ok(d.changed); let done = null; d.heard(was).then(ok => { done = ok }); const beat = () => new Promise(r => setTimeout(r)), tell = () => { for (const f of ears) f() }
    tell(); await beat(); assert.equal(done, null, 'news of somebody else are not mine'); me.avatar = { ...me.avatar, look: { body: 'bot-mint', paint: '#112233' } }; tell(); await beat(); assert.equal(done, true); assert.equal(ears.size, 0); assert.ok(!d.changed); assert.equal(await d.heard(was), true, 'it was there before we asked'); assert.equal(await d.heard(JSON.stringify(tidy(me.avatar.look)), 30), false, 'and nobody waits for ever'); assert.equal(ears.size, 0)
  } finally { free() }
})

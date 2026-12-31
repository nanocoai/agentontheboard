// SPDX-License-Identifier: Apache-2.0
// The office beside the terminal on the web page (site/src/terminal.js): the demo without its panels, in a frame of the page
// (house/?stage&bare). The page says one word, here it really happens in the made-up office: the same rules, the same robots. Only
// the eye goes by itself to where something happens. Nobody walks in here: whoever wants that opens the demo.
//
//   the page says      { do: 'push' | 'approve' | 'merge' | 'build' | 'ping' | 'smack' | 'coffee' | 'dance' | 'blame' | 'dark' | 'floor' | 'house' | 'me', who, floor, hall }
//                      { hour: 'day' | 'evening' }   { rest: true | false } (it is out of sight)   { room: 0.2 } (so much of the left side belongs to the page)
//   the page hears     { stage: 'ready' | 'failed' | 'bar', bar: { n, have, goal, floors } }   { stage: 'build', phase: 'none' | 'countdown' | 'crane' | 'in' | 'done', hall, lines }   (lines: all that the build has written in this phase)
import { ask } from '../engine/load.js'
import { MID } from '../office/plan.js'
import { Yard } from '../home/yard.js'
import { wrap } from '../house/ways.js'
const { tan, max, min, PI, abs, atan2, hypot, sin, cos, round } = Math, clamp = (x, a, b) => min(b, max(a, x))
const sleep = s => new Promise(r => setTimeout(r, s * 1000)), until = async (is, most) => { for (let t = 0; t < most && !is(); t += 0.1) await sleep(0.1); return is() }
const turn = (a, b, k = 0) => atan2(b[0] - a[0], b[1] - a[1] + k) // from a to b; k: a little to us, so that one sees the face
// where I stand before my desk (x and z on the floor), and where they stand who wait for me
const MINE = [0.7, 2.06], QUEUE = [[-0.6, 1.78], [-1.7, 2.5], [-2.7, 1.9]]
// Where something happens, and how one looks there: `to`, from the side (a) and from above (b), and so many metres of the picture are
// high and wide at least. Two can stand there: `you` and somebody else (`they`). Every floor has a coffee bar
const DESK = { to: [0.05, 0.98, 1.9], a: 0.07, b: 0.19, high: 3.5, wide: 3.3, lens: 22, air: 0.34, you: MINE, they: QUEUE[0] }
const BAR = { to: [-7.85, 1.0, -3.6], a: 0.42, b: 0.26, high: 3.7, wide: 3.5, lens: 24, air: 0.32, you: [-7.1, -3.3], they: [-8.55, -3.65] }
// the whole house in the picture: how much of it is below its ground and above its roof (metres), how much of the height it takes, and where it stands
const FOOT = 4.4, CROWN = 6.6, FILL = 0.82, GROUND = 0.965
// the containers of everybody (home/yard.js). Where the page has a part of the picture there is no lawn on the right: they stand one on the other beside the house, the
// first of n on top (places: x, layer, z and turn of each)
const tower = n => ({ x: 22.5, z: 13, ground: { x: [-6.5, 23.5], z: [-9.5, 5.5], step: 0.34 }, places: Array.from({ length: n }, (_, i) => i ? [[0.15, -0.24, 0.3, -0.09][i % 4], n - 1 - i, [0, 0.18, -0.12, 0.09][i % 4], [0.024, -0.04, 0.036, -0.024][i % 4]] : [-0.1, n - 1, 0.1, -0.36]) })
// what they ask when they stand there. Anybody else has the last words
const ASK = { ben: ['Can I merge this today?', 'It is two lines. And then a few other things.'], ada: ['Done, or done done?', 'I only need to know which of the two.'], bruno: ['Can I delete this?', 'It says TODO 2019. The tests pass without it.'] }, ANY = ['Got a second?', 'It will take five minutes. It always does.']
export class Theatre {
  constructor(s, office) {
    Object.assign(this, { s, office, name: 'house', left: 0.2, close: 1, line: Promise.resolve(), long: 0 }); const { eye, names, people: { staff }, picture } = s
    document.documentElement.classList.add('staged'); s.muted = true; s.noise?.loud?.(0); picture.edge.value = 0 // the page makes no noise, and the picture goes over into it: no darker corners
    // my own ways to look, beside those of the house
    const own = eye.view.bind(eye); eye.view = (mode = eye.mode) => mode === 'house' ? this.whole() : mode === 'floor' && this.shot ? this.frame(this.shot) : mode === 'film' ? this.beside(own(mode)) : own(mode)
    document.getElementById('madeup')?.remove(); const lawn = Yard.prototype.spot_; Yard.prototype.spot_ = () => this.left > 0.05 ? tower(min(5, Object.keys(s.link.feed.homes ?? {}).length + 1)) : lawn.call(s.yard)
    // whoever says something has no hourglass over the head meanwhile
    const glass = names.glass.bind(names); names.glass = (at, ...more) => { if (!names.says.some(w => w.t >= 0 && w.t < w.long * 0.85 && w.p.sign === at)) glass(at, ...more) }
    const want = names.want.bind(names); names.want = () => this.name === 'house' && innerWidth < 600 ? [] : want().filter(p => p.you || p.queue || this.cast?.has(p.soul?.id))
    // where they stand who wait for me, and who would stand between them and the eye is in the garden today
    const beside = staff.beside.bind(staff); staff.beside = id => id === 'you' ? [...QUEUE.map(([x, z]) => [x, z + MID]), ...beside(id)] : beside(id)
    const roof = s.house.byFloor[s.house.n][0], seats = staff.spots(roof).map((q, i) => [q, i]).filter(([q]) => q.sit); ['noor', 'otis', 'dora'].forEach((id, k) => { const p = this.who(id), i = seats[k * 2]?.[1]; if (p && i !== undefined) { p.visit = { key: `stage ${id}`, place: roof, i, clip: 'sit', speed: 0.7, mood: 'content' }; this.there(p) } })
    // the coffee bars are free for whoever is in the picture
    const free = staff.free.bind(staff); staff.free = (place, i, p) => staff.spots(place)[i]?.what !== 'coffee' && free(place, i, p)
    // on my floor nobody walks about: the picture there belongs to whoever is asked for
    for (const p of office.people) if (p.team === 'product' && p.state === 'around') p.state = 'working'; office.tell(['presence'])
    s.game.whole(true); s.link.on('feed', n => { if (n.has('flight') || n.has('full')) this.bar() }); addEventListener('message', e => { if (e.source === parent && e.origin === location.origin && e.data && typeof e.data === 'object') this.hear(e.data) })
    this.life(); this.bar('ready'); sleep(3).then(() => { s.wear.far = Infinity }) // (whoever has an outfit is dressed before somebody comes near)
  }
  // ---- the line to the page
  tell(m) { parent.postMessage(m, location.origin) }
  bar(stage = 'bar') { const { number: n, fuel: have, goal } = this.office.flight; this.tell({ stage, bar: { n, have, goal, floors: this.s.house.n } }) }
  hear(m) {
    if (m.hour) this.hour(m.hour); if ('rest' in m) this.rest(!!m.rest); if ('room' in m) this.room(clamp(+m.room || 0, 0, 0.6)); if (typeof m.do !== 'string' || !Object.hasOwn(this.does, m.do)) return
    // one after the other. Whoever types faster than robots walk gets the answers at once and the picture a moment later
    this.long++; this.line = this.line.then(() => this.does[m.do](m)).catch(e => console.error('stage:', e)).finally(() => { this.long--; this.at = performance.now() })
  }
  // so much of the left side belongs to the page
  room(left) { this.left = left; if (this.s.yard) this.s.yard.size = '' }
  // the light of the page's lamp
  hour(h) { if (h !== 'day' && h !== 'evening') return; ask.set('hour', h); const { house } = this.s; if (house.now !== h) (house.change ?? house.hour).call(house, h, house.change ? 0.9 : 1) }
  // out of sight nothing is drawn
  rest(on) { const { renderer } = this.s.picture; if (on === !!this.loop) return; if (on) { this.loop = renderer.getAnimationLoop(); renderer.setAnimationLoop(null) } else { renderer.setAnimationLoop(this.loop); this.loop = null } }
  // ---- the eye
  // the free part of the picture is right of the words: its middle is not the middle of the window
  // (names and words are as big in a small window as in a large one: there they need more air over the heads. close: for the pictures of the page, site/tools/shots.js)
  frame({ to: [x, y, z], a, b, high, wide, lens, air: more = 0.16, f = this.floor ?? 0 }) { const w = innerWidth, h = innerHeight, free = 1 - this.left, air = h < 420 && high < 5 ? more * high : 0; high = (high + air) * this.close; wide *= this.close; y += air * 0.62; const r = max(high, wide / (w / h * free)) / 2 / tan(lens * PI / 360), off = this.left / 2 * 2 * r * tan(lens * PI / 360) * w / h, v = this.s.eye.at.clone(); return { to: v.set(x - cos(a) * off, y + f * this.s.house.rise, z + sin(a) * off), a, b, r, lens } }
  // the crane has its own eye (house/grow.js); it, too, makes room for the words
  beside(v) { const off = this.left * v.r * tan(v.lens * PI / 360) * innerWidth / innerHeight, to = v.to.clone(); to.x -= cos(v.a) * off; to.z += sin(v.a) * off; return { ...v, to } }
  // the whole house: it stands on the ground near the lower edge, and there is air over its roof (for the bar of the page, and for a crane)
  whole() {
    const a = 0.27, b = 0.24, lens = 9, { house } = this.s, free = 1 - this.left, w = innerWidth, h = innerHeight, half = tan(lens * PI / 360), tall = house.n * house.rise + FOOT + CROWN, high = max(tall / FILL, 33.5 / (w / h * free)), r = high / 2 / half, off = this.left / 2 * high * w / h
    return { to: this.s.eye.at.clone().set(1.5 - cos(a) * off, high * (GROUND - 0.5) - FOOT, 1 + sin(a) * off), a, b, r, lens }
  }
  look(name, shot, f = 0, long = 1.25) { if (!shot?.they || shot === DESK) this.leaves(); const { eye, game } = this.s, near = game.mode === 'me'; this.name = name; this.shot = shot; this.floor = f; game.mode = 'me'; game.opens = game.greet = null; eye.go('floor', { floor: f, long: near ? long * 0.8 : long }) }
  house() { if (this.name === 'house') return; this.leaves(); this.name = 'house'; this.cast = null; this.s.game.whole() }
  // ---- people
  who(id) { return this.s.people.staff.by.get(String(id).toLowerCase()) ?? null }
  // as in a cartoon: a small cloud, and one is somewhere else
  puff(at) { this.s.bits.burst({ at: { x: at.x, y: at.y + 0.5, z: at.z }, kind: 'paper', n: 16, fast: 1.7, up: 1.1, long: 0.7, size: 0.05, fall: 1.5, colours: ['#fff8ec', '#efe3d0', '#e2d3bb'] }) }
  goes(f, x, z, to) { const { me } = this.s.game; if (this.s.eye.mode === 'floor' && me.floor === this.s.eye.floor) this.puff(me.pos); me.at(f, x, z, to); me.busy = 0; me.robot.play('idle', { again: true }); me.robot.lookAt(null) }
  // before my own desk, where somebody can come to me
  async desk() { if (this.name === 'desk') return; const { me } = this.s.game; this.goes(0, ...MINE, turn(MINE, QUEUE[0], 1.7)); me.feel('happy', 4); this.look('desk', DESK); await sleep(0.9) }
  // with somebody at this place of their floor. (Whoever waits at my desk stays there)
  async pair(id, at) {
    const { s } = this, { staff } = s.people, p = this.who(id); if (!p) return null; if (p.queue) { await this.desk(); await until(() => !p.trip, 5); return p } const f = staff.desk(p.soul.id)?.place.floor ?? 0, name = `${id} ${at.to[0]}`; if (this.name === name) return p
    this.leaves(); const [x, z] = at.they, to = turn(at.they, at.you, 1.5); p.visit = { key: `stage ${name}`, place: s.house.byFloor[f][0], x, z: z + MID, turn: to, clip: at === BAR ? 'sip' : 'idle', speed: 0.8, mood: 'content' }; this.puff(p.at); this.there(p, to); this.puff(p.at); this.guest = p; this.cast = new Set([p.soul.id]); this.goes(f, ...at.you, turn(at.you, at.they, 1.7)); this.look(name, at, f); await sleep(1); return p
  }
  // whoever was in the picture with me goes back to work
  leaves() { const p = this.guest; this.guest = null; if (p?.visit?.key.startsWith('stage')) { p.visit = null; this.there(p) } }
  // somebody is there at once, with the robot that shows them
  there(p, to) { this.s.people.staff.aim(p, true); if (to !== undefined) p.turn = p.face = to; p.robot?.place(p.at.x, p.at.z, p.turn, p.at.y); p.robot?.play(p.clip, { speed: p.speed, again: true, fade: 0 }) }
  // Whoever stands still for six seconds looks at us and waves (house/game.js, idle). Not now: I turn to whoever is meant, and that comes two seconds later
  async faces(p) {
    const { game } = this.s, { me } = game, to = atan2(p.at.x - me.pos.x, p.at.z - me.pos.z), by = wrap(to - me.turn); if (game.rest > 3.7) { game.rest = 3.7; game.did = -1; me.robot.lookAt(null) }
    if (abs(by) > 0.5) for (let i = 7; i > 0; i--) { me.turn = to - by * (i / 8) ** 2; await sleep(0.034) } me.turn = to
  }
  act(clip, long, more = {}) { const { me } = this.s.game; me.robot.play(clip, { loop: false, then: 'idle', again: true, ...more }); me.busy = long; me.act = null }
  // ---- what one can say
  does = {
    // somebody needs me, and comes over with an hourglass
    push: async ({ who = 'ben', fast }) => {
      const { s, office } = this, p = this.who(who); if (!p) return; await this.desk(); if (!p.queue) { const [title, text] = ASK[p.soul.id] ?? ANY; office.asks({ from: p.soul.id, minutes: 3, title, text }); office.tell(['waits']); await until(() => p.queue, 1); if (fast && p.trip) p.trip.hurry = 2.2 }
      if (await until(() => p.queue && !p.trip, 7)) { const k = p.visit?.k ?? 0; p.turn = p.face = turn(QUEUE[k] ?? QUEUE[0], MINE, 1.5); p.robot?.place(p.at.x, p.at.z, p.turn, p.at.y); s.names.say(p, ASK[p.soul.id]?.[0] ?? ANY[0], { tone: 'calm', long: 2.8 }); s.game.me.feel('wonder', 3) }
    },
    approve: async () => {
      const { s, office } = this, [q] = s.people.staff.queue, title = q?.waits[0].title ?? 'Two lines'; await this.desk(); if (q) { await until(() => !q.p.trip, 6); s.director.next = 1.3; await s.office.answer(q.waits[0].id, 'yes', ''); await sleep(1.5) }
      office.done('approved', 'you', { work: { at: 'web', title }, ...(q && { to: q.p.soul.id }) }); await sleep(0.8)
    },
    merge: async () => { this.house(); await sleep(1.2); this.office.done('merged', 'you', { work: { at: 'web', title: 'Two lines, reviewed' } }); await sleep(1.6) },
    // the button of the office: the same one as in the house (what the bar still needs, the others do meanwhile). The page hears how far it is, and what the build writes (house/together.js and grow.js)
    build: async ({ hall }) => {
      const { s, office } = this, { grow } = s, say = (phase, o = {}) => this.tell({ stage: 'build', phase, hall: o.hall ?? null, lines: o.lines ?? null }); this.house(); if (!grow?.on) return say('none')
      for (let i = 0; i < 9 && office.flight.fuel < office.flight.goal; i++) office.done('merged', ['ben', 'ada', 'cleo'][i % 3], { work: { at: 'web', title: 'One more' } }); await sleep(0.6)
      let off; const over = new Promise(r => { off = grow.on(o => { say(o.phase, o); if (o.phase === 'done') r() }); setTimeout(r, 60_000) }), { choices } = office.parts.flight(), r = await s.office.build(choices.includes(hall) ? hall : choices[0])
      if (r.ok) await over; else say('none'); off(); this.name = ''; this.house(); this.bar()
    },
    // a tap on the shoulder, and the less gentle way
    ping: async ({ who = 'ben' }) => { const { s } = this, p = await this.pair(who, BAR); if (!p) return; await this.faces(p); s.smacks.k = 0; await s.smacks.poke(s.people.mine, p) }, // (k: the first of the answers, which is the one that the terminal writes)
    smack: async ({ who = 'ben' }) => {
      const { s } = this, p = await this.pair(who, BAR); if (!p) return; const { smacks, people, game } = s, what = smacks.what.bind(smacks); smacks.what = q => q.you && s.kit.props['smack-chicken'] ? 'smack-chicken' : what(q); const { me } = game; await this.faces(p)
      smacks.tap(people.mine, p); me.busy = 1.4; me.feel('excited', 2); await sleep(1.8); smacks.what = what; p.robot?.feel('joy', 2)
    },
    coffee: async () => { const { me } = this.s.game; if (this.name !== 'coffee') { this.goes(0, -8.0, -3.6, 0.25); this.look('coffee', BAR); await sleep(0.9) } this.act('sip', 7, { loop: true, speed: 0.85 }); me.feel('content', 7) },
    dance: async () => {
      const { s } = this, { me } = s.game, long = 6.5; if (this.name !== 'dance') { this.goes(0, ...MINE, 0.1); this.look('dance', { ...DESK, high: 4.9, wide: 4.7, b: 0.24 }); await sleep(0.8) } this.act('dance', long, { loop: true }); me.feel('excited', long)
      for (const p of s.people.all) if (p.robot && !p.you && !p.trip && p.floor === 0 && !['offline', 'away'].includes(p.state)) { p.robot.play('dance', { speed: 0.92 + (p.id * 0.37 % 1) * 0.2 }); p.robot.feel('joy', long); setTimeout(() => p.robot?.play(p.clip, { speed: p.speed, again: true }), long * 1000 + (p.id * 311) % 900) } await sleep(1.5)
    },
    // whose fault it is: it looks away
    blame: async ({ who = 'wrench' }) => { const { s } = this, p = await this.pair(who, BAR); if (!p) return; const { me } = s.game; await this.faces(p); this.act('poke', 1.2); await sleep(0.5); p.robot?.feel('surprised', 1.2); await sleep(0.8); const d = [p.at.x - me.pos.x, p.at.z - me.pos.z], l = hypot(...d) || 1; p.robot?.lookAt({ x: p.at.x + d[0] / l * 4, y: p.at.y + 3, z: p.at.z + d[1] / l * 4 }); p.robot?.feel('thinking', 4); s.names.say(p, 'Not me. Legacy.', { tone: 'calm', long: 3.2 }); setTimeout(() => p.robot?.lookAt(null), 4200) },
    // somebody turned off the lights (the page is dark for a second): everybody jumps
    dark: async () => { const { s } = this; for (const p of s.people.all) if (p.robot && !p.trip) { p.robot.hop?.(0.8); p.robot.feel('surprised', 3) } },
    me: async () => { await this.desk(); const { me } = this.s.game, { x, y, z } = me.robot.at; me.robot.lookAt({ x: x + 0.6, y: y + 2.4, z: z + 6 }); this.act('wave', 1.3); me.feel('joy', 3); setTimeout(() => me.robot.lookAt(null), 2600) },
    floor: async ({ floor }) => { const f = clamp(round(+floor || 0), 0, this.s.house.n); if (this.name === `floor ${f}`) return; this.cast = null; this.look(`floor ${f}`, null, f); await sleep(0.6) },
    house: async () => { this.house(); await sleep(0.6) }
  }
  // ---- nobody types: people get a coffee and come back. No points: the bar belongs to whoever types
  life() {
    setTimeout(() => this.life(), 3800); if (this.loop || document.hidden) return; const l = this.office.people.filter(p => p.team !== 'product' && ['working', 'around'].includes(p.state) && !this.who(p.id)?.queue), p = l[(this.n = ((this.n ?? 5) * 31 + 17) % 9973) % l.length], away = l.filter(p => p.state === 'around').length; if (!p) return; p.state = p.state === 'around' ? 'working' : away < 14 ? 'around' : p.state; this.office.tell(['presence'])
    // and after a while without a word the eye goes back to the whole house
    if (!this.long && this.name !== 'house' && performance.now() - (this.at ?? 0) > 16_000) this.house()
  }
}

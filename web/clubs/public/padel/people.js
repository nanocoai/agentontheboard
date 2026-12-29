// SPDX-License-Identifier: Apache-2.0
// The people on the court, as words on the page while a ball is in play: the board with the score, names over heads, feelings, buttons
// for thumbs, and what is said when somebody comes or goes. Slots as in seen.js: 0 is me, 1 my partner, 2 and 3 are the others.
// What somebody typed is text: textContent, with a direction of its own.
import * as T from 'three/webgpu'
const { abs, max, min, hypot, sqrt } = Math, make = (tag, { id, cls, text, dir } = {}, ...kids) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (text) e.textContent = text; if (dir) e.dir = dir; e.append(...kids); return e }
// what one can say without words: a picture, the face of the robot, the key
export const MOODS = [['👏', 'proud', 'KeyZ'], ['😂', 'joy', 'KeyX'], ['😱', 'surprised', 'KeyC'], ['❤️', 'love', 'KeyV']]
// does a body in the window lie over this point? As wide as a robot is, and round at the top
const covers = (b, x, y) => { const up = 1.1 + (b.y - y) / b.m, top = max(0, (up - 1.2) / 0.42); return up > 0 && top < 1 && abs(x - b.x) < 0.46 * b.m * sqrt(1 - top * top) }
export class People {
  constructor(s) { Object.assign(this, { s, p: new T.Vector3(), was: null, felt: [0, 0, 0, 0], shown: '', open: false, asked: 0, flick: 0 }) }
  build() {
    const { body } = document, before = document.getElementById('words'), stop = e => { e.preventDefault(); e.stopPropagation() }, press = (e, f) => e.addEventListener('pointerdown', x => { stop(x); e.classList.add('down'); this.s.hands.wake?.(); f() }); addEventListener('pointerup', () => document.querySelectorAll('#thumbs .down').forEach(e => e.classList.remove('down')))
    this.tags = [0, 1, 2, 3].map(i => Object.assign(make('div', { cls: `tag ${i < 2 ? 'ours' : 'theirs'}` }, make('em'), make('b', { dir: 'auto' })), { at: '' })); body.insertBefore(make('div', { id: 'tags' }, ...this.tags), before)
    // the board: who plays, in the colour of the team, and the two numbers. One of the four is a button when its place is free
    this.chips = [0, 1, 2, 3].map(i => { const e = make('button', { cls: 'chip' }, make('span', { dir: 'auto' })); e.addEventListener('pointerdown', x => x.stopPropagation()); e.addEventListener('click', () => this.chosen(i)); return e }); this.score = [0, 1].map(() => make('b', { cls: 'digit' }, make('span', { text: '0' })))
    this.board = make('div', { id: 'board' }, make('div', { cls: 'team ours' }, this.chips[0], this.chips[1]), make('div', { cls: 'score' }, ...this.score), make('div', { cls: 'team theirs' }, this.chips[2], this.chips[3])); body.insertBefore(this.board, before)
    this.fire = make('button', { id: 'fire' }, make('b')); this.leap = make('button', { id: 'leap', text: 'Jump' }); this.talk = make('button', { id: 'talk', text: '☺' }); this.faces = make('div', { id: 'faces' }, ...MOODS.map(([m], k) => { const b = make('button', { text: m }); press(b, () => { this.say(k); this.show(false) }); return b }))
    press(this.fire, () => { this.s.story.wantPower = true }); press(this.leap, () => { this.s.story.wantJump = true }); press(this.talk, () => this.show(!this.open)); this.thumbs = make('div', { id: 'thumbs' }, this.fire, this.leap, this.talk, this.faces); body.append(this.thumbs); return this
  }
  show(on) { this.open = on; this.faces.classList.toggle('on', on) }
  say(k) { this.s.live.say(k) }
  // what somebody is called; '' for a robot. Who is a guest in the club has no name there, and is somebody all the same
  name(slot) { const { live, match: m } = this.s, p = live.people.find(x => x.seat === m.players[slot].seat); return p?.name || (slot === 1 && this.s.two ? 'Player 2' : p?.me ? 'You' : '') }
  // a tap on a free place: I play there from now on
  chosen(slot) { const { live, match } = this.s; if (live.alone) return; const { seat } = match.players[slot]; if (!live.people.some(p => p.seat === seat)) live.sit(seat) }
  // a number that rolls to the next one
  roll(e, v) { if (e.now === v) return; const old = e.lastChild, up = v > (e.now ?? 0); e.now = v; const n = make('span', { text: String(v) }); e.append(n); if (up) { old.classList.add('off'); n.classList.add('new'); setTimeout(() => old.remove(), 420) } else for (const x of [...e.children]) if (x !== n) x.remove() }
  // ---- once a frame, when the eye stands still
  update(real, input) {
    const { s } = this, { live, match: m, story } = s, playing = s.on && story.phase === 'match', online = !live.alone, free = online && !String(s.play.room).startsWith('bet:'), me = m.you; if (!s.on) { if (this.shown) { this.shown = ''; this.was = null; this.board.classList.remove('on'); this.thumbs.classList.remove('on'); this.how = '' } return this.heads(real, s.watching ? s.watching.tv.names : s.others.on && !s.story.film, true) }
    if (m.newPeople || this.seat !== me.seat) { m.newPeople = false; this.came(online); this.seat = me.seat }
    // whoever looks on takes the first seat that becomes free
    if (free && m.watching && (this.asked -= real) < 0) { this.asked = 1.5; const seat = [0, 1, 2, 3].find(i => !live.people.some(p => p.seat === i)); if (seat !== undefined) live.sit(seat) }
    // the board
    const text = [playing, free, m.score[1], m.score[-1], m.watching, ...m.players.map((p, i) => p.seat + this.name(i))].join('|'); if (text !== this.shown) { this.shown = text; this.board.classList.toggle('on', playing); this.chips.forEach((e, i) => { const n = this.name(i); e.classList.toggle('bot', !n); e.classList.toggle('self', i === 0 && !m.watching); e.children[0].textContent = n || (free ? 'play here' : 'robot'); e.disabled = !free || !!n }); this.roll(this.score[0], m.score[1]); this.roll(this.score[1], m.score[-1]) }
    // feelings
    const now = performance.now(); while (live.moods.length) { const o = live.moods.shift(); if (now - o.at < 1500) this.feel(m.players.findIndex(p => p.seat === o.seat), o.k) }
    if (input && !story.eyes) { const { hits, pad } = input, dir = pad ? [pad.axes[2] ?? 0, pad.axes[3] ?? 0] : [0, 0], far = hypot(...dir) > 0.7; if (far && !this.flick) this.say(abs(dir[0]) > abs(dir[1]) ? dir[0] > 0 ? 1 : 3 : dir[1] > 0 ? 2 : 0); this.flick = far; MOODS.forEach(([, , key], k) => { if (hits.has(key)) this.say(k) }) }
    this.heads(real, playing && s.wild.shot < 0, false)
    // thumbs: the pearl is there when one has it. It burns when the ball comes, otherwise it flies to the partner
    const touch = s.by === 'touch' && playing && !m.watching, burn = me.mine && me.due < 3 || me.stroke && !me.stroke.done, how = `${touch}|${me.pearl}|${burn}|${online}`; if (how !== this.how) { this.how = how; this.thumbs.classList.toggle('on', touch); this.fire.classList.toggle('on', !!me.pearl); this.fire.classList.toggle('blue', me.pearl > 1); this.fire.children[0].textContent = burn ? 'Burn!' : 'Give'; this.talk.style.display = online ? '' : 'none'; if (!online || !touch) this.show(false) }
  }
  // names over heads, feelings above them. mine: my own name too, when I look on
  heads(real, all, mine) {
    const { match: m, view } = this.s, w = innerWidth, h = innerHeight, at = m.players.map((q, i) => { const name = i === 0 && !mine ? '' : this.name(i), p = this.p.set(q.x, q.y + 1.76, q.z).project(view.camera); return { q, name, z: p.z, x: (p.x + 1) / 2 * w, y: max(64, (1 - p.y) / 2 * h - 9) /* as near to the head from far away as from close by */, on: all && q.out < 0 && p.z < 1 && abs(p.x) < 1.1 && abs(p.y) < 1.1 } }), front = at.some(o => o.on && o.name) ? this.bodies() : []
    this.tags.forEach((e, i) => {
      const o = at[i], n = o.name; this.felt[i] = max(0, this.felt[i] - real); e.veil = min(1, max(0, (e.veil ?? 0) + (o.on && n && this.behind(o, front) ? real : -real) / 0.16)); if (e.veil === 0 || e.veil === 1) e.back = !!e.veil // (not for a moment only, or a name would flicker)
      const felt = this.felt[i] > 0, told = !!n && !e.back && !at.some(q => q !== o && q.on && q.name && q.z < o.z && abs(q.x - o.x) < 22 + (q.name.length + n.length) * 4 && abs(q.y - o.y) < 22), seen = o.on && (felt || told); if (e.on !== seen) { e.on = seen; e.classList.toggle('on', seen) } if (!seen) return // (of two names on one place the nearer one is to be read)
      if (e.name !== n) { e.name = n; e.children[1].textContent = n } if (e.told !== told) { e.told = told; e.children[1].style.display = told ? '' : 'none' } if (e.felt !== felt) { e.felt = felt; e.children[0].classList.toggle('on', felt) } const to = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px)`; if (to !== e.at) { e.at = to; e.style.transform = to }
    })
  }
  // a body as it is in the window: the middle of its head, how many points a metre has there, and how far away it is
  body(x, y, z) { const { camera } = this.s.view, e = camera.matrixWorldInverse.elements, Y = y + 1.1, far = -(e[2] * x + e[6] * Y + e[10] * z + e[14]), p = this.p.set(x, Y, z).project(camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, m: camera.projectionMatrix.elements[5] * innerHeight / 2 / far, far } }
  // everybody who can stand in the way: who plays, who is at home here, and the guests on the steps
  bodies() { const { match, home, cast } = this.s; return [...match.players.filter(q => q.out < 0), ...home.list.filter(m => m.state !== 'off').map(m => m.at), ...cast.fans.filter(g => !g.gone).map(g => g.seat)].map(p => this.body(p.x, p.y, p.z)).filter(b => b.far > 0.3) }
  // A name belongs to the one it stands over. Does somebody nearer hide that one's face, or would the name lie on somebody nearer, then it goes
  behind({ q, x, y }, front) { const own = this.body(q.x, q.y, q.z); return front.some(b => b.far < own.far - 0.5 && (covers(b, own.x, own.y) || covers(b, x, y - 10))) }
  feel(slot, k) { const m = MOODS[k], { s } = this; if (slot < 0 || !m) return; const e = this.tags[slot], b = s.cast.players[slot]; e.children[0].textContent = m[0]; e.children[0].classList.remove('on'); void e.offsetWidth; e.felt = null; this.felt[slot] = 2.2; b.feel(m[1]); b.moodFor = 2.4; b.hop(0.5); s.song.pop({ loud: 0.3, hz: 620 + k * 130 }) }
  // somebody came, went, or sits somewhere else now
  came(online) {
    const { s } = this, { live, match: m } = s, now = new Map(online ? live.people.filter(p => p.seat >= 0).map(p => [p.seat, { me: p.me, name: p.name }]) : []), was = this.was, mine = m.you.seat; this.was = now; if (!was || !online || !was.size) return; const slot = seat => m.players.findIndex(p => p.seat === seat), where = seat => slot(seat) < 2 ? 'on your side' : 'on the other side', bdi = n => `\u2068${n}\u2069`
    if (this.seat !== undefined && this.seat !== mine) return s.say(m.watching ? 'All places are taken. You look on' : `You play with ${this.name(1) ? bdi(this.name(1)) : 'a robot'} now`, 2600)
    for (const [seat, { me, name }] of now) if (!me && !was.has(seat)) { s.say(`${bdi(name || 'Somebody')} joins ${where(seat)}`, 2800); s.song.arrive?.(true); const b = s.cast.players[slot(seat)]; b.feel('excited'); b.moodFor = 2; b.hop(0.6); return }
    for (const [seat, { me, name }] of was) if (!me && !now.has(seat)) { s.say(`${bdi(name || 'Somebody')} is gone. A robot plays ${where(seat)}`, 2800); s.song.arrive?.(false); return }
  }
}

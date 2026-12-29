// SPDX-License-Identifier: Apache-2.0
// A game with a ball in play. rules.js plays it (through play/live.js, with everybody who is here); this shows it: what hands mean, what
// a kick, a save, a goal looks and sounds like, the goal once more, the winners. Nothing about the game is decided here.
import * as T from 'three/webgpu'
import { phone } from '../engine/load.js'
import { aloud } from '../panels/sounds.js'
import { Live } from '../play/live.js'
import { rules } from '../play/soccer.js'
import { CREAM, wins } from './deeds.js'
import { GUEST, guestOf } from './dress.js'
import { Glad, SEEN, SHOWN, eyeFor, lead } from './glad.js'
import { NAMES, SIGN, WILDS } from './signs.js'
import { COLOURS } from './wild.js'
const { PI, cos, floor, hypot, max, min, random, sin } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), pick = l => l[floor(random() * l.length)], A = V(), B = V(), $ = id => document.getElementById(id)
const HIDE = 0.16, LOOK = 1.25, AGAIN = 2.1, RUSH = { ...COLOURS, gravity: [0.5, 0.62, 1.8], rain: [1.7, 0.5, 0.1], puppy: [1.6, 1.05, 0.3] } // HIDE: so long after its start a wipe covers the picture. LOOK, AGAIN: seconds that one looks on after a goal, and that it is shown once more. RUSH: the light that runs round the ring when something begins
// how somebody scored
export const WAYS = { own: 'Own goal!', overhead: 'Overhead kick!', header: 'Header!', volley: 'Volley!', comet: 'Comet shot!', puppy: 'The puppy did it!', meteor: 'Meteor!', punt: 'All the way!' }
const KEYS = [{ kick: ['KeyJ', 'Enter'], jump: ['Space'], dash: ['ShiftLeft', 'ShiftRight', 'KeyK'], power: ['KeyE', 'KeyL'] }, { kick: ['KeyJ'], jump: ['Space'], dash: ['ShiftLeft', 'KeyK'], power: ['KeyE', 'KeyL'] }], SECOND = { kick: ['Enter', 'Numpad0'], jump: ['Period'], dash: ['ShiftRight'], power: ['Slash', 'NumpadEnter'] } /* of the keys that engine/hands.js gives to the second person */, PADS = { kick: [2, 7], jump: [0], dash: [1, 5], power: [3, 4] }
const STILL = { move: [0, 0], codes: new Set(), hits: new Set(), pad: null } // the second person while a panel has the keys
export class Game {
  // room: 'open', 'alone' or that of a challenge. team: 0 or 1, for whom I want to play
  constructor(stage, { room = 'open', side = null, level = 'normal' } = {}) {
    this.stage = stage; this.room = room; this.side = side; this.level = level; this.pulse = [{}, {}]; this.thumbs = new Map(); this.result = this.kept = null; this.asked = 10; this.over = false; this.fire = 0; this.boards = 0; this.age = 0; this.glad = new Glad(stage); const { club } = stage
    this.live = new Live(rules, { club, room, side, level, seats: [side ? 4 : 0], able: this.able(room, side) }); this.live.onpeople = () => this.sit(); this.live.onresult = r => this.done(r); this.live.onstate = () => { this.sit(); stage.place.tell('game') }; this.live.oncall = () => aloud(stage.sound, () => stage.place.sound('call'))
  }
  // what the players can: only when this page decides alone. The server says it for everybody else
  able(room, side) { const { club } = this.stage, l = Array(rules.seats).fill(null); if (room === 'alone' && club) l[side ? 4 : 0] = club.stats(); return l }
  open() { const { stage, live } = this; stage.cast.field(8); this.sit(true); stage.signs.clear(); stage.side.score([0, 0]); live.open() }
  close() { const { stage, live } = this; this.closed = true; live.close(); this.glad.stop(); stage.film.stop(); stage.eye.hero = null; stage.signs.clear(); stage.signs.hint(''); stage.axis.text = ''; stage.hands.two = false; document.body.classList.remove('quiet'); stage.sound.mode = ''; $('nub')?.classList.remove('on') }
  // does somebody of home play here? me: it is my own robot (a guest has no id here)
  seated(id, me = false) { return this.live.people.some(p => (p.id === id || me && p.me) && p.seat >= 0) }
  // ---- who sits where. A person takes over from the robot of the club: it turns once round itself in a ring of light and is somebody else
  sit(first = false) {
    const { stage, live } = this, { cast, dress, club, sparks, sound } = stage, was = this.who ??= Array(8).fill(undefined); if (!cast.men.length) return
    for (let i = 0; i < 8; i++) { const o = live.people.find(p => p.seat === i), own = o?.id ? club.person(o.id) : o?.me ? GUEST : null, two = !!own && live.people.find(p => p.id === o.id && (p.id || p.me)) !== o, person = two ? guestOf(own) : own, id = person?.id ?? null; if (was[i] === id) continue; const m = cast.men[i]; if (this.glad.man === m) this.glad.stop(); dress.player(m, person); if (!first && was[i] !== undefined && m.c.lengthSq() > 1) { m.whirl = 0.7; m.feel('joy', 1.4); sparks.flash(m.c, 1.7, m.own.shine.toArray(), 0.25); for (let k = 0; k < 26; k++) { const q = k / 26 * PI * 2; A.copy(m.x).multiplyScalar(cos(q) * 3).addScaledVector(m.f, sin(q) * 3).addScaledVector(m.u, 0.4); sparks.one(m.c, A, 0.02, m.own.shine.toArray(), 0.6, 0, 1.6, 0) } sound.got(); if (person && !o.me && !two) stage.place.tell('toast', { icon: 'ball', who: id, text: 'plays now' }) } was[i] = id }
    stage.place.tell('game')
  }
  get names() { return this.stage.teams.all.map(t => t.name) }
  // whoever is only a guest has no name in the club: the own seat says "You", and who plays at the same screen is "Player 2"
  called(o) { const { live, stage: { club } } = this; return o.me && club.guest ? live.seats.indexOf(o.seat) > 0 ? 'Player 2' : 'You' : o.name || club.person(o.id)?.first || 'Somebody' }
  name(i) { const { live } = this, o = live.people.find(o => o.seat === i); return live.seats.includes(i) && live.seats.length < 2 ? 'You' : o ? this.called(o) : NAMES[i] }
  dye(T0) { return this.stage.teams.all[T0].dye } hue(T0) { return this.stage.teams.all[T0].ink }
  // the other team wants you
  swap() { const { live } = this, T0 = live.seat < 4 && live.seat >= 0 ? 4 : 0, free = [0, 1, 2].map(i => T0 + i).filter(i => !live.people.some(p => p.seat === i)); if (free.length) live.sit(free[0]) }
  // ---- every kind of hands becomes the same six wishes. k: 0 the first person at this screen, 1 the second one
  read(input, dt, k) {
    const { live, stage, thumbs } = this, { signs, eye } = stage, pulse = this.pulse[k], two = !!stage.hands.two, from = k ? input.second ?? STILL : input, { codes: c = STILL.codes, hits = STILL.hits, pad } = from, any = (set, l) => l.some(k => set.has(k)), on = {}, keys = k ? SECOND : KEYS[+two]
    for (const n in keys) { if (any(hits, keys[n])) pulse[n] = 0.04; on[n] = any(c, keys[n]) || !k && !!signs.held[n] || !!pad && PADS[n].some(pad.on); if (!k && signs.held[n]) pulse[n] = 0.04 }
    if (!k) for (const q of input.pointers) {
      if (q.walks) continue; if (!q.touch) { const n = q.button === 2 ? 'power' : q.button ? '' : 'kick'; if (n && q.down) on[n] = true; if (n && q.fresh) pulse[n] = 0.04; continue }
      // a thumb on the picture: tap or hold is the kick, a flick up is the jump, and held on it flies
      let t = thumbs.get(q.id); if (!t || q.fresh) thumbs.set(q.id, t = { way: '', long: 0 }); t.long += dt; if (!t.way) { if (q.y - q.y0 > 0.07) t.way = 'jump'; else if (t.long > 0.12 || q.ended) t.way = 'kick' } if (t.way) { if (q.down) on[t.way] = true; pulse[t.way] = max(pulse[t.way] ?? 0, 0.04) } if (q.ended) thumbs.delete(q.id)
    }
    for (const n in pulse) { if (pulse[n] > 0) on[n] = true; pulse[n] -= dt }
    if (!k) { if (hits.has('KeyT') || pad?.fresh(8)) this.swap(); for (let i = 0; i < 4; i++) if (hits.has('Digit' + (i + 1))) live.say(i); if (pad) [12, 15, 14, 13].forEach((b, i) => { if (pad.fresh(b)) live.say(i) }) }
    const p = live.game.players[live.seats[k]]; if (!p) return {}; const [x, y] = eye.wish(from.move[0], -from.move[1], p, k); return { x, y, ...on }
  }
  // whoever celebrates has no hands for anything else
  wish(input, dt, k) { const h = this.read(input, dt, k); return this.glad.holds(this.live.seats[k]) ? {} : h }
  nub(input) { const nub = $('nub'), w = input.walks; nub.classList.toggle('on', !!w); if (w) { nub.style.left = `${(w.x0 + 1) / 2 * innerWidth}px`; nub.style.top = `${(1 - w.y0) / 2 * innerHeight}px`; const [x, y, l] = w.nub ?? [0, 0, 0], k = min(l, 0.26) / max(l, 1e-6) * innerHeight / 2 * 0.72; nub.style.setProperty('--x', `${x * k}px`); nub.style.setProperty('--y', `${-y * k}px`) } }
  // ---- one step of the game, before anything is drawn. Answers what the bodies should show: the game, or the film of a goal
  step(dt, input) {
    const { stage, live } = this, { eye, cast, film, look } = stage, touched = input.press || input.hits.size || input.pointers.some(q => q.fresh); this.age += dt; live.hands[0] = this.wish(input, dt, 0); if (stage.hands.two && live.seats.length > 1) live.hands[1] = this.wish(input, dt, 1); this.nub(input)
    if (this.kept && (this.hold -= dt) <= 0 && !(this.soon > 0 || this.cutIn > 0 || film.on)) { this.result = this.kept; this.kept = null; stage.place.tell('game') }
    // the eye is still on its way down: the game waits for it, as long as nobody else plays
    if (!(look.flying && look.t < 0.55 && live.alone)) live.update(dt); const me = cast.men[live.seat]; if (this.seat !== live.seat) { this.seat = live.seat; if (me) eye.home(me, live.seat >> 2); eye.fresh = true }
    if (this.kept && !live.result) this.kept = null; if (this.result && !live.result) { this.result = null; stage.place.tell('game') } // the next round has begun
    let show = null, slow = 1; if (film.on) { if (touched) film.stop(); else { show = film.play(dt); slow = film.rate } if (!show) this.back() } this.show = show; return { live: show ?? live, slow }
  }
  // the camera of the game
  view(dt, out) { const { eye, film, look } = this.stage; if (film.on) film.pose(out, look.aspect); else eye.pose(out); return out }
  // after the bodies stand where they belong
  after(dt, input, slow) {
    const { stage, live, show } = this, { film, cast, balls, eye, look, signs } = stage, me = cast.men[live.seat]; if (show) film.look(dt * slow, cast); else { this.glad.update(dt); film.keep(dt, live, cast, balls); eye.update(dt, live, me, balls.at, cast.last, input, look.aspect, live.seats.length > 1 ? live.seats.map(i => cast.men[i]) : null) } this.replay(dt)
    // nobody is seen from inside, and nobody fills the picture: whoever comes right before the eye is not there for that moment, nor who walks between it and the best one
    const star = eye.hero?.man, hide = m => { if (m === (star ?? me) || show || look.flying || dt <= 0) return false; const d = m.c.distanceTo(eye.at); if (d < (star ? 2.3 : 1.5) * m.big) return true; if (!star) return false; A.copy(star.c).sub(eye.at); const u = clamp(B.copy(m.c).sub(eye.at).dot(A) / A.lengthSq()); return u < 0.85 && B.addScaledVector(A, -u).length() < 0.95 }
    for (const m of cast.men) { const near = hide(m); if (m.frame.visible === near) m.frame.visible = !near; if (m.whirl > 0) m.whirl -= dt }
    if (this.blind > 0) { if ((this.blind -= dt) <= 0) this.awake() } else for (const e of live.events) this.happen(e); while (live.moods.length) { const m = live.moods.shift(); signs.said(m.seat, m.k); cast.mood(m.seat, ['happy', 'excited', 'wonder', 'oops'][m.k] ?? 'happy', 1.8) }
    if (this.boards > 0 && (this.boards -= dt) <= 0) stage.side.score(live.game.score)
    if (this.asked > 0 && dt && (this.asked -= dt) <= 0) signs.hint(''); const by = stage.hands.two ? 'two' : input.by === 'mouse' && phone ? 'touch' : input.by; if (by !== this.by && this.asked > 0) { this.by = by; signs.hint(by) }
  }
  // ---- what the rules tell
  happen(e) {
    const { stage, live } = this, { deeds, sound, sparks, balls, eye, cast, side, signs, trace, hands, crowd, wild, film, axis, mood } = stage, { game } = live, w = e.x === undefined ? null : deeds.at(e.x, e.y, e.z), man = e.who < 8 ? cast.men[e.who] : null, mine = live.seats.includes(e.who) && !!man, T0 = live.seat >= 4 ? 1 : 0, hot = k => { trace.heat = max(trace.heat, k) }
    switch (e.type) {
      case 'ready': { cast.calm(); side.score([0, 0]); const m = cast.men[live.seat]; if (m) eye.home(m, T0); this.glad.stop(); eye.hero = null; eye.fresh = true; if (!stage.look.flying) stage.look.cut(); this.even(); signs.big(`Round ${e.round || 1}`, { small: live.seat < 0 ? '' : `You play for the ${this.names[T0]}`, hue: this.hue(T0), long: 0.95, size: 0.62 }); sound.beep(); break }
      case 'count': signs.big(String(3 - e.who), { long: 0.85 }); sound.beep(); break
      case 'start': if (game.phase === 'play') { if (eye.hero) this.back(); signs.big('GO!', { long: 0.8, size: 0.8 }); sound.beep(true); hot(0.35); cast.calm() } break
      case 'cannon': deeds.cannon(); break
      case 'last': if (e.who <= 5) { sound.beep(); signs.big(String(e.who), { long: 0.8, size: 0.7 }) } break
      case 'kick': { const b = this.ballOf(e), q = game.balls[b], v = V(q.vx, q.vy, q.vz), k = e.power, hard = e.kind !== 'pass' && e.kind !== 'throw'; film.kick(e.who, b); deeds.kick(w, { b, v, dye: this.dye(e.who >> 2), k, hard, kind: e.kind, comet: e.comet, loud: mine ? 1 : 0.75 })
        if (mine) { eye.hit(hard ? 0.18 + 0.4 * k : 0.05, hard ? v.normalize().multiplyScalar(-0.5 - k) : null); hands.rumble(hard ? 0.3 + 0.6 * k : 0.15, hard ? 60 + 70 * k : 30) } if (e.kind === 'overhead') { crowd.surge(0.5); sound.gasp(0.9); hot(0.7) } if (e.comet) { sound.boom(0.8, w.near); sound.gasp(1) } break }
      case 'touch': deeds.touch(w, this.ballOf(e), e.v); if (mine) hands.rumble(0.12, 24); break
      case 'steal': case 'tackle': sound.touch(14, trace.near(man.c), w?.pan ?? 0); hot(0.4); if (mine) hands.rumble(0.35, 60); break
      case 'jump': deeds.jump(w, mine ? 1 : 0.5); break
      case 'land': { const k = deeds.land(w, man, e.v); if (mine) { eye.hit(0.1 + 0.5 * k, A.copy(w.up).multiplyScalar(-1.2 * k)); hands.rumble(0.2 + 0.7 * k, 50 + 60 * k) } break }
      case 'dash': case 'slide': case 'dive': deeds.low(w, man, e.type === 'slide'); if (mine) { eye.hit(0.12, A.copy(man.f).multiplyScalar(0.6)); hands.rumble(0.25, 50) } break
      case 'glass': sound.bounce(e.v * 1.4, 'glass', w.near, w.pan); side.hit(w.at, clamp(e.v / 9, 0.3, 1), this.dye(e.who >> 2)); if (mine) eye.hit(0.25); break
      case 'tumble': deeds.tumble(w, e.who, hypot(game.players[e.who].vx, game.players[e.who].vy, game.players[e.who].vz)); if (mine) { eye.hit(0.55); hands.rumble(0.8, 140) } break
      case 'save': deeds.save(w, this.ballOf(e), e.v); hot(0.8); if (e.v > 12 && w.near > 0.2) signs.big('SAVED!', { small: this.name(e.who), hue: this.hue(e.who >> 2), long: 0.95, size: 0.5 }); if (mine) hands.rumble(0.5, 90); break
      case 'block': case 'catch': if (e.type === 'catch') sound.touch(8, w.near, w.pan); else sound.save(w.near); balls.hit(this.ballOf(e), w.up, e.v); if (mine) hands.rumble(0.5, 90); break
      case 'bounce': { const b = e.who - 8; if (e.on === 'glass') { sound.bounce(e.v, e.on, w.near, w.pan); side.hit(w.at, clamp(e.v / 16, 0.15, 1), balls.list[b].hue.toArray()); balls.hit(b, A.set(0, 0, 1), e.v); break } if (e.on === 'post') { deeds.post(w, b, e.v); hot(0.7); break } if (game.balls[b]?.how === 'meteor' && e.v > 5) mood.crash(w.at, w.up, w.near); deeds.bounce(w, b, e.v); break }
      case 'goal': this.goal(e, w.at); break
      case 'end': { cast.goal(e.who, -1); sound.whistle(3); const T1 = e.who === 1 ? 1 : 0; deeds.won(T1, wins(this.names[T1]), e.who ? PI : 0); this.boards = 8; if (!(this.soon > 0)) this.victory(); break }
      case 'golden': signs.big('GOLDEN GOAL', { small: 'The next one wins', hue: '#ffd45a', long: 1.8, size: 0.6 }); sound.siren(1.2); break
      case 'warn': this.begins(e.kind, cast.men[live.seat]?.a ?? 0); sound.wild(e.kind); sound.siren(1.6); break
      case 'now': if (e.kind === 'gravity') { sound.drop(); sound.mode = 'float'; mood.floats(cast.men[live.seat]?.a ?? 0, eye.s) } else if (e.kind === 'puppy') sound.bark(0.8); else if (e.kind === 'rain') { sound.boom(0.7); mood.storm = 11 } break
      case 'over': this.boards = axis.left = 0.01; if (e.kind === 'gravity') { sound.drop(false); sound.mode = '' } break
      case 'power': this.begins(e.kind, man.a, this.name(e.who)); sound.wild(e.kind); ({ giant: () => sound.boom(1), comet: () => sound.zap(), magnet: () => sound.zap(), ice: () => sound.freeze() })[e.kind]?.(); hot(0.7); break
      case 'got': { const c = wild.caps[wild.caps.reduce((b, c, i) => man && c.o.position.distanceTo(man.c) < wild.caps[b].o.position.distanceTo(man.c) ? i : b, 0)].o.position, h = COLOURS[e.kind]; sparks.flash(c, 1.5, h, 0.22); for (let i = 0; i < 26; i++) { A.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize().multiplyScalar(3 + random() * 6); sparks.one(c, A, 0.016 + random() * 0.018, h, 0.35 + random() * 0.5, 0, 2.6, 0.2) } } sound.got(); if (mine) stage.say(`${WILDS[e.kind]}! Press ${{ pad: 'Y', touch: 'POWER' }[hands.last] ?? 'E'} to use it`, 2600); break
      case 'meteor': { const b = balls.at[e.who] ?? A, z = Math.sign(b.z) * 10.9; A.set(b.x, b.y, z); B.set(0, 0, -Math.sign(z)); const n = trace.near(A); sound.boom(0.55, n); sparks.flash(A, 2, COLOURS.comet, 0.28); sparks.burst(A, B, 26, 13, COLOURS.comet, 0.02); side.hit(A, 1, COLOURS.comet); const l = balls.list[e.who]; if (l) { const q = game.balls[e.who], v = V(q.vx, q.vy, q.vz).normalize(); for (let k = 0; k < (phone ? 26 : 70); k++) { const d = random() * 17, p = V().copy(A).addScaledVector(v, -d); p.x += (random() - 0.5) * 0.5; p.y += (random() - 0.5) * 0.5; B.copy(v).multiplyScalar(2 + random() * 5); sparks.one(p, B, 0.22 + 0.24 * random() * (1 - d / 22), COLOURS.comet, 0.35 + random() * 0.8, k % 3 ? 3 : 0, 1.4, 0) } } if (n > 0.3) eye.hit(0.25); break }
      case 'snatch': sound.bark(1); break
      case 'caught': sound.got(); break
    }
  }
  // Something crazy begins: one word over the whole picture, the same word on every board, and its light runs round the ring.
  begins(kind, a, who = '') { const { signs, side, wave, eye, crowd, axis, trace } = this.stage; signs.big(WILDS[kind] + '!', { small: who, hue: SIGN[kind], long: 1.35, size: 0.95 }); side.loud(WILDS[kind], SIGN[kind]); axis.say(WILDS[kind], SIGN[kind], 30); this.boards = 30; wave.run(a, RUSH[kind], 1.5); eye.burst = 1; crowd.surge(0.7); trace.heat = max(trace.heat, 0.7) }
  // ---- somebody looks at this page again. The others have played on meanwhile, and all of it is told in the first moments now: every goal at
  // once. So one hears and sees none of it: one is where the game is
  seen() { const { stage, live } = this, { film, signs, eye, goals } = stage; if (live.alone) return; live.moods.length = 0; this.blind = 1.2; this.soon = this.front = this.cutIn = this.fire = 0; this.glad.stop(); this.wiped = false; film.stop(); film.clear(); goals.flash.value.set(0, 0); signs.clear(); eye.hero = null; eye.fresh = true; document.body.classList.remove('quiet') }
  awake() { const { live: { game }, stage } = this; this.boards = stage.axis.left = 0.01; stage.cast.calm(); stage.sound.mode = game.wild === 'gravity' && game.wn >= 0 ? 'float' : ''; stage.eye.fresh = true }
  // ---- after a goal: whoever scored, from the front, when they have a celebration of their own (glad.js); then the goal once more, slowly, then back behind the own robot
  replay(dt) {
    const { live, stage } = this, { film, eye, signs, sound, goals, deeds, look } = stage, { game } = live; if (this.cutIn > 0 && (this.cutIn -= dt) <= 0 && (game.phase === 'goal' || game.phase === 'end')) { this.glad.stop(); eye.hero = null; signs.hush(); film.start(this.goalWas, this.star ? LOOK + AGAIN - SEEN - SHOWN : AGAIN, look.calm.matches); stage.look.cut(); document.body.classList.add('quiet'); this.filmGoal = false }
    if (this.front > 0 && !stage.paused && (this.front -= dt) <= 0 && game.phase !== 'play') this.face()
    if (this.soon > 0 && !stage.paused && (this.soon -= dt) <= 0 && (game.phase === 'goal' || game.phase === 'end') && !document.hidden) { signs.wipe(this.goalWas.who); this.cutIn = HIDE }
    if (game.phase === 'end' && game.n > 640 - HIDE * 60 && !this.over) { this.over = true; signs.wipe(max(0, game.won)) } else if (game.phase !== 'end') this.over = false
    if (this.fire > 0 && (this.fire -= dt) > 0 && random() < dt * 5) this.rocket()
    if (eye.hero && this.fire > 0) deeds.rain(eye.hero.man, dt, eye.right, eye.ahead)
    if (film.on && !this.filmGoal && film.now >= film.goalAt) { this.filmGoal = true; sound.net(); goals.flash.value[this.goalWas.y < 0 ? 'x' : 'y'] = 1 } if (film.on && film.i === film.shots?.length - 1 && film.shot.to - film.now < HIDE * film.rate && !this.wiped) { this.wiped = true; signs.wipe(this.goalWas.who) }
  }
  face() { const { goalWas: e, stage: { cast, eye, look, signs } } = this; eye.hero = { man: cast.men[e.by], men: cast.men, age: 0, ...eyeFor(this.glad.id) }; look.cut(); document.body.classList.add('quiet'); signs.big(this.name(e.by), { small: WAYS[e.how] ?? '', hue: this.hue(e.who), long: SHOWN + HIDE, plate: true }) }
  // fireworks over the pitch: in front of whoever looks
  rocket(hue = pick([this.dye(0), this.dye(1), CREAM, COLOURS.giant, COLOURS.magnet])) { const { eye, deeds } = this.stage; deeds.rocket(eye.hero ? V().copy(eye.at).addScaledVector(eye.ahead, 9 + random() * 7).addScaledVector(eye.right, (random() - 0.5) * 15).addScaledVector(eye.up, 1.6 + random() * 5) : V((random() - 0.5) * 9, (random() - 0.5) * 9, (random() - 0.5) * 18), hue) }
  back() { const { film, goals, eye, cast, look } = this.stage, g = this.live.game; document.body.classList.remove('quiet'); this.glad.stop(); eye.hero = null; this.wiped = false; film.stop(); goals.flash.value.set(0, 0); eye.fresh = true; look.cut(); if (g.phase === 'goal' || g.phase === 'end') cast.goal(this.goalWas.who, this.goalWas.by); if (g.phase === 'end') this.victory() }
  // the round is over: the camera goes round the best one of the winners, the sky is full of light
  victory() {
    const { live, stage } = this, { cast, eye, look, signs, sound } = stage, T1 = live.game.won, best = rules.result(live.game)?.best ?? -1, me = cast.men[live.seat], man = cast.men[best] ?? (me && me.T === T1 ? me : cast.men[max(0, T1) * 4]); if (T1 < 0) return; const own = this.glad.wears(live, man.i); if (own) this.glad.start(man, own, { wait: 0.35, again: 1.8 })
    eye.hero = { man, men: cast.men, age: 0, far: eyeFor(own).far }; this.fire = 5.4; signs.big(`${wins(this.names[T1])}!`.toUpperCase(), { small: `${live.game.score[0]} : ${live.game.score[1]}`, hue: this.hue(T1), long: 2.2, size: 0.62, top: 14 }); sound.cheer(1); sound.got(); clearTimeout(this.praise); this.praise = setTimeout(() => { if (!this.closed && live.game.phase === 'end' && look.goal.h > 0.6 /* else the sheet of a phone says it */) signs.big(this.name(man.i), { small: 'Best of the round', hue: this.hue(man.T), long: 2.4, plate: true }) }, 2300)
  }
  // which ball an event is about: the nearest one to where it happened
  ballOf(e) { const { game } = this.live; let k = 0, d = 1e9; for (let i = 0; i < 5; i++) { const b = game.balls[i]; if (!b.on) continue; const q = hypot(b.x - e.x, b.y - e.y, b.z - e.z); if (q < d) { d = q; k = i } } return k }
  goal(e, at) {
    const { live, stage } = this, { sound, cast, signs, eye, film, hands, deeds } = stage, { game } = live, T1 = e.who, T0 = live.seat >= 4 ? 1 : 0, small = `${e.by >= 0 ? this.name(e.by) : ''}${e.by >= 0 && WAYS[e.how] ? ' · ' : ''}${WAYS[e.how] ?? ''}`, goes = game.phase === 'play' /* it rains balls, and nobody stops for a goal */, own = goes || e.by >> 2 !== T1 ? null : this.glad.wears(live, e.by), calm = stage.look.calm.matches
    this.star = !!own; if (own) this.glad.start(cast.men[e.by], own, { wait: lead(own) }); this.front = own && !calm ? SEEN : 0; signs.big('GOAL!', { small, hue: this.hue(T1), long: this.front ? SEEN + 0.1 : LOOK }); deeds.goal({ at }, T1, T1 === T0 ? 1 : 0.55); sound.goal(T1 === T0); cast.goal(T1, e.by); this.goalWas = { ...e }; film.goalAt = film.t; film.speed = game.balls[e.k]?.vx ?? 1; this.soon = goes ? 0 : own ? SEEN + SHOWN : LOOK; this.wiped = false; eye.hit(0.7); hands.rumble(1, 260); this.boards = 4; stage.place.tell('game')
  }
  // ---- the round is over. The panels hear how it went when the winners stand there: until then the last goal has the whole picture
  done(r) { if (r) { this.kept = r; this.hold = 0.3 } }
  // Between two rounds the sides are made even: when one team has two people more, the last of them who came goes over to the other
  even() { const { live, stage } = this; if (live.alone || live.seat < 0) return; const n = [0, 1].map(T => live.people.filter(p => p.seat >= 0 && p.seat >> 2 === T)), mine = live.seat >> 2; if (n[mine].length - n[1 - mine].length < 2 || !n[mine].at(-1)?.me) return; this.swap(); stage.place.tell('toast', { icon: 'swap', who: null, text: `You play for the ${this.names[1 - mine]} now, so the sides are even` }) }
  // for the panels
  get told() {
    const { live, result } = this, T0 = live.seat >= 4 ? 1 : 0, g = live.game, seats = Array.from({ length: 8 }, (_, i) => { const o = live.people.find(p => p.seat === i); return { id: o?.id ?? null, name: o ? this.called(o) : NAMES[i], me: !!o?.me, robot: !o, side: i >> 2 } }), us = s => T0 ? [s[1], s[0]] : [s[0], s[1]]
    const state = g.phase === 'end' && live.state !== 'joining' ? 'over' : live.state === 'alone' ? this.room === 'alone' ? 'on' : 'lost' : live.state; return { room: this.room, state, why: live.why, until: live.until, seats, score: us(g.score), side: T0, phase: g.phase, round: g.round, result: result ? { won: result.side === null || result.side === undefined || result.side < 0 ? null : result.side === T0, score: us(result.score ?? g.score), coins: result.coins ?? 0, best: result.best >= 0 ? { ...seats[result.best], seat: result.best } : null } : null, two: live.seats.length > 1 }
  }
}

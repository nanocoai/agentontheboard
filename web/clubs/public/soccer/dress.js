// SPDX-License-Identifier: Apache-2.0
// Who somebody is on this pitch: the kit of the team, the colour of the own robot on the helmet, a number, what shines on the antenna, and
// the things of the shop. Those come from club/things.js and club/moves.js. A page that cannot load them goes on without.
import * as T from 'three/webgpu'
const MINE = { 'bot-mint': '#3fcf9f', 'bot-blue': '#3b7cf5', 'bot-gold': '#f0c25a', 'bot-violet': '#8d5cf6', 'bot-coral': '#ff6a5c', 'bot-sky': '#4cc3f7' }, TOPS = ['star', 'flame', 'burst', 'drop', 'world', 'ring', 'sun', 'moon'], NO = [10, 7, 11, 1, 9, 8, 4, 1], GRASS = '#4f9a3c', UP = new T.Vector3(0, 1, 0), KNOWN = new Set([...Object.keys(MINE), 'player-bot'])
// what one hears of a celebration, and when
const HEARD = { cheer: [[0.24, 'jump'], [0.96, 'jump']], 'move-airplane': [[0.05, 'dash']], 'move-knee-slide': [[0.56, 'jump'], [0.84, 'slide'], [2.84, 'land']], 'move-backflip': [[0.36, 'jump'], [1.06, 'land']] }
const lin = h => { const c = new T.Color(h); return new T.Vector3(c.r, c.g, c.b) }, seed = id => { let n = 7; for (const c of String(id)) n = (n * 31 + c.codePointAt(0)) >>> 0; return n }, bright = h => { const c = lin(h); return c.x * 0.2126 + c.y * 0.7152 + c.z * 0.0722 }
// the robot of somebody. One that this world does not know gets one of the six, always the same
export const castOf = p => KNOWN.has(p?.cast) ? p.cast : Object.keys(MINE)[seed(p?.id) % 6]
export const hueOf = p => /^#[0-9a-f]{6}$/i.test(p?.colour ?? '') ? p.colour : MINE[castOf(p)] ?? '#f4f6fa'
// the same as light
export const shineOf = p => lin(hueOf(p)).multiplyScalar(1.7)
// Whoever only looks around has a robot here too, tries things on and plays with it: the green one, as in the panels (panels/card.js). It has no name
export const GUEST = { id: 'guest', name: 'Guest', first: 'Guest', cast: 'bot-mint', worn: {}, colour: null, me: true }
// a friend at the same screen, who has no robot here: the colour that is farthest from mine, a number of his own, and nothing from my wardrobe
export const guestOf = p => { const c = lin(hueOf(p)); return { id: `${p.id} 2`, worn: {}, colour: ['#ffd23f', '#ff7fb0', '#4cc3f7', '#8be04e'].sort((a, b) => lin(b).distanceTo(c) - lin(a).distanceTo(c))[0] } }
export class Dress {
  constructor(stage) { this.stage = stage; this.things = null; this.moves = null }
  async load() {
    const [a, b] = await Promise.all([import('../club/things.js').then(m => new m.Things(this.stage).load()).catch(() => null), import('../club/moves.js').catch(() => null)]); this.things = a; this.moves = b
  }
  // the paints of a player: shirt, second colour, lights. A person's are cut by the tailor of the shop
  suit(T0, keeper, person) { const t = this.stage.teams.all[T0]; return this.things?.suit({ id: person?.id ?? `robot ${T0}`, colour: person ? hueOf(person) : t.pale }, { colour: keeper ? t.keeper : t.hex }) ?? null }
  kit(T0, keeper, person) { const t = this.stage.teams.all[T0]; return (person && this.suit(T0, keeper, person)?.dress) ?? { '#2f6fd6': keeper ? t.keeper : t.hex, '#f4f4f2': t.pale, '#56e3ff': person ? hueOf(person) : t.pale } }
  // { hue: helmet, ink: the number on it, no, top: on the antenna, scarf: two colours, shine: the same as light }
  look(i, T0, person) {
    const t = this.stage.teams.all[T0], k = person ? seed(person.id) : i, hue = person ? hueOf(person) : t.wear[[1, 0, 2, 3][i % 4]], ink = bright(hue) > 0.36 ? t.dark : '#ffffff'
    return { hue, ink, no: String(person ? this.suit(T0, false, person)?.number /* the one on the shirt */ ?? 2 + k % 97 : NO[i % 8]), top: person ? TOPS[k % 6] : TOPS[i % 8], scarf: [t.hex, t.pale], shine: lin(hue).multiplyScalar(1.7) }
  }
  // one player of a game puts on what this person has. null: one of the club's robots
  player(m, person) { m.person = person?.id ?? null; m.paint(this.kit(m.T, m.keeper, person)); m.own = this.look(m.i, m.T, person); this.stage.own?.who(m.i, m.own); if (person) this.wear(m, person.worn, { suit: this.suit(m.T, m.keeper, person), team: { colour: m.keeper ? this.stage.teams.all[m.T].keeper : this.stage.teams.all[m.T].hex } }); else this.bare(m) }
  // what somebody wears, on their own robot or on the one that plays for them
  wear(m, worn, how = {}) { this.things?.dress(m.b, worn ?? {}, how) }
  // once in a frame, after all bodies stand where they belong: cloth, wings, light
  update(dt) { this.things?.update(dt) }
  // a victory move, on grass that is bent. room: so many metres are free in front. null: this page could not load them
  celebrate(m, id, room) {
    const { sound, trace } = this.stage, move = this.moves?.celebrate(m.b, id, { up: UP, room, ground: (p, up) => m.onto(p, up), grains: GRASS }), l = [...HEARD[id] ?? []]; if (!move) return null; const go = move.update
    move.update = dt => { const on = go.call(move, dt); while (on && l[0]?.[0] <= move.t) { const [, what] = l.shift(), near = trace.near(m.c); if (what === 'land') sound.land(8, near); else sound[what](near) } return on }; return move
  }
  // everything off
  bare(m) { this.things?.undress(m.b) }
}

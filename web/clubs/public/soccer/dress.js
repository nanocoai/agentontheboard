// SPDX-License-Identifier: Apache-2.0
// Who somebody is on this pitch: the kit of the team, the colour of the own robot on the helmet, a number, what shines on the antenna, and
// the things of the shop. Those come from club/things.js and club/moves.js. A page that cannot load them goes on without.
import * as T from 'three/webgpu'
const MINE = { 'bot-mint': '#3fcf9f', 'bot-blue': '#3b7cf5', 'bot-gold': '#f0c25a', 'bot-violet': '#8d5cf6', 'bot-coral': '#ff6a5c', 'bot-sky': '#4cc3f7' }, TOPS = ['star', 'flame', 'burst', 'drop', 'world', 'ring', 'sun', 'moon'], NO = [10, 7, 11, 1, 9, 8, 4, 1], KNOWN = new Set([...Object.keys(MINE), 'player-bot'])
const lin = h => { const c = new T.Color(h); return new T.Vector3(c.r, c.g, c.b) }, seed = id => { let n = 7; for (const c of String(id)) n = (n * 31 + c.codePointAt(0)) >>> 0; return n }, bright = h => { const c = lin(h); return c.x * 0.2126 + c.y * 0.7152 + c.z * 0.0722 }
// the robot of somebody. One that this world does not know gets one of the six, always the same
export const castOf = p => KNOWN.has(p?.cast) ? p.cast : Object.keys(MINE)[seed(p?.id) % 6]
export const hueOf = p => /^#[0-9a-f]{6}$/i.test(p?.colour ?? '') ? p.colour : MINE[castOf(p)] ?? '#f4f6fa'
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
    return { hue, ink, no: String(person ? 2 + k % 97 : NO[i % 8]), top: person ? TOPS[k % 6] : TOPS[i % 8], scarf: [t.hex, t.pale], shine: lin(hue).multiplyScalar(1.7) }
  }
  // one player of a game puts on what this person has. null: one of the club's robots
  player(m, person) { m.person = person?.id ?? null; m.paint(this.kit(m.T, m.keeper, person)); m.own = this.look(m.i, m.T, person); this.stage.own?.who(m.i, m.own); if (person) this.wear(m, person.worn, { suit: this.suit(m.T, m.keeper, person), team: { colour: m.keeper ? this.stage.teams.all[m.T].keeper : this.stage.teams.all[m.T].hex } }); else this.bare(m) }
  // what somebody wears, on their own robot or on the one that plays for them
  wear(m, worn, how = {}) {
    if (this.things) return this.things.dress(m.b, worn ?? {}, how)
    // without the shapes of the shop: what the engine has in its own box
    const { kit } = this.stage, { feeler, body } = m.b.bone.feeler ? m.b.bone : { feeler: m.b.feeler, body: m.b.bone.body }; this.bare(m); const hat = worn?.hat; if (kit.props[hat]) { const t = kit.thing(hat); t.position.set(0, m.player ? -0.03 : 0, 0); t.scale.setScalar(m.player ? 1 : 1.25); feeler.add(t); m.props.push(t) } void body
  }
  // once in a frame, after all bodies stand where they belong: cloth, wings, light
  update(dt) { this.things?.update(dt) }
  // everything off
  bare(m) { this.things?.undress(m.b); for (const t of m.props ?? []) t.removeFromParent(); m.props = [] }
}

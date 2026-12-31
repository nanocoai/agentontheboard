// SPDX-License-Identifier: Apache-2.0
// How everybody looks. The feed says it for each person and agent (person.avatar):
//   cast   'default:bot-mint', one of the six, or '<pack>:<id>', a character of a pack (looks/cast.js)
//   look   { body, paint, trim, face, ink, eyes, … }   their own colours and eyes on one of the six, or on that character
// The office opens before the characters are there: until one has arrived, one of the six stands in for it.
//   looks.style(person)    the own colours as numbers for the shaders, or null; the same object as long as nothing changes
//   looks.begin()          the first picture stands: now the characters may come, one's own first
//   looks.portrait(person) their small pictures for the panels, or null: then those of the six fit (screens/face.js asks)
//   looks.try(id, look)    my own robot shows how this person (me, or an agent of mine) would look; try(null): as it was (screens/looks-design.js)
//   looks.model(file)      a 3D model of one's own, to try on → { model (for a look), base (what was found in it) }; throws a sentence
//   looks.make(person, { kit })   a robot that looks like this person: for a place outside of the crowd (a room, a card). kit: that of another
//                          world with a light of its own; without it: the office's. looks.free(robot) when it is no longer needed
// Where the bytes of a character come from: link.character(id), or a pack of the office that has a build for the web (its url + <id>.bin).
import * as T from 'three/webgpu'
import { again } from '../engine/load.js'
import { CAST } from '../office/crowd.js'
import { shape } from '../office/fit.js'
import { castOf } from '../office/staff.js'
import { EYES, dyes } from '../engine/robots.js'
import { isColour, readable } from './colours.js'
import { PAINTS, PART, linear, ownId } from './parts.js'
const MOST = 1023, rest = s => new Promise(r => setTimeout(r, s * 1000)), four = hex => isColour(hex) ? new T.Vector4(...linear(hex), 1) : null
const PLATE = Object.fromEntries(Object.entries(PAINTS).map(([id, all]) => [id, Object.keys(all).find(c => all[c][0] === PART.plate)]))
export class Looks {
  constructor(stage) { this.stage = stage; this.styles = new Map(); this.came = new Set(); this.on = false }
  /** Does this office show own 'logos', own 'models'? An admin can switch either off. */
  shows(what) { return this.stage.link?.feed?.office?.looks?.[what] !== false }
  /** The colours and eyes of a person's look. Nobody has more than one object for the same: with `===` one sees whether something changed. */
  style(person) {
    let l = person?.avatar?.look; if (!l) return null; const body = CAST[castOf(person, CAST)]; const { own, ground } = this.stage.kit.models[body] ?? {}; if (own) l = { ...(ground && { ink: '#1d2433', face: ground }), eyes: l.eyes } /* (its colours are its own; the eyes stand out from whatever is under them) */; const eyes = EYES[l.eyes] ? l.eyes : '', plate = isColour(l.face) ? l.face : PLATE[body] ?? '#f2f6ff'
    // (whatever was picked: the eyes stand out from the face)
    const ink = isColour(l.ink) || isColour(l.face) ? readable(isColour(l.ink) ? l.ink : '#1d2433', plate) : null, logo = l.logo && this.shows('logos') ? this.logo(l.logo) : null, at = ['chest', 'back', 'head'].includes(l.logo_at) ? l.logo_at : 'chest', all = [...[l.paint, l.trim, l.face].map(c => isColour(c) ? c.toLowerCase() : null), ink, eyes, logo && `${l.logo} ${at}`]; if (!all.some(Boolean)) return null; const key = all.join(); let s = this.styles.get(key); if (s) return s
    const inked = four(ink), stuck = logo && { id: l.logo, at, cell: logo.cell, get picture() { return logo.picture }, shape: model => this.pen.near(model, at) }; s = { key, row: this.styles.size < MOST ? this.styles.size + 1 : 0, shell: four(l.paint), trim: four(l.trim), plateDye: four(l.face), inked, ink: inked && new T.Vector3(inked.x, inked.y, inked.z), eyes, built: eyes ? () => EYES[eyes] : null, logo: stuck }; this.styles.set(key, s); this.write(s); return s
  }
  write(s) { const { crowd } = this.stage.people ?? {}; if (crowd?.styles && s.row) crowd.style(s.row, { shell: s.shell, trim: s.trim, plate: s.plateDye, ink: s.inked, face: s.eyes ? crowd.faces.of(`eyes ${s.eyes}`, EYES[s.eyes], dyes({ ink: '#1d2433', lip: '#5a1d2a', tongue: '#ee7a8a' })) + 1 : 0, logo: s.logo?.cell ?? 0 }) }
  /** The sticker of a logo, or null as long as it has not come (then everybody who has it is painted once more). */
  logo(id) { if (this.stickers) return this.stickers.of(id); this.printing().catch(() => {}); return null }
  printing() {
    return this.pens ??= import('./logo.js').then(pen => {
      const { crowd } = this.stage.people; this.pen = pen; this.stickers = new pen.Stickers(id => this.stage.link.file(id), () => this.again()); crowd.sheet = this.stickers.sheet; crowd.sticks = (mesh, model, at, fine) => { const body = model.bones.findIndex(b => b.name === 'body'), R = model.rest[body]; return pen.far(mesh, body, at, model.f && pen.box(model.f.attributes.position.array).map(p => p.map((v, k) => v + R[k])), fine) }; this.again(); return pen
    }).catch(e => { this.pens = null; console.warn('looks: no logos:', e.message); throw e })
  }
  /** A picture (a file), or a few letters, as a logo that only this page has yet → its name for a look. keep: sends it to the office → its name for everybody */
  async sticker(from, colours) { const pen = await this.printing(), square = typeof from === 'string' ? pen.letters(from, colours) : pen.compose(await pen.seen(from, true)), id = `local:${this.made = (this.made ?? 0) + 1}`; this.stickers.add(id, square); return id }
  /** What of a text fits on a logo: two letters or one emoji. */
  async short(text) { return (await this.printing()).initials(text) }
  /** How it looks, for a panel: the address of a square picture, or null as long as it has not come. */
  print(id) { return id ? this.logo(id)?.url ?? null : null }
  unstick(id) { if (id?.startsWith('local:m')) this.own?.forget(id); else if (id?.startsWith('local:')) this.stickers?.drop(id) }
  /** Before the mirror: so that one sees the 'back', or the 'front', or, with nothing, as it likes. */
  turns(side = null) { const { market } = this.stage; if (market && side !== (this.side ?? null)) { this.side = side; market.spin = side === 'back' ? 2.7 : 0; market.held = side ? 1e6 : 0 } }
  // ---- a 3D model of one's own (own.js comes with the first one)
  owns() { return this.own_ ??= import('./own.js').then(m => this.own = new m.Own(this)).catch(e => { this.own_ = null; throw e }) }
  async model(file) { const { id, base } = await (await this.owns()).take(file); return { model: { file: id, tall: Math.round(base.tall * 100) / 100, turn: 0, lift: 0, face: null }, base } }
  /** Its body, when it is there; the first who asks sends for it. Then everybody is looked at once more */
  wear(model) { const id = ownId(model); if (this.stage.kit.models[id]) return id; if (this.fetching?.has(id)) return null; (this.fetching ??= new Set()).add(id); this.owns().then(o => o.wear(model)).then(ok => { if (ok) { if (this.trial) this.mine(); else this.again() } }, e => console.warn('looks: no 3D model:', e.message)).finally(() => this.fetching.delete(id)); return null }
  async keep(id) { if (!id?.startsWith('local:')) return id; if (id.startsWith('local:m')) return (await this.owns()).keep(id); const { square } = this.stickers.of(id), print = type => new Promise(ok => square.toBlob(ok, type, 0.9)); let blob = await print('image/webp'); if (blob?.type !== 'image/webp') blob = await print('image/png'); const { id: name } = await this.stage.link.upload(blob, blob.type); this.stickers.add(name, square); return name }
  // something came that people wear: everybody is looked at once more, a moment later for all that came together
  again() { clearTimeout(this.soon); this.soon = setTimeout(() => { this.stage.people?.staff?.sync(); this.mine(); this.portraits?.told() }, 60) }
  /** The crowd is there now: it gets the colours that it does not know yet. */
  tell() { for (const s of this.styles.values()) this.write(s) }
  /** What makes somebody look unlike the six robots as they come, in one line; '' if nothing does. */
  key(person) { const id = CAST[castOf(person, CAST)], style = this.style(person), suit = this.suit(person); return this.stage.kit.models[id]?.pack || style || suit ? `${id} ${style?.key ?? ''}${suit ? ` in ${suit.key}` : ''}` : '' }
  /** The clothes that somebody wears over the whole body, as the tailor calls them (office/outfits.js); null: none, or a body that nobody sews for */
  suit(person) { const { outfit: what, hat } = person?.avatar?.worn ?? {}; if (!what) return null; const n = castOf(person, CAST), id = CAST[n], bare = !!hat; return n < 6 || this.stage.kit.models[id]?.dress ? { what, id, bare, key: `${what} ${id}${bare ? ' bare' : ''}` } : null }
  portrait(person) { return this.portraits?.of(person) ?? null }
  make(person, { kit = this.stage.kit } = {}) { const id = CAST[castOf(person, CAST)], model = this.stage.kit.models[id]; if (!kit.models[id]) kit.models[id] = { ...model, material: kit.plain }; return kit.make(id).paint(this.style(person)) }
  free(robot) { const { all } = robot.kit, i = all.indexOf(robot); robot.group.removeFromParent(); robot.mesh.skeleton.dispose(); if (i >= 0) all.splice(i, 1) }
  // ---- my own robot: as the feed says it, or as I try it on
  mine() {
    const { people, link, kit } = this.stage, { mine, me } = people, person = this.trial ?? (link?.me && link.person(link.me)); if (!mine || !person) return; if (this.on && person.avatar?.look?.model && this.shows('models')) this.wear(person.avatar.look.model); const cast = castOf(person, CAST), style = this.style(person); if (!kit.models[CAST[cast]]) return
    if (style !== (mine.style ?? null)) { mine.style = style; if (cast === mine.cast) me.robot.paint(style) } if (cast !== mine.cast) people.recast(mine, cast)
    // (while one tries sizes there is a new body for each: the last one goes)
    const now = kit.models[CAST[cast]]?.own ? CAST[cast] : null; if (this.tried && this.tried !== now && !link.feed.people.some(p => ownId(p.avatar?.look?.model) === this.tried)) this.own?.drop(this.tried); this.tried = this.trial ? now : null
  }
  try(id, look = null, happy = false) { const { link, market, people } = this.stage, p = id ? link.person(id) : null; this.trial = p && { ...p, avatar: { ...p.avatar, look } }; this.mine(); if (!p) this.turns(); if (happy && p) { if (market?.here && market.shows) market.shows('look'); else people.me.robot.feel('joy', 3) } }
  // ---- characters
  async begin() { this.on = true; const { office } = this.stage; if (office) office.look = (...a) => this.try(...a); const { Portraits } = await again(() => import('./portrait.js')); this.portraits = new Portraits(this); this.portraits.told = () => this.stage.office?.screens?.soon?.(); this.portraits.told(); return this.changed() }
  // from whom one gets it
  async bytes(id) {
    const { link } = this.stage; if (link.character) return link.character(id); const [pack, name] = id.split(':'), web = link.feed.office?.packs?.find(p => p.id === pack)?.builds?.web; if (!web?.url || !/^[\w-]+$/.test(name)) return null
    const r = await fetch(new URL(`${name}.bin`, new URL(web.url, link.origin ?? location.href))); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null
  }
  /** The feed changed: which characters are still missing? One after the other, one's own first, with a rest between them: the picture must not stop. */
  async changed() {
    const { link } = this.stage; if (!this.on || !link) return; this.mine(); if (this.busy) return; this.busy = true
    try { for (;;) {
      const { feed, me } = link, want = [...feed.people].sort((a, b) => (b.id === me) - (a.id === me)).map(p => String(p.avatar?.cast ?? '')).find(c => c.includes(':') && !c.startsWith('default:') && !this.came.has(c)); if (!want) break
      this.came.add(want); try { const raw = await this.bytes(want); if (raw) await this.bring(want, raw) } catch (e) { console.warn(`looks: ${want} did not come:`, e.message) } await rest(0.05)
    } } finally { this.busy = false }
    this.models()
  }
  /** The 3D models of everybody, one after the other: mine and those of my agents first, then those of my floor. There is room for so many; those whom nobody wears any more go. */
  async models() {
    const { link, people, kit } = this.stage, { feed, me } = link; if (this.modelling) return; const near = p => p.id === me ? 0 : p.owner === me ? 1 : people.staff?.by.get(p.id)?.floor === people.me?.floor ? 2 : 3, all = (this.shows('models') ? feed.people : []).filter(p => p.avatar?.look?.model).sort((a, b) => near(a) - near(b)), had = this.own; if (!all.length && !had) return; this.modelling = true
    try { const own = await this.owns(), { ROOM } = await import('./own.js'), want = new Map(all.map(p => [ownId(p.avatar.look.model), p.avatar.look.model])), list = [...want].slice(0, ROOM.models), keep = new Set([...list.map(([id]) => id), this.trial?.avatar?.look?.model && ownId(this.trial.avatar.look.model)]); if (!this.trial) for (const id of Object.keys(kit.models)) if (kit.models[id].own && !keep.has(id)) { const [, file] = id.split(' '); own.drop(id, [...keep].some(k => k && k.split(' ')[1] === file) ? null : file) }
      for (const [id, model] of list) { if (kit.models[id]) continue; if (own.size > ROOM.bytes) { console.warn('looks: no room for more 3D models'); break } if (await own.wear(model)) { await rest(0.03); people.crowd.ready(id); this.again() } await rest(0.05) }
    } catch (e) { console.warn('looks: no 3D models:', e.message) } finally { this.modelling = false }
  }
  async bring(id, raw) {
    const { kit, people, link } = this.stage, { adopt } = await import('./cast.js'), model = await adopt(raw); await rest(0.03); kit.models[id] = { ...model, material: kit.plain, dress: link?.dress?.(id) }; shape(id, model.fit); people.crowd.join(id); await rest(0.03)
    // whoever was waiting for it changes over
    people.staff?.sync(); this.mine(); this.portraits?.told()
  }
}

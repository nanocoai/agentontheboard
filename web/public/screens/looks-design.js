// SPDX-License-Identifier: Apache-2.0
// The designer: how I look, or an AI agent of mine. It stands before one, large, and changes at once; nobody else sees it before "Save".
// It comes when somebody opens it (looks-door.js). Tabs: colours (body, colours, eyes), logo, model, clothes (the outfits of the shop).
//   screens.show('design', { id, tab })
import { h, icon, move } from './dom.js'
import { castOf } from './face.js'
import { Panel } from './panel.js'
import { coloursOf, eyes, robot, swatch, where } from './looks-draw.js'
import { BODIES, BODY, EYE, PAIRS, dice, pairOf } from '../looks/schemes.js'
import * as shop from './shop.js'
import { takes as allowed } from './looks-door.js'
import { isModel, isPicture, model, refuse } from './looks-model.js'
import { readable } from '../looks/colours.js'
const FREE = [['paint', 'Shell'], ['trim', 'Details'], ['face', 'Face'], ['ink', 'Eyes']], FIELDS = ['body', 'paint', 'trim', 'face', 'ink', 'eyes', 'logo', 'logo_at', 'model']
const PLACES = { chest: 'Chest', back: 'Back', head: 'Head' }, EMOJI = [['🐛', 'Bug'], ['🦆', 'Rubber duck'], ['🔥', 'Fire'], ['🧯', 'Fire extinguisher'], ['👾', 'Little monster'], ['🧠', 'Brain'], ['☕', 'Coffee'], ['💾', 'Floppy disk']]
const kept = new Map() // person → what was not saved
// only what a look has, always in the same order: so two of them can be compared
export const tidy = l => { const o = {}; for (const k of FIELDS) if (l?.[k] !== undefined && l[k] !== null) o[k] = k === 'model' ? { file: l[k].file, tall: l[k].tall, turn: l[k].turn ?? 0, lift: l[k].lift ?? 0, face: l[k].face ?? null } : l[k]; return o }
export class Design extends Panel {
  sign = 'brush'; tab = 'colours'; look = 'design'
  constructor(s, data) { super(s, data); this.id ??= this.link.me; this.draft = kept.get(this.id) ?? this.now; if (data.tab) this.tab = data.tab; this.file = data.file ?? null }
  get key() { return `design ${this.id}` } get p() { return this.folk.of(this.id) } get me() { return this.id === this.link.me }
  get title() { return this.me ? 'My look' : this.p?.name ?? 'A look' } get sub() { return this.me ? null : 'How your agent looks' }
  // a character of a pack stays who it is: it only takes other colours
  get character() { const [pack, id] = String(this.p?.avatar?.cast ?? '').split(':'); return !!id && pack !== 'default' && !BODIES.includes(id) }
  /** How it looks for everybody right now. */
  get now() { const l = tidy(this.p?.avatar?.look); return this.character ? l : { body: castOf(this.p), ...l } }
  get changed() { return JSON.stringify(tidy(this.draft)) !== JSON.stringify(tidy(this.now)) }
  /** Whoever makes and keeps logos (looks/looks.js), where there is a picture of the office. */
  get looks() { return this.office.stage?.looks ?? null }
  tabs() { const l = [{ id: 'colours', name: this.character ? 'Colours' : 'Robot' }, this.looks && this.can.logos && { id: 'logo', name: 'Logo' }, this.looks && this.can.models && { id: 'model', name: 'Model' }, this.me && shop.clothes && { id: 'clothes', name: 'Clothes' }].filter(Boolean); return l.length > 1 ? l : null }
  /** What this office takes: { logos, models } */
  get can() { return allowed(this.link) }
  again({ tab, file } = {}) { if (tab) this.tab = tab; if (file) this.takes(file) } open() { this.tries(); this.shown(); if (this.file) { const { file } = this; this.file = null; this.takes(file) } } focus() { return null }
  // whoever leaves without saving loses nothing: the draft stays until the page is closed, and a line says where it is
  close() { this.office.look?.(null); if (!this.changed) return void kept.delete(this.id); const had = kept.has(this.id); kept.set(this.id, this.draft); if (!had) this.s.toast({ icon: 'brush', raw: true, long: 9000, text: this.me ? 'Your new look is not saved yet. It waits here.' : `The new look of ${this.p.name} is not saved yet. It waits here.`, show: ['design', { id: this.id }, { root: true }] }) }
  turned() { this.tries(); this.shown() }
  // the side with the logo is in front while one looks for its place
  shown() { this.looks?.turns(this.tab !== 'logo' ? null : this.draft.logo && this.draft.logo_at === 'back' ? 'back' : 'front') }
  /** The robot in the picture takes on what one has chosen so far. */
  tries(happy = false) { this.office.look?.(this.id, tidy(this.draft), happy) }
  set(part, sound = 'tick') { this.draft = { ...this.draft, ...part }; if (sound) this.s.sound(sound); this.tries(); this.soon() }
  draw() { if (!this.p) return [h('p.empty', 'This one is not in the office any more.')]; return this[this.tab]?.() ?? this.colours() }
  // ---- body, colours, eyes
  colours() {
    const { draft: d } = this, body = d.body ?? 'bot-mint', pair = pairOf({ ...coloursOf(body, d), ...d }), one = (group, on, name, art, go) => h('button', { key: `${group} ${name}`, class: `opt ${group}-opt ${on ? 'on' : ''}`, role: 'radio', 'aria-checked': String(!!on), 'aria-label': name, title: name, onclick: go }, art), many = (name, cls, l) => h('div', { class: `opts ${cls}`, role: 'radiogroup', 'aria-label': name }, l), c = coloursOf(body, d)
    return [
      !this.character && h('section.block', { key: 'body' }, h('h4', 'Body'), many('Body', 'bodies', BODIES.map(b => one('body', b === body, BODY[b], robot(b, d, d.eyes), () => this.set({ body: b, model: null }))))),
      h('section.block', { key: 'pairs' }, h('h4', 'Colours', pair && h('span.sum', pair.name)), many('Colours', 'pairs', PAIRS.map(({ name, ...p }) => one('pair', pair?.name === name, name, swatch(p), () => this.set(this.character ? { paint: p.paint } : p)))),
        h('div.free', FREE.filter(([k]) => !this.character || k === 'paint').map(([k, name]) => h('label.well', { key: k, style: { '--c': c[k] } }, h('input', { type: 'color', value: c[k], 'aria-label': `${name}: a colour of my own`, oninput: e => this.set({ [k]: e.target.value }, null) }), h('i'), h('span', name))))),
      !this.character && h('section.block', { key: 'eyes' }, h('h4', 'Eyes'), many('Eyes', 'eyes-of', Object.entries(EYE).map(([k, name]) => h('button', { key: k, class: `opt eye-opt ${(d.eyes ?? 'oval') === k ? 'on' : ''}`, role: 'radio', 'aria-checked': String((d.eyes ?? 'oval') === k), style: { '--plate': c.face }, onclick: () => this.set({ eyes: k }) }, eyes(k, body, d), h('span', name)))))
    ]
  }
  // ---- a logo: a picture, a letter or two, an emoji. It is a round sticker on the robot
  logo() {
    const { draft: d, looks, s } = this, url = looks?.print(d.logo), at = d.logo_at ?? 'chest', c = coloursOf(d.body ?? 'bot-mint', d), type = text => this.sticks(text, { ground: c.face, ink: readable(c.ink, c.face) })
    return [
      h('section.block', { key: 'logo' }, h('div.stick-row', h('label.stick', { class: url ? 'on' : '', style: { '--rim-of': c.paint } }, h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/avif', 'aria-label': 'Choose a picture', onchange: e => { const [f] = e.target.files; e.target.value = ''; if (f) this.takes(f) } }), url ? h('img', { src: url, alt: 'Your logo', draggable: 'false' }) : icon('plus')), h('div.main', h('b', url ? 'Your logo' : 'Put your logo on it'), h('small', 'Tap the circle, or drop a picture anywhere on the page. It is cut round for you.'), d.logo && h('button.text-btn', { key: 'off', onclick: () => { this.sticks(null) } }, icon('close'), 'Take it off')))),
      h('section.block', { key: 'type' }, h('h4', 'Or type it'), h('div.typed', h('input.text', { type: 'text', maxlength: 14, placeholder: 'JS', 'aria-label': 'One or two letters, or an emoji', autocomplete: 'off', spellcheck: 'false', value: this.typed ?? '', oninput: e => { this.typed = e.target.value; type(this.typed) } }), h('div.emoji', { role: 'group', 'aria-label': 'Emoji' }, EMOJI.map(([e, name]) => h('button', { key: e, 'aria-label': name, title: name, onclick: () => { this.typed = ''; type(e) } }, e))))),
      d.logo && h('section.block', { key: 'where' }, h('h4', 'Where'), h('div.opts.places', { role: 'radiogroup', 'aria-label': 'Where' }, Object.entries(PLACES).map(([k, name]) => h('button', { key: k, class: `opt place ${k === at ? 'on' : ''}`, role: 'radio', 'aria-checked': String(k === at), onclick: () => { this.set({ logo_at: k }); this.shown() } }, where(k, d.body ?? 'bot-mint', d), h('span', name)))), this.me && this.office.worn?.().outfit && h('p.hint', { key: 'hint' }, 'Your outfit covers the logo. Take it off to see it.'))
    ]
  }
  // from: a picture (a file), some letters, or null: none. Only this page has it until "Save"
  async sticks(from, colours) {
    const { looks } = this, turn = this.turn = (this.turn ?? 0) + 1; let id = null; if (typeof from === 'string') { from = await looks.short(from); if (!from) from = null } if (from) try { id = await looks.sticker(from, colours) } catch (e) { if (turn === this.turn) { this.error = e.plain ?? 'That is not a picture this browser can read. PNG, JPG, WebP and SVG work.'; this.s.sound('error'); this.soon() } return }
    if (turn !== this.turn) return looks.unstick(id); const { logo: old } = this.draft; this.error = ''; this.set({ logo: id, logo_at: id ? this.draft.logo_at ?? 'chest' : null }, id ? 'wear' : 'tick'); looks.unstick(old); this.shown(); if (id && typeof from !== 'string') this.tries(true)
  }
  /** A file that somebody dropped on the page or chose: a picture is a logo, a 3D model is a body. */
  takes(file) { if (!this.looks) return; this.error = ''; const { can } = this; if (can.logos && isPicture(file)) { this.tab = 'logo'; this.typed = ''; return this.sticks(file) } if (can.models && isModel(file)) { this.tab = 'model'; return this.bodies(file) } this.tab = isPicture(file) ? this.tab : can.models ? 'model' : this.tab; this.error = refuse(file, can); this.s.sound('error'); this.soon() }
  // ---- a 3D model (looks-model.js)
  model() { return model(this) }
  async bodies(file) {
    const turn = this.turning = (this.turning ?? 0) + 1; this.busy = true; this.soon(); this.shown(); let got = null; try { got = await this.looks.model(file) } catch (e) { if (turn === this.turning) { this.error = e.message; this.s.sound('error') } } if (turn !== this.turning) return got && this.looks.unstick(got.model.file); this.busy = false; if (!got) return this.soon()
    const { model: old } = this.draft; this.called = file.name.replace(/\.[a-z0-9]+$/i, ''); this.set({ model: got.model }, 'wear'); this.tries(true); if (old) this.looks.unstick(old.file)
  }
  clothes() { return shop.clothes?.(this, this.id) ?? this.colours() }
  // ---- at the foot: the dice, and Save
  foot() {
    const { s, link } = this; if (this.tab === 'clothes') return null; const { changed } = this, own = !!this.p?.avatar?.look
    return [this.error && h('p.error', { key: 'error', role: 'alert' }, this.error), h('div.acts', { key: 'acts' }, !this.character && h('button.btn.dark.dice', { key: 'dice', 'aria-label': 'Surprise me', title: 'Surprise me', onclick: e => { const { logo, logo_at } = this.draft; this.draft = { ...dice(), ...(logo && { logo, logo_at }) }; s.sound('tap'); move(e.currentTarget.querySelector('.ic'), [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { ms: 520 }); this.tries(true); this.soon() } }, icon('dice')),
      h('button.btn.wide.save', { key: 'save', 'aria-disabled': changed ? null : 'true', onclick: e => changed && this.save(e.currentTarget) }, icon('check'), changed ? 'Save' : 'Saved')),
      own && !changed && h('button.text-btn', { key: 'back', onclick: e => this.save(e.currentTarget, null) }, icon('redo'), 'Back to how it came')]
  }
  // The office answers before the feed tells everybody. One waits for that too: else one stands there in the old look for a moment, and the draft with it
  heard(was, late = 2500) { const { link, id } = this, same = () => JSON.stringify(tidy(link.person(id)?.avatar?.look)) === was; return !same() || new Promise(ok => { const end = yes => { clearTimeout(t); off(); ok(yes) }, off = link.on('feed', () => same() || end(true)), t = setTimeout(end, late, false) }) }
  async save(b, look = tidy(this.draft)) {
    const { s, link, id } = this, was = JSON.stringify(tidy(link.person(id)?.avatar?.look)); let heard = true; this.error = ''; const r = await s.ask_(`look ${id}`, b, async () => { if (look?.logo) look = { ...look, logo: await this.looks.keep(look.logo) }; if (look?.model) look = { ...look, model: { ...look.model, file: await this.looks.keep(look.model.file) } }; const said = await link.act('look', { ...(id !== link.me && { person: id }), look }); if (said?.ok !== false) heard = await this.heard(was); return said }, { no: e => { this.error = e.message; this.soon() } }); if (!r.ok) return
    s.sound('stamp'); kept.delete(id); this.draft = heard ? this.now : look ?? this.now; if (look) this.tries(true); else this.office.look?.(null); this.soon()
  }
}

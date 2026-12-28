// SPDX-License-Identifier: Apache-2.0
// Stands in for the world while one works on the screens alone (web/tools/screens.html): the same questions and answers as
// class Office in office/office.js (web/DESIGN.md, "The office for the screens"), on the real line to a real office. What
// one buys, says and asks is real; only the walking about is made up. It is served from tools/, beside public/, by tools/serve.mjs.
import { Link } from './link/link.js'
import { Waits } from './link/waits.js'
import { DAY } from './screens/words.js'
class Ears { ears = new Map(); on(n, f) { let l = this.ears.get(n); if (!l) this.ears.set(n, l = new Set()); l.add(f); return () => l.delete(f) } tell(n, w) { for (const f of [...this.ears.get(n) ?? []]) f(w) } }

export class StandIn extends Ears {
  static async open({ as, base } = {}) { const link = new Link({ as, base }); await link.open(); const s = new StandIn(link); await s.pictures().catch(() => {}); return s }
  // the pictures of the things, as class Items of the world gives them
  async pictures() { const at = p => new URL(`./assets/items/${p}`, import.meta.url).href, { items } = await (await fetch(at('items.json'))).json(), find = id => { const n = String(id).split(':').pop(); return items[n] ? n : items[`upgrade-${n}`] ? `upgrade-${n}` : 'present' }; this.items = { icon: id => at(`pics/${find(id)}.webp`), card: id => at(`pics/${items[find(id)]?.card ?? 'card-01'}-big.webp`) } }
  constructor(link) {
    super(); this.link = link; this.trying = null; this.here = null; this.where = { floor: 2, name: 'Deep Work Bay' }; this.said = []
    if (!link.feed.flight || new URLSearchParams(location.search).get('flight') === 'fake') this.pretend()
    this.waits = new Waits(link, { every: 30_000 }).start()
  }
  get me() { return this.link.me }
  // a made-up flight on top of the real points: for a server that knows no flights, and to look at every part of one without
  // pressing the real button of the office
  pretend() {
    const { link } = this, put = () => this.tank(); this.fake = { number: 4, goal: 480, ready: false, since: new Date(link.now - 5 * DAY).toISOString(), next: null, flown: [3, 2, 1].map((n, i) => ({ id: `f${n}`, number: n, at: new Date(link.now - (6 + i * 8) * DAY).toISOString(), by: ['ben', 'ada', 'cleo'][i], crew: [['ada', 'ben', 'cleo', 'dora', 'finn', 'ada-bot'], ['ada', 'cleo', 'eve'], ['ben', 'cleo']][i].filter(p => link.person(p)), fuel: [460, 310, 120][i] })) }
    link.on('feed', n => { put(); n.add('flight') }); put(); link.tell('feed', new Set(['flight']))
  }
  // a flight made of the real points, while the server does not know flights yet
  tank(add = 0) {
    const { fake, link } = this; if (!fake) return; const by = {}; for (const [id, s] of Object.entries(link.feed.scores ?? {})) for (const r of s.history ?? []) if (r.xp > 0 && Date.parse(r.at) > Date.parse(fake.since)) by[id] = (by[id] ?? 0) + r.xp; this.more = (this.more ?? 0) + add; if (this.more) by[link.me] = (by[link.me] ?? 0) + this.more
    fake.by = by; const sum = Object.values(by).reduce((a, b) => a + b, 0); if (!fake.next && !this.more) fake.goal = Math.max(480, Math.ceil(sum / 0.68 / 10) * 10); fake.fuel = Math.min(fake.goal, sum); fake.ready = fake.fuel >= fake.goal; link.feed.flight = { ...fake }; link.feed.office.features.flight = true; link.feed.office.rules.flight ??= { min: 40, max: 5000, countdown_seconds: 12, gift: 15 }
  }
  fill(litres = 9999) { this.tank(litres); this.link.tell('feed', new Set(['flight'])); this.tell('flight', this.flight) }
  // the same as together.js says it; `up` is the moment the made-up flight left
  get flight() { const f = this.link.feed?.flight, now = this.link.now; if (!f) return null; const left = f.next ? (Date.parse(f.next.at) - now) / 1000 : 0, phase = this.play ?? (f.next && left > 3 ? 'countdown' : f.ready ? 'ready' : 'filling'); return { phase, left: phase === 'space' ? 251 : phase === 'join' ? 204 : Math.max(0, Math.ceil(left)), fuel: f.fuel, goal: f.goal, number: f.next?.number ?? f.number, by: f.next?.by ?? null, crew: f.flown?.[0]?.crew ?? [], place: null } }
  // ---- where one goes
  go(to) { this.said.push(['go', to]); const name = typeof to === 'string' ? { lobby: 'Lobby', market: 'Market', desk: 'My desk', roof: 'Roof Garden' }[to] ?? to : to?.person ? `With ${this.link.person(to.person)?.name}` : to?.shop ?? `Floor ${(to?.floor ?? 0) + 1}`; this.where = { floor: to === 'lobby' ? 0 : to === 'market' || to?.shop ? 1 : to?.floor ?? 2, name, shop: to?.shop }; this.tell('where', this.where); this.stand(to?.person ? { kind: 'person', id: to.person } : to === 'desk' ? { kind: 'sit', id: 'desk', say: 'Sit down at your desk', act: () => { this.stand(null); this.tell('seated', true) } } : null) }
  // stand in front of something: { kind, id }
  stand(n) { this.here = n && { say: '', ...n }; this.tell('near', this.here) }
  use(n = this.here) { if (n?.act) n.act(n); else if (n) this.tell('use', n) }
  spot(n) { return n ? { x: innerWidth * (n.x ?? 0.44), y: innerHeight * (n.y ?? 0.46), near: 1 } : null }
  // things are given whole, as they stand in the catalogue
  try(item) { this.trying = item; this.link.shopping(!!item, item?.id); this.tell('trying', item) }
  buy(item) { return this.link.act('buy', { item: item.id }) }
  wear(item, on = true) { return on ? this.link.act('wear', { item: item.id }) : this.link.act('unwear', { slot: item.slot }) }
  show(item, on = true) { return this.link.act(on ? 'show' : 'hide', { item: item.id }) }
  donate(upgrade, coins) { return this.link.act('donate', { upgrade: upgrade.id ?? upgrade, coins }) }
  card(card) { return this.link.act('buy_collectible', { card: card.id ?? card }) }
  answer(id, choice, text) { return this.waits.answer(id, choice, text) }
  hello(person, coins) { return this.link.act('hello', { person, coins }) }
  wave(person) { this.said.push(['wave', person]) }
  clap(person) { return this.link.act('clap', person ? { person } : {}) }
  smack(person) { this.said.push(['smack', person]); this.tell('toast', { icon: 'smack', text: 'Bonk! A rubber chicken says hello.', who: person }); return Promise.resolve({ ok: true }) }
  // the whole flight in short: 12 seconds of countdown, a film of 4, then up there until one presses again
  async press() {
    const { fake, link } = this, say = () => { this.tell('flight', this.flight); link.tell('feed', new Set(['flight'])) }; if (!fake) return this.link.act('launch'); if (this.play === 'space') { this.play = 'film'; say(); setTimeout(() => { this.play = null; say() }, 2500); return { ok: true } }
    if (!fake.ready || fake.next) return { ok: false, error: { code: 'invalid', message: 'The tank is not full yet.' } }; const soon = this.hurry ?? 12_000
    fake.next = { id: 'f' + fake.number, number: fake.number, at: new Date(link.now + soon).toISOString(), by: link.me }; this.tank(); const tick = setInterval(() => this.tell('flight', this.flight), 1000); say(); link.tell('event', { id: 'launch' + fake.number, kind: 'launched', at: new Date(link.now).toISOString(), actor: link.me, data: { number: fake.number }, text: 'pressed the red button' }); setTimeout(() => { this.play = 'film'; say() }, soon - 3000)
    setTimeout(() => { fake.flown.unshift({ id: fake.next.id, number: fake.number, at: fake.next.at, by: fake.next.by, crew: ['ada', 'ben', 'cleo', 'eve', link.me].filter((p, i, l) => link.person(p) && l.indexOf(p) === i), fuel: fake.goal }); Object.assign(fake, { number: fake.number + 1, next: null, goal: 520, since: new Date(link.now).toISOString() }); this.more = 0; this.tank(); this.play = 'space'; clearInterval(tick); say() }, soon + 1000); return { ok: true }
  }
  film(on) { this.said.push(['film', on]) }
}

// SPDX-License-Identifier: Apache-2.0
// The tower of one office, worked out from its feed: the lobby, the market, and above them the floors of the teams. The same
// people always give the same tower, on every screen, so that a place on a floor means the same for everybody. Who joins later
// never moves somebody else: people take their seats in the order in which they came.
//   planOf(feed) → { floors, seats: Map(person id → { f, r, i }), sign, people }
// floors are as in plan.js (rooms around the open middle), with `kind`: 'lobby' | 'market' | 'team', and `wings`.
// Nothing in here draws or needs a page.
import { KINDS, bridgeAt } from './plan.js'
const { ceil, floor, max, min, abs } = Math
export const LOBBY = 0, MARKET = 1, FIRST = 2, DESKS = 7
// a number from a text, the same everywhere
export const hash = (s, seed = 7) => { let h = 2166136261 ^ seed; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0 }
export const chance = (s, seed) => hash(s, seed) / 4294967296
// what a kind of room is called on the sign when it stands alone, and what stands there while a kind is not built yet
const SAY = { kitchen: 'Kitchen', library: 'Library', garden: 'Winter Garden', play: 'Play Hall', theatre: 'Theatre', meet: 'Meeting Room', server: 'Server Room', studio: 'Sound Studio', nap: 'Nap Room', lab: 'Robot Lab', podium: 'Podium', bigboard: 'The Board', patchwall: 'Flights', hats: 'Hattery', wings: 'Wings & Capes', petshop: 'Pet Meadow', depot: 'Desk Depot', smackbar: 'Smack Bar', workshop: 'Workshop', gallery: 'Card Gallery', scoredesk: 'Score Desk' }
const ELSE = { podium: 'theatre', bigboard: 'library', patchwall: 'studio', hats: 'play', wings: 'theatre', petshop: 'garden', depot: 'library', smackbar: 'lab', workshop: 'lab', gallery: 'studio', scoredesk: 'server' }
const LOBBY_RING = ['podium', 'bigboard', 'kitchen', 'patchwall', 'garden', 'play', 'meet'], MARKET_RING = ['hats', 'scoredesk', 'wings', 'gallery', 'depot', 'workshop', 'smackbar', 'petshop'] // (the meadow lies where the sun falls in)
// the ring of a team's floor for one to four rooms with desks: it starts where one comes out of the slide. Big and small in
// capitals are places that change from floor to floor.
const RINGS = { 1: ['desks', 'kitchen', 'BIG', 'nap', 'BIG', 'BIG', 'SMALL'], 2: ['desks', 'kitchen', 'nap', 'desks', 'BIG', 'meet', 'BIG'], 3: ['desks', 'meet', 'desks', 'kitchen', 'desks', 'nap', 'BIG'], 4: ['desks', 'desks', 'kitchen', 'desks', 'desks', 'meet', 'nap'] }
const BIG = ['garden', 'play', 'library', 'theatre'], SMALL = ['studio', 'lab', 'meet', 'server']
// the seats of a room in the order in which people take them: they spread out, so that their own agents find a chair beside them
const SPREAD = [0, 3, 6, 1, 4, 2, 5]
const real = kind => KINDS[kind] ? kind : ELSE[kind] ?? 'meet'
function ring(f, kinds, seed, name) {
  const start = (bridgeAt(f) + 6) % 12, rooms = [], big = BIG.map((k, i) => [chance(seed + k, 3), k, i]).sort((a, b) => a[0] - b[0]).map(q => q[1]), small = SMALL.map(k => [chance(seed + k, 5), k]).sort((a, b) => a[0] - b[0]).map(q => q[1]); let at = 0
  for (const want of kinds) { const say = want === 'BIG' ? big.shift() : want === 'SMALL' ? small.shift() : want, kind = real(say), { size, hues } = KINDS[kind], n = rooms.length; rooms.push({ kind, shop: say, name: name?.(say, n) ?? SAY[say] ?? KINDS[kind].say, from: (start + at) % 12, size, people: 0, hue: hues[hash(seed + n, 11) % hues.length], seed: hash(seed + n, 13) % 65536 }); at += size }
  // (while a small kind stands in for a big one, or the other way round, the ring is made to fit)
  while (at < 12) { const kind = 'meet'; rooms.push({ kind, shop: kind, name: SAY.meet, from: (start + at) % 12, size: 1, people: 0, hue: KINDS.meet.hues[at % 4], seed: at * 977 }); at++ } while (at > 12) at -= rooms.pop().size
  return rooms
}
export function planOf(feed) {
  const { office } = feed, people = [...feed.people].sort((a, b) => (a.joined_at ?? '') < (b.joined_at ?? '') ? -1 : (a.joined_at ?? '') > (b.joined_at ?? '') ? 1 : a.id < b.id ? -1 : 1), by = new Map(people.map(p => [p.id, p]))
  // ---- the teams: the wings of the office in its own order, then everybody who has none
  const wings = new Map((office.layout?.wings ?? []).map(w => [w.id, { id: w.id, name: w.name, people: [] }])), rest = { id: '', name: '', people: [] }, wingOf = p => wings.get(p.wing) ?? wings.get(by.get(p.owner)?.wing) ?? rest
  for (const p of people) wingOf(p).people.push(p); const teams = [...wings.values(), rest].filter(w => w.people.length); if (rest.people.length) rest.name = teams.length > 1 ? 'Everybody else' : office.name ?? 'The Team'; if (!teams.length) teams.push(Object.assign(rest, { name: office.name ?? 'The Team' }))
  for (const w of teams) w.need = max(1, ceil(w.people.length * 1.15 / DESKS))
  // ---- their floors: big teams have floors of their own, small ones share
  const levels = []; let open = null
  for (const w of teams) {
    if (w.need >= 3) { let n = w.need, k = ceil(n / 4); for (let i = 0; i < k; i++) { const here = ceil(n / (k - i)); n -= here; levels.push({ parts: [[w, here]], of: k > 1 ? i + 1 : 0 }) } continue }
    if (open && open.many + w.need <= 3) { open.parts.push([w, w.need]); open.many += w.need } else levels.push(open = { parts: [[w, w.need]], many: w.need, of: 0 })
  }
  const floors = [
    { kind: 'lobby', name: 'Lobby', hue: 0.09, bridge: bridgeAt(LOBBY), wings: [], rooms: ring(LOBBY, LOBBY_RING, `${office.id} lobby`) },
    { kind: 'market', name: 'Market', hue: 0.92, bridge: bridgeAt(MARKET), wings: [], rooms: ring(MARKET, MARKET_RING, `${office.id} market`) }]
  const rooms = new Map(teams.map(w => [w, []]))
  levels.forEach((l, k) => {
    const f = FIRST + k, names = l.parts.map(([w]) => w.name), list = l.parts.flatMap(([w, n]) => Array(n).fill(w)), title = names.length > 2 ? `${names.slice(0, -1).join(', ')} & ${names.at(-1)}` : names.join(' & '); let d = 0
    const all = ring(f, RINGS[min(4, max(1, list.length))], `${names.join()} ${l.of}`, say => say !== 'desks' ? null : (w => { const many = list.filter(q => q === w).length > 1 || l.of; return `${w.name}${many ? ` ${rooms.get(w).length + list.slice(0, d).filter(q => q === w).length}` : ''}` })(list[d++]))
    let i = 0; all.forEach((r, n) => { if (r.kind === 'desks') { const w = list[i++]; r.wing = w.id; rooms.get(w).push({ f, r: n, taken: Array(DESKS).fill(null), humans: 0 }) } })
    floors.push({ kind: 'team', name: title + (l.of ? ` ${l.of}` : ''), hue: (0.55 + k * 0.137) % 1, bridge: bridgeAt(f), wings: l.parts.map(([w]) => w.id), rooms: all })
  })
  // the desks rooms are numbered from 1 only where a team has more than one
  for (const [w, list] of rooms) list.forEach((q, i) => { floors[q.f].rooms[q.r].name = w.name + (list.length > 1 ? ` ${i + 1}` : '') })
  // ---- the seats
  const seats = new Map(), all = [...rooms.values()].flat(), sit = (p, room, i) => { room.taken[i] = p.id; if (p.kind !== 'agent') room.humans++; seats.set(p.id, { f: room.f, r: room.r, i }); return true }
  const human = p => { const list = rooms.get(wingOf(p)); for (let most = 3; most <= DESKS; most += 2) for (const q of list) if (q.humans < most) { const i = SPREAD.find(i => !q.taken[i]); if (i !== undefined) return sit(p, q, i) } return any(p, list) || any(p, all) }
  const any = (p, list) => { for (const q of list) { const i = SPREAD.find(i => !q.taken[i]); if (i !== undefined) return sit(p, q, i) } return false }
  const agent = p => { const at = seats.get(p.owner), home = at && all.find(q => q.f === at.f && q.r === at.r), free = home?.taken.map((t, i) => t ? 99 : abs(i - at.i) + (i < at.i ? 0.1 : 0)), i = free ? free.indexOf(min(...free)) : -1; if (i >= 0 && free[i] < 99) return sit(p, home, i); return any(p, rooms.get(wingOf(p))) || any(p, all) }
  const take = p => { if (seats.has(p.id)) return; if (p.owner && by.has(p.owner)) { take(by.get(p.owner)); agent(p) } else human(p) }; for (const p of people) take(p)
  return { size: 'office', floors, seats, walkers: 0, rooms: floors.reduce((a, f) => a + f.rooms.length, 0), people: people.length, sign: floors.map(f => `${f.name}:${f.rooms.map(r => r.shop + r.from).join()}`).join('|') }
}
// on which floor somebody is at home
export const homeOf = (plan, id) => plan.seats.get(id)?.f ?? FIRST
export { floor }

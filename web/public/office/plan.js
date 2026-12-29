// The office as plain data: floors, and on every floor a ring of rooms around the open middle. Everything else (what is
// drawn, who works where, the lift, the list at the side) is read from this. A new plan needs no new light and no new code.
//   { floors: [{ name, hue, bridge, rooms: [{ kind, name, from, size, people, hue, seed }] }] }
// from: the first of the 12 pieces of the ring it covers, size: how many (one piece is 30 degrees).
const { PI, floor, max, min, round, abs } = Math
export const RAIL = 0.74 // robots are 1.56 m tall and round: a rail at 0.74 m leaves their faces free
export let FH = 4.2 // from floor to floor. (The house has higher ones and says so, before anything else is made: storeys)
export const storeys = high => { FH = high }
export const CEIL = 3.55, VOID = 4.6, WALK = 6.4, EDGE = 15.4, SEG = PI / 6, MID = 11 // metres: the ceiling, the open middle, the walk, the glass
export const OPEN = new Set(['meet', 'server', 'studio', 'lab']) // the rooms with a glass front to the walk
export const SUN = (() => { const e = 7 * PI / 180, a = PI + 0.07; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)] })() // low in the west (-x)
// The slide: a channel of glass that winds down around the lift through all floors. It turns by 150 degrees for every floor,
// just as the bridges do, so it always passes far over the bridge of a floor and meets its gate on the other side.
export const SLIDE = { r: 3.35, bore: 0.52, lift: 0.15, turn: PI * 5 / 6 }
// the pieces of the roof, around the open middle: the bridge from the lift arrives at two of them, the mast stands on one
export const roofKind = (i, floors) => { const o = (i - bridgeAt(floors) + 24) % 12; return 'roof' + (o % 6 === 0 ? 3 : o === 4 ? 2 : o % 2) }
// a point of its glass in the frame of one floor's piece: a is the angle from the middle of the piece, f goes around the channel (0 at the bottom, + outwards)
export const channel = (a, f, out = 0) => { const { r, bore, lift, turn } = SLIDE, b = bore + out, y = (a / turn + 0.5) * FH + lift, q = r + Math.sin(f) * b; return [q * Math.sin(a), y - Math.cos(f) * b, MID - q * Math.cos(a)] }
export const SIDES = [-1.25, 2.05] // how far the glass goes up on the inner and on the outer side (outside one is pressed to the wall)
export const bridgeAt = f => (f * 5 + 2) % 12, bridgeAngle = f => (bridgeAt(f) + 0.5) * SEG, gateAngle = f => bridgeAngle(0) + PI + f * SLIDE.turn
// where the red button stands on every floor: at the rail, a few steps beside the gate of the slide
export const postAt = f => gateAngle(f) - 0.4, POST = 5.08
// how bright and which colour the lamps of a kind shine (they are traced as warm white: 1, 0.8, 0.6)
export const LIGHTS = { desks: [1.0, 0.95, 0.92], kitchen: [1.28, 0.89, 0.56], library: [1.25, 0.8, 0.34], garden: [1.12, 1.12, 0.62], play: [1.4, 0.62, 0.56], theatre: [1.15, 0.98, 0.95], meet: [0.92, 1.0, 1.25], server: [1, 1, 1], studio: [0.95, 0.46, 2.1], nap: [0.42, 0.52, 1.9], lab: [0.3, 1.2, 2.0],
  hats: [1.3, 0.92, 0.66], wings: [1.2, 0.95, 0.78], petshop: [1.15, 1.0, 0.8], depot: [1.1, 1.0, 0.86],
  smackbar: [1.2, 0.92, 0.72], workshop: [1.15, 0.95, 0.75], gallery: [1.15, 0.98, 0.78], scoredesk: [1.15, 0.98, 0.76],
  podium: [1.25, 0.95, 0.72], patchwall: [0.95, 1.0, 1.2], bigboard: [1.12, 0.96, 0.8] }
// the kinds of rooms: how many pieces wide, how many robots fit, the colours their cloth may have, how often they are used
export const KINDS = {
  desks: { size: 2, seats: 7, say: 'Studio', often: 5, hues: ['#4a6572', '#7d4a3c', '#5d6b4a', '#8a6a3c'] },
  kitchen: { size: 2, seats: 6, say: 'Kitchen', often: 2, hues: ['#9f6245', '#4b6f63', '#a98a4c'] },
  library: { size: 2, seats: 4, say: 'Library', often: 2, hues: ['#b2503f', '#4d8a69', '#7a5cab'] },
  garden: { size: 2, seats: 3, say: 'Winter garden', often: 2, hues: ['#d9b36a', '#c97f8a', '#e8dfc8'] },
  play: { size: 2, seats: 4, say: 'Play hall', often: 1.5, hues: ['#d2553f', '#2f6fa0', '#d99a34'] },
  theatre: { size: 2, seats: 6, say: 'Theatre', often: 1, hues: ['#5f3158', '#4a3767', '#6c3862'] },
  meet: { size: 1, seats: 6, say: 'Meeting', often: 4, hues: ['#c0603a', '#3a6a72', '#b58a3a', '#6a7a4a'] },
  server: { size: 1, seats: 1, say: 'Machines', often: 1.4, hues: ['#2fb8d9', '#7a5cff', '#2fd98a', '#ff6a3d'] },
  studio: { size: 1, seats: 3, say: 'Sound studio', often: 1.6, hues: ['#7a2f4a', '#2f4f7a', '#8a5a2a'] },
  nap: { size: 1, seats: 3, say: 'Nap room', often: 1.5, hues: ['#43599f', '#6a52a0', '#3a7a88'] },
  lab: { size: 1, seats: 3, say: 'Lab', often: 1.6, hues: ['#2f9f8f', '#d9843a', '#7a5cc9'] },
  // the market and the lobby (rooms5.js, rooms6.js). The dice of plan() never throw them, they come only from the plan of a real office
  hats: { size: 2, seats: 5, say: 'Hattery', often: 1e-9, hues: ['#b04a6a'] },
  wings: { size: 2, seats: 5, say: 'Wings & Capes', often: 1e-9, hues: ['#c9973f'] },
  petshop: { size: 2, seats: 5, say: 'Pet Meadow', often: 1e-9, hues: ['#7fae4a'] },
  depot: { size: 2, seats: 5, say: 'Desk Depot', often: 1e-9, hues: ['#e2a71c'] },
  smackbar: { size: 1, seats: 3, say: 'Smack Bar', often: 1e-9, hues: ['#b3261f'] },
  workshop: { size: 1, seats: 3, say: 'Workshop', often: 1e-9, hues: ['#2f8f9a'] },
  gallery: { size: 1, seats: 3, say: 'Card Gallery', often: 1e-9, hues: ['#1f5a48'] },
  scoredesk: { size: 1, seats: 3, say: 'Score Desk', often: 1e-9, hues: ['#1f5a48'] },
  podium: { size: 2, seats: 5, say: 'Podium', often: 1e-9, hues: ['#7a1f2a'] },
  patchwall: { size: 1, seats: 2, say: 'Flights', often: 1e-9, hues: ['#2f4f8f'] },
  bigboard: { size: 2, seats: 5, say: 'The Board', often: 1e-9, hues: ['#c96f4a'] }
}
// Names one understands: what a floor or a room is for. A floor with something to see right where one arrives is called after that.
const TEAMS = ['Design', 'Research', 'Support', 'Sales', 'Legal', 'People', 'Finance', 'Security', 'Studio', 'Data', 'Product', 'Engineering', 'Marketing', 'Operations', 'Partners', 'Learning', 'Travel', 'Brand', 'Quality', 'Planning', 'Mobile', 'Web', 'Robotics', 'Press']
const SIGHTS = { library: 'Library', theatre: 'Theatre', garden: 'Winter Garden', kitchen: 'Kitchen', play: 'Table Tennis' }, ROOMS = { ...SIGHTS, server: 'Server Room', studio: 'Sound Studio', nap: 'Nap Room' }, LABS = ['Robot Lab', 'Light Lab', 'Material Lab', 'Battery Lab', 'Voice Lab', 'Motion Lab']
export const SIZES = { small: { floors: 3, rooms: 21, people: 62 }, normal: { floors: 24, rooms: 156, people: 430 }, huge: { floors: 100, rooms: 1000, people: 1500 } }
export function plan(size = 'normal', seed = 7) {
  let s = seed * 7919 | 0; const rnd = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, pick = a => a[floor(rnd() * a.length)]
  const want = SIZES[size] ?? SIZES.normal, floors = [], used = {}, thrown = new Set(); let left = want.rooms, teams = 0
  // dice thrown once for every room, so that all rooms stay where they have always been
  const dice = () => { for (let i = 0; i < 41; i++) { const n = floor(rnd() * 20) * 20 + floor(rnd() * 20); if (!thrown.has(n)) { thrown.add(n); return '' } } return '' }
  for (let f = 0; f < want.floors; f++) {
    // n rooms in 12 pieces: some take two, the others one
    const n = max(6, min(12, round(left / (want.floors - f) + (rnd() - 0.5) * 1.4))), sizes = Array.from({ length: n }, (_, i) => i < 12 - n ? 2 : 1); left -= n
    for (let i = n - 1; i > 0; i--) { const j = floor(rnd() * (i + 1));[sizes[i], sizes[j]] = [sizes[j], sizes[i]] }
    const rooms = [], shift = floor(rnd() * 12), hue = (f * 0.137 + 0.03) % 1; let at = 0
    for (const z of sizes) {
      const near = [rooms.at(-1)?.kind, rooms.at(-2)?.kind, rooms.length === n - 1 ? rooms[0].kind : '', ...(floors.at(-1)?.rooms.map(r => abs(r.from - (at + shift) % 12) < 2 ? r.kind : '') ?? [])], all = Object.entries(KINDS).filter(([, k]) => k.size === z), w = all.map(([k, v]) => near.includes(k) ? 0.02 : (rooms.some(r => r.kind === k) ? 0.15 : 1) * v.often / (1 + (used[k] ?? 0) * 0.25 / v.often)), sum = w.reduce((a, b) => a + b); let q = rnd() * sum, i = 0; while ((q -= w[i]) > 0 && i < w.length - 1) i++
      const kind = all[i][0]; used[kind] = (used[kind] ?? 0) + 1
      rooms.push({ kind, name: dice(), from: (at + shift) % 12, size: z, people: 0, hue: pick(KINDS[kind].hues), seed: floor(rnd() * 65536) }); at += z
    }
    floors.push({ name: '', hue, bridge: bridgeAt(f), rooms })
  }
  // names. What one sees right where one arrives gives a floor its name (the nearest sights first, never the same one twice
  // within three floors); all others are called after the team that works there
  const sights = floors.flatMap((fl, f) => { const first = (((gateAngle(f) - 0.62) / SEG) % 12 + 12) % 12; return fl.rooms.filter(r => SIGHTS[r.kind]).map(r => ({ f, kind: r.kind, off: abs(((r.from + r.size / 2 - first) % 12 + 18) % 12 - 6) })) }).filter(o => o.off < 1.7).sort((a, b) => a.off - b.off), named = []
  for (const o of sights) if (!named[o.f] && !named.some((k, f) => k === o.kind && abs(f - o.f) < 4)) named[o.f] = o.kind
  floors.forEach((fl, f) => {
    const team = TEAMS[teams % TEAMS.length], again = floor(teams / TEAMS.length), many = {}, count = {}; if (!named[f]) teams++; fl.name = named[f] ? SIGHTS[named[f]] : team + (again ? ` ${again + 1}` : ''); for (const r of fl.rooms) many[r.kind] = (many[r.kind] ?? 0) + 1
    for (const r of fl.rooms) { const n = count[r.kind] = (count[r.kind] ?? 0) + 1, more = many[r.kind] > 1 ? ` ${n}` : ''; r.name = r.kind === 'desks' ? `${team} Team${more}` : r.kind === 'meet' ? `Meeting Room ${n}` : r.kind === 'lab' ? LABS[(f + n) % LABS.length] : ROOMS[r.kind] + more }
  })
  // people: a few in every room that has seats, more where there is work
  const all = floors.flatMap(f => f.rooms), seats = all.reduce((a, r) => a + KINDS[r.kind].seats, 0), walk = max(4, round(want.people * 0.24)); let rest = want.people - walk
  for (const r of all) { const k = KINDS[r.kind]; r.people = min(k.seats, max(1, round(rest * k.seats / seats + (rnd() - 0.5) * 2))) }
  return { size, floors, walkers: walk, rooms: all.length, people: all.reduce((a, r) => a + r.people, 0) + walk }
}

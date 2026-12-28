// Makes every kind of room (and the parts all floors share) as numbers, at four levels of detail (and a
// fifth for what is near on a phone). Used by the tool that
// traces the light (tools/office-bake.js); the page itself only loads what that tool packed.
import { garden } from '../engine/plants.js'
import { EDGE, MID, SEG, bench, thinner } from './kit.js'
import { PIECES, paints } from './pieces.js'
import { KINDS } from './plan.js'
import { ROOMS } from './rooms.js'
import './rooms2.js'
import './rooms5.js'
import './rooms6.js'
import { bridge, shaft, slide, walk } from './rooms3.js'
import { dome, foot, pit, roof, stand } from './rooms4.js'
// what stands in the open middle, and what stands in the open air: pieces of the tower that are no rooms
export const PARTS = { walk0: walk(0), walk1: walk(1), walk2: walk(2), gate: walk(3), bridge, shaft, slide, pit, dome, roof0: roof(0), roof1: roof(1), roof2: roof(2), roof3: roof(3), foot, stand }, ORDER = [...Object.keys(KINDS), ...Object.keys(PARTS)], THIN = [null, [3, 1.5], [9, 2.4], [30, 3.8], [2, 1.28]], THINWALK = [null, [2, 1.25], [5, 1.9], [12, 2.8], [2, 1.25]], place = n => ORDER.indexOf(n), isOut = n => place(n) >= place('dome')
const seedOf = name => [...name].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) % 9973
// What stands along the side walls, as one bumps into it: [side, middle and half length along the wall, how deep, how high]. Along the left wall one counts
// outwards from the middle of the room, along the right one inwards.
const both = f => [f(-1), f(1)], WALLS = {
  desks: [[-1, -0.2, 3.8, 0.4, 0.66], [1, -1.7, 1.7, 0.28, 1.5]], meet: [[-1, 0.4, 1.7, 0.4, 0.7]], kitchen: [[-1, -0.1, 3.75, 0.57, 0.89], [1, 0, 3.25, 0.56, 0.42]],
  library: [...both(q => [q, q * 0.25, 3.9, 0.4, 3.3]), ...both(q => [q, q * 1.3, 0.24, 0.9, 1])], play: [[-1, -0.6, 3.1, 1.3, 0.25], [1, 3.47, 0.84, 0.82, 1.94]], theatre: both(q => [q, q * 1.19, 3.3, 0.14, 3]),
  server: both(q => [q, 0, 3.72, 0.92, 2.2]), studio: [[-1, -0.1, 3.8, 0.26, 3], [1, 0, 3.75, 0.1, 3]], lab: both(q => [q, -q * 0.3, 3.53, 0.68, 0.92])
}
const along = (half, [q, x, long, deep, high]) => { const n = [-q * Math.cos(half), -Math.sin(half)], z = 0.07 + deep / 2, r = MID; return [q * Math.sin(half) * r + n[0] * z + n[1] * x, MID - Math.cos(half) * r + n[1] * z - n[0] * x, long, deep / 2, Math.atan2(n[0], n[1]), high] }
// one kind at one level: { S: solid, G: leaves, info: { lamps, spots, props, screens, hard } }
// no leaf grows through the wall into the next room or out through the glass: what would is pressed flat against it
const within = (S, half) => { const { pos } = S; for (const q of [-1, 1]) { const x = -q * Math.cos(half), z = -Math.sin(half); for (let i = 0; i < pos.length; i += 3) { const d = pos[i] * x + (pos[i + 2] - MID) * z; if (d < 0.082) { pos[i] += x * (0.082 - d); pos[i + 2] += z * (0.082 - d) } } } for (let i = 0; i < pos.length; i += 3) { const r = Math.hypot(pos[i], pos[i + 2] - MID), most = EDGE - 0.16; if (r > most) { pos[i] *= most / r; pos[i + 2] = MID + (pos[i + 2] - MID) * most / r } } }
// dry: only where its lamps, chairs, shelves and walls are, a hundred times faster (info is the same, there are no shapes)
export function make(name, level = 0, { dry = false } = {}) {
  const seed = Math.abs(seedOf(name)), k = bench({ level, seed, cut: PARTS[name] && !isOut(name) ? 0.3 : 0.24, dry }), g = garden({ fine: 1, seed: seed + 1, dry }), p = paints(k), info = (PARTS[name] ?? ROOMS[name])(k, g, p); if (info) info.hung = k.hung ?? []; if (KINDS[name]) { const half = KINDS[name].size * SEG / 2; within(g.S, half); info.hard.push(...(WALLS[name] ?? []).map(w => along(half, w))) } if (level === 2 || level === 3) for (const q of info.props) k.at({ p: [q.x, q.y, q.z], ry: q.turn }, () => PIECES[q.what](k, p))
  if (dry) return { name, level, info }
  const G = level ? thinner(g.S, ...(PARTS[name] && !isOut(name) ? THINWALK : THIN)[level]) : g.S; if (level && KINDS[name]) within(G, KINDS[name].size * SEG / 2) // (fewer leaves are larger leaves)
  return { name, level, S: k.S, G, info }
}
export function piece(name, level = 0) { const k = bench({ level, seed: 5, cut: 0.2, least: [0, 0.03, 0.1, 0.3][level] }); PIECES[name](k, paints(k)); return { name, level, S: k.S } }
export { PIECES }

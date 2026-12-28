// One kind of room made ready for the graphics card, with the light that was worked out for it. Pure numbers and one file: the
// workers do it (shape-worker.js), and the page itself where there are none.
//   far: how it looks from the next room on (levels 1 to 3), and the light in its air   near, phone: how it looks when one is in it
import { make } from './build.js'
import { readAir, readCorners } from './light-pack.js'
import { press } from './press.js'
const at = new URL('../assets/light/', import.meta.url), LEVELS = { far: [1, 2, 3], near: [0], phone: [4] }, wait = ms => new Promise(r => setTimeout(r, ms))
// a file, asked for again when the line breaks for a moment
const fetched = async (name, tries = 3) => { for (let i = 1; ; i++) { try { const r = await fetch(new URL(name, at)); if (r.ok) return r; if (r.status < 500 && r.status !== 429) i = tries; throw Error(`light/${name} did not arrive (${r.status}).`) } catch (e) { if (i >= tries) throw e; await wait(700 * i) } } }
let book = null
/** What there is of light: { parts, air, kinds }, see tools/office-bake.js. */
export const light = () => book ??= fetched('rooms.json').then(r => r.json()).catch(e => { book = null; throw e })
/** { kind, what, shapes: [{ level, …press() }], air, old }. old: the room was changed after its light was worked out. */
export async function shape(kind, what) {
  const info = await light(), own = info.kinds[kind]?.[what], parts = info.parts.length, coming = own ? fetched(own.file).then(r => r.arrayBuffer()) : null; coming?.catch(() => {})
  const made = LEVELS[what].map(level => [level, make(kind, level)]), src = coming && new Uint8Array(await coming), out = { kind, what, shapes: [], air: null, old: !own }
  for (const [level, o] of made) for (const [S, sides] of [[o.S, 1], [o.G, 2]]) {
    const n = S.pos.length / 3; if (!n) continue; const l = own?.sets.find(l => l.level === level && l.sides === sides), fits = l?.count === n; if (!fits) out.old = true
    out.shapes.push({ level, ...press(S, sides, parts, fits ? (to, from, wide) => readCorners(src, l.from, n, sides, parts, own, to, from, wide) : null) })
  }
  if (own?.air) { const [X, Y, Z] = info.air.n; let from = own.air.from; out.air = info.parts.map(() => { const [points, end] = readAir(src, from, X, Y * 6, Z, X, Y, own.air); from = end; return points }) } return out
}

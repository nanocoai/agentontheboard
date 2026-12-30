// SPDX-License-Identifier: Apache-2.0
// Pictures of the furniture for the shelf, all in one file (tools/home/shots.mjs photographs them in the page itself), and small pictures of whole rooms made from them.
const { max, min, cos, sin } = Math, HERE = new URL('../assets/home/', import.meta.url).href
let job = null, map = null, image = null
// the picture and where everything is in it: { w, h, cols, things: { id: [column, row, points for a metre, x and y of its place on the floor, how bright it is, how much of the picture it fills] } }. What is pale or thin stands on a darker ground
export const pictures = () => job ??= Promise.all([fetch(HERE + 'shelf.json').then(r => r.json()), new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = HERE + 'shelf.webp' })]).then(([m, i]) => { map = m; image = i; for (const e of document.querySelectorAll('.r-pic[data-of]')) dress(e) }).catch(e => { console.warn('pictures:', e.message ?? e); job = null })
function dress(e) { const q = map?.things[e.dataset.of]; if (!q) return; const { w, cols, rows } = map, k = 84 / w; e.style.backgroundImage = `url("${HERE}shelf.webp")`; e.style.backgroundSize = `${cols * 84}px ${rows * map.h * k}px`; e.style.backgroundPosition = `${-q[0] * 84}px ${-q[1] * map.h * k}px`; e.classList.toggle('deep', q[5] > 0.665 || q[6] < 0.05) }
export function picture(id) { const e = document.createElement('span'); e.className = 'r-pic'; e.dataset.of = id; e._key = `pic ${id}`; if (map) dress(e); else pictures(); return e }
// a room seen from the front and the right, painted from the back to the front. (The angles are those of the pictures: tools/home/shots.mjs)
const A = 0.56, B = 0.44, flat = (x, y, z) => [x * cos(A) - z * sin(A), (x * sin(A) + z * cos(A)) * sin(B) - y * cos(B)]
const WALL = { own: null, paint: null, plaster: '#efe5d3', ply: '#dabb8c', dark: '#3a2c23', blueprint: '#28558e', moss: '#5e8640' }, FLOOR = { own: null, oak: '#c59a69', concrete: '#a8a39a', checker: '#b9b2a6', carpet: '#7f958c', terrazzo: '#d9cfbf', grass: '#6c9746' }, OWN = { container: ['#a87b50'], monolith: ['#6a655f', '#8b857c'], cloud: ['#d0a97b'] }
const shade = (c, colour, d) => { c.fillStyle = colour; const m = /^#(..)(..)(..)/.exec(c.fillStyle).slice(1).map(v => parseInt(v, 16)); return `rgb(${m.map(v => Math.round(max(0, min(255, v * d))))})` }
// what a brush needs to know: how large a metre is, so that all these places fit on the canvas
function brush(canvas, pts, fill = 0.93) {
  const c = canvas.getContext('2d'), { width: W, height: H } = canvas, l = pts.map(p => flat(...p)), x0 = min(...l.map(p => p[0])), x1 = max(...l.map(p => p[0])), y0 = min(...l.map(p => p[1])), y1 = max(...l.map(p => p[1])), k = min(W * fill / (x1 - x0), H * fill / (y1 - y0)), at = (x, y, z) => { const p = flat(x, y, z); return [W / 2 + (p[0] - (x0 + x1) / 2) * k, H / 2 + (p[1] - (y0 + y1) / 2) * k] }, way = l => { c.beginPath(); l.forEach((p, i) => { const q = at(...p); if (i) c.lineTo(...q); else c.moveTo(...q) }); c.closePath() }
  c.clearRect(0, 0, W, H); return { c, W, H, k, at, way, face: (l, colour) => { c.fillStyle = colour; way(l); c.fill() } }
}
const ground = ({ wide, deep }) => [[0, 0, 0], [wide, 0, 0], [wide, 0, deep], [0, 0, deep]]
// one room: walls, floor, the hem of the floor, and its things from the back to the front
function room({ c, k, at, face }, home, size, dye, on, high) {
  const { wide, deep } = size, wall = WALL[home.wall] ?? (home.wall === 'paint' ? shade(c, dye, 1.25) : size.id === 'container' ? dye : OWN.monolith[1]), floor = FLOOR[home.floor] ?? OWN[size.id][0]; if (high) { face([[0, 0, 0], [wide, 0, 0], [wide, high, 0], [0, high, 0]], shade(c, wall, 0.98)); face([[0, 0, 0], [0, 0, deep], [0, high, deep], [0, high, 0]], shade(c, wall, 0.82)) } face(ground(size), floor)
  for (const [x, z, a, b] of [[0, deep, wide, deep], [wide, deep, wide, 0]]) face([[x, 0, z], [a, 0, b], [a, -0.22, b], [x, -0.22, z]], shade(c, size.id === 'container' ? dye : floor, 0.7))
  const l = home.things.map(([id, x, z]) => ({ id, x: x / 4, z: z / 4, on: on(id) })).sort((a, b) => (b.on === 'flat') - (a.on === 'flat') || (b.on === 'wall') - (a.on === 'wall') || a.x * sin(A) + a.z * cos(A) - b.x * sin(A) - b.z * cos(A)); for (const t of l) { const q = map.things[t.id]; if (!q) continue; const [i, j, m, ax, ay] = q, s = k / m, [px, py] = at(t.x, 0, t.z); c.drawImage(image, i * map.w, j * map.h, map.w, map.h, px - ax * s, py - ay * s, map.w * s, map.h * s) }
}
export function miniature(canvas, home, size, dye, on) {
  if (!map || !image) return false; const { wide, deep } = size, high = { container: 3, monolith: 5, cloud: 0 }[size.id] ?? 0, b = brush(canvas, [[0, 0, deep], [wide, 0, deep], [wide, 0, 0], [0, high || 1, 0], [wide, high || 1, 0], [0, high || 1, deep]]), { c, W, H } = b
  if (size.id === 'cloud') { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#c6d6ee'); g.addColorStop(1, '#fde7d6'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.fillStyle = 'rgb(255 255 255 / .8)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(W * ((i * 0.37) % 1), H * (0.62 + 0.4 * ((i * 0.61) % 1)), W * 0.17, H * 0.11, 0, 0, 7); c.fill() } }
  room(b, home, size, dye, on, high); return true
}
// how much more there is: my room as it is, and around it the floors of the bigger ones, all of them as large as they really are
export function growth(canvas, sizes, now, home, dye, on, { line, text }) {
  if (!map || !image) return false; const mine = sizes[now], high = { container: 2.6, monolith: 4 }[mine.id] ?? 0, big = sizes.at(-1), b = brush(canvas, [...ground(big), [0, high, 0], [mine.wide, high, 0]], 0.9), { c, at, way } = b
  for (const q of sizes.slice(now + 1).reverse()) { way(ground(q)); c.globalAlpha = 0.09; c.fillStyle = line; c.fill(); c.globalAlpha = 0.75; c.strokeStyle = line; c.lineWidth = 3; c.setLineDash([10, 8]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1 }
  room(b, home, mine, dye, on, high); c.font = `650 ${canvas.width / 29}px ${getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.fillStyle = text; for (const q of sizes.slice(now + 1)) { const [x, y] = at(q.wide * 0.42, 0, q.deep), [x2, y2] = at(q.wide, 0, q.deep); c.save(); c.translate((x + x2) / 2, (y + y2) / 2); c.rotate(Math.atan2(y2 - y, x2 - x)); c.fillText(`${q.name}, ${q.wide} × ${q.deep} m`, 0, -12); c.restore() } return true
}

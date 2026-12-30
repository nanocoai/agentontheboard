// SPDX-License-Identifier: Apache-2.0
// The tab "Model" of the designer (looks-design.js): be a duck, a dragon, or one's own character. Somebody drops a .glb, the robot turns into
// it, and one line says what was found in it. Two handles: how tall, and which way it looks. What is wrong is said in plain words, and with
// what would help. The model itself is made in looks/own.js.
import { h, icon } from './dom.js'
import { num } from './words.js'
const { max, round } = Math
export const TALL = [0.4, 2.4], LIFT = [0, 1]
const OTHERS = ['fbx', 'obj', 'stl', 'blend', 'dae', 'usdz', 'usd', 'usda', 'usdc', '3ds', 'ply', 'max', 'ma', 'mb', 'step', 'stp', 'c4d', 'skp', '3mf', 'vox', 'pmx', 'x3d', 'wrl'], end = file => /\.([a-z0-9]{1,6})$/i.exec(file?.name ?? '')?.[1]?.toLowerCase() ?? ''
export const isModel = file => ['glb', 'vrm'].includes(end(file)) || file?.type === 'model/gltf-binary', isPicture = file => /^image\//.test(file?.type ?? '') || ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'avif'].includes(end(file))
/** Why this file does not work, and what does. What the office takes: { logos, models } */
export function refuse(file, { logos = true, models = true } = {}) {
  const kind = end(file); if (!models && !isPicture(file)) return logos ? 'A picture (PNG, JPG, WebP, SVG) becomes your logo. Own 3D models are switched off in this office.' : 'Own logos and 3D models are switched off in this office.'; if (!logos && isPicture(file)) return `Own logos are switched off in this office.${models ? ' A 3D model (.glb) works.' : ''}`
  if (kind === 'gltf') return 'A .gltf keeps its parts in other files. Export it as glTF Binary (.glb): one file with everything in it.'
  if (OTHERS.includes(kind)) return `A .${kind} does not open here. Open it in Blender (it is free) and export it as glTF 2.0 (.glb).`
  return logos ? 'Drop a picture for your logo, or a 3D model (.glb).' : 'Drop a 3D model (.glb).'
}
const one = v => num(round(v * 10) / 10, { maximumFractionDigits: 1 }), metres = v => v < 0.095 ? `${num(max(1, round(v * 1000)))} mm` : v < 0.95 ? `${num(round(v * 100))} cm` : v < 9.95 ? `${one(v)} m` : `${num(round(v))} m`
/** What was found in a file, in one line. */
export function found({ facts: { bytes, triangles, high, moves, notes = [] }, kind, tall, real = tall }) {
  const size = bytes < 950_000 ? `${num(max(1, round(bytes / 1000)))} kB` : `${one(bytes / 1e6)} MB`, tells = { kit: 'with the bones of our robots: it does all that they do', human: 'with arms and legs: it walks, sits and waves like all of us', toy: moves.length ? 'its own movements do not play here yet: we let it hop' : 'no movements: we let it hop' }[kind], other = Math.abs(real / high - 1) > 0.1
  return `${size}, ${num(triangles)} triangles, ${metres(high)} high${other ? ` (here ${metres(real)})` : ''}, ${tells}.${notes.length ? ` One thing: ${notes.join('; ')}.` : ''}`
}
/** d: the designer */
export function model(d) {
  const { draft: { model: m }, busy } = d, base = m && d.looks?.own?.bases.get(m.file)?.base, toy = !base || base.kind === 'toy', set = (part, sound = null) => d.set({ model: { ...d.draft.model, ...part } }, sound), at = (v, [lo, hi]) => `${round((v - lo) / (hi - lo) * 100)}%`
  const slide = (key, name, value, [lo, hi], step, say, go) => h('label.pref.loud.slide', { key }, h('b', name), h('input', { type: 'range', min: lo, max: hi, step, 'aria-label': name, 'aria-valuetext': say, value, style: { '--at': at(value, [lo, hi]) }, oninput: e => go(+e.target.value), onchange: () => d.s.sound('tick') }), h('b.num', say))
  return [
    h('section.block', { key: 'model' }, h('div.stick-row', h('label.stick.crate', { class: m ? 'on' : '', 'aria-busy': busy ? 'true' : null }, h('input', { type: 'file', accept: '.glb,.vrm,model/gltf-binary', 'aria-label': 'Choose a 3D model', onchange: e => { const [f] = e.target.files; e.target.value = ''; if (f) d.takes(f) } }), icon(busy ? 'wait' : 'cube')), h('div.main', h('b', busy ? 'One moment …' : m ? d.called ?? (d.me ? 'Your own model' : 'Its own model') : 'Be anything'), h('small', busy ? 'We take its measures.' : m ? base ? found(base) : 'On its way …' : 'Tap the box, or drop a .glb file anywhere on the page. A duck, a dragon, your own character.'), m && !busy && h('button.text-btn', { key: 'off', onclick: () => { d.called = null; d.set({ model: null }) } }, icon('close'), 'Take it off')))),
    m && base && h('section.block', { key: 'stand' }, slide('tall', 'Size', m.tall, TALL, 0.05, metres(m.tall * base.real / base.tall), tall => set({ tall, face: m.face && m.face.map(v => round(v * tall / m.tall * 1000) / 1000) })), toy ? slide('turn', 'Turn', m.turn ?? 0, [0, 7], 1, `${num((m.turn ?? 0) * 45)}°`, turn => set({ turn, face: m.face && d.looks.own.brow(base, { tall: m.tall, turn }) })) : h('div.pref', { key: 'around' }, h('div.main', h('b', 'It looks the wrong way?')), h('button.btn.dark.small', { onclick: () => set({ turn: m.turn ? 0 : 4 }, 'tap') }, icon('redo'), 'Turn it round')), toy && slide('lift', 'Lift', max(0, m.lift ?? 0), LIFT, 0.05, m.lift > 0 ? metres(m.lift) : 'none', lift => set({ lift }))),
    m && base && !base.face && h('section.block', { key: 'face' }, h('div.pref', h('div.main', h('b', 'Our face on it'), h('small', m.face ? 'It blinks, laughs and looks at people. Its eyes are under “Robot”.' : 'Eyes and a mouth that live.')), h('button.btn.small', { class: m.face ? '' : 'dark', 'aria-pressed': String(!!m.face), onclick: () => set({ face: m.face ? null : d.looks.own.brow(base, m) }, 'tap') }, icon(m.face ? 'check' : 'plus'), m.face ? 'On' : 'Add')), m.face && slide('brow', 'Higher', m.face[1], [round(m.tall * 20) / 100, round(m.tall * 95) / 100], 0.01, metres(m.face[1]), y => set({ face: [m.face[0], y, m.face[2], m.face[3]] })), m.face && slide('wide', 'Larger', m.face[3], [0.15, 0.9], 0.01, metres(m.face[3]), w => set({ face: [...m.face.slice(0, 3), w] })))
  ]
}

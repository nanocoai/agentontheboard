// SPDX-License-Identifier: Apache-2.0
// Portraits of the six robots for the screens, cut out of the real thing in the light of the tower: one strip for each robot,
// five moods next to each other, 320 x 320 points each. tools/screens-faces.sh runs this in the page.
const T = await import('three/webgpu'), { vec4 } = await import('three/tsl')
const { kit, picture: p, scene, light } = game, R = p.renderer, canvas = R.domElement, S = Math.min(canvas.width, canvas.height), out = 320
const cast = ['bot-mint', 'bot-coral', 'bot-sky', 'bot-gold', 'bot-violet', 'bot-blue'], moods = ['neutral', 'happy', 'joy', 'oops', 'asleep']
step(30)
const was = p.render.bind(p), shapes = new T.Scene(), one = Object.assign(document.createElement('canvas'), { width: S, height: S }), o = one.getContext('2d', { willReadFrequently: true }), strip = Object.assign(document.createElement('canvas'), { width: out * moods.length, height: out }), g = strip.getContext('2d'), half = Object.assign(document.createElement('canvas'), { width: out * 2, height: out * 2 }), h = half.getContext('2d'); g.imageSmoothingQuality = h.imageSmoothingQuality = 'high'
let mine = null; p.render = (...a) => { mine?.(game.camera); game.camera.updateMatrixWorld(true); return was(...a) }
const take = () => { o.clearRect(0, 0, S, S); o.drawImage(canvas, (canvas.width - S) / 2, (canvas.height - S) / 2, S, S, 0, 0, S, S); return o.getImageData(0, 0, S, S) }
const me = game.game.me; me.at(me.floor, Math.atan2(-me.pos.z, -me.pos.x) - 0.75, 5.5); step(20)
const at = me.robot.group.position.clone(), turn = me.robot.group.rotation.y; for (const q of kit.all) q.group.visible = false
light.front.value.set(0.5, 0.45, 0.44); light.exposure.value = 0.8; p.edge.value = 0; game.tower.group.visible = false
globalThis.notes = [`stands at ${at.toArray().map(x => x.toFixed(2))}`]
for (const id of cast) {
  const r = kit.make(id); scene.add(r.group); r.place(at.x, at.z, turn, at.y); r.idle = [0, 0]; r.breath = 0; g.clearRect(0, 0, strip.width, out); let last = null
  for (const mood of moods) {
    r.feel(mood); r.aim = null
    for (let i = 0; i < 90; i++) { r.idleAt = 1e9; r.idle = [0, 0]; r.blink = 9; r.update(1 / 60) }
    const top = r.model.tall, head = new T.Vector3(at.x, at.y + top * 0.66, at.z), dir = new T.Vector3(Math.sin(turn + 0.24), 0.07, Math.cos(turn + 0.24)).normalize(), far = 7
    mine = cam => { cam.position.copy(head).addScaledVector(dir, far); cam.up.set(0, 1, 0); cam.lookAt(head); cam.fov = 2 * Math.atan(top * 0.5 / far) * 180 / Math.PI; cam.updateProjectionMatrix(); p.focus.value = far; p.blur.value = 0 }
    step(1); r.group.visible = true; await new Promise(q => setTimeout(q, 170)); fresh(); step(1); const seen = take() // (without fresh() a busy computer hands over the picture before: a room without a robot, or the last mood again)
    // where it is: the same skins in plain white on nothing
    const old = [], white = new T.NodeMaterial(); white.fragmentNode = vec4(1, 1, 1, 1); r.group.traverse(m => { if (m.isMesh) { old.push([m, m.material]); m.material = white } }); shapes.add(r.group); const c = new T.Color(); R.getClearColor(c); const a = R.getClearAlpha(); R.setClearColor(0x000000, 0); R.setRenderTarget(null); R.render(shapes, game.camera); const mask = take(); R.setClearColor(c, a); for (const [m, was] of old) m.material = was; scene.add(r.group); white.dispose()
    const A = mask.data, B = seen.data; for (let i = 0; i < B.length; i += 4) B[i + 3] = A[i]
    o.putImageData(seen, 0, 0); h.clearRect(0, 0, out * 2, out * 2); h.drawImage(one, 0, 0, S, S, 0, 0, out * 2, out * 2); g.drawImage(half, 0, 0, out * 2, out * 2, moods.indexOf(mood) * out, 0, out, out)
    const now = g.getImageData(moods.indexOf(mood) * out, 0, out, out).data; if (last && now.every((v, i) => Math.abs(v - last[i]) < 40)) throw new Error(`${id}: ${mood} looks like the mood before it`); last = now
  }
  const b = await new Promise(q => strip.toBlob(q, 'image/png')); await fetch(`/faces/${id}.png`, { method: 'PUT', body: b }); scene.remove(r.group); kit.all.splice(kit.all.indexOf(r), 1)
}
p.render = was; mine = null; await done('faces/sheet')

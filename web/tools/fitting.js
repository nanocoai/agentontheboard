// The fitting room: all six robots, each from four sides, in what one can wear. fitting.sh runs it (WORN: one picture for each).
const T = await import('three/webgpu'), { CAST } = await import('/world/office/crowd.js'), s = await (await import('/lib/goods.js')).hook(game), { people, kit, tower, items } = s, { CROWD = false, CLIP = 'idle', VIEWS = [0, 0.75, Math.PI / 2, Math.PI], WORN = [{ hat: 'cap' }], ONLY = null, NAME = 'fitting', LEVEL = 0, FOV = 13, SETS = null } = globalThis
const ids = ONLY ?? CAST.slice(0, 6), wide = 1.45, tall = 2.06, y0 = 4.2 + 0.5, z0 = 0, W = ids.length * wide, H = VIEWS.length * tall
for (const p of people.all.slice()) if (!p.you) people.drop(p); people.choose = () => {}; people.me.robot.group.visible = false
const all = VIEWS.flatMap((turn, row) => ids.map((id, i) => { const p = people.add({ cast: CAST.indexOf(id), at: new T.Vector3((i + 0.5) * wide - W / 2, y0 + (VIEWS.length - 1 - row) * tall, z0), turn, clip: CLIP, phase: i * 0.13, mood: 'happy', A: 0, half: Math.PI, zone: tower.hall, floor: 1 })
  if (!CROWD) { const r = kit.make(id); s.scene.add(r.group); r.place(p.at.x, z0, turn, p.at.y); r.play(CLIP, { fade: 0, from: p.phase }); r.feel('happy'); r.lookAt(null); r.who = p; p.robot = r; r.gone = 0 } return p }))
const was = people.draw.bind(people); people.draw = (dt, c) => { for (const p of all) if (p.robot) { p.robot.breath = 0; p.robot.group.visible = true; p.robot.update(dt) } was(dt, c) }
// as fine as from near, and nothing else in the picture
{ const add = items.add.bind(items); items.add = (id, o, c) => add(id, { ...o, level: LEVEL }, c) }
const keep = new Set([items.solid.group, items.glass.group, items.auras.herd.group, CROWD && people.crowd.group]), mirror = tower.mirror.bind(tower); tower.mirror = c => { mirror(c); for (const o of tower.group.children) if (!keep.has(o)) o.visible = false; s.lift.group && (s.lift.group.visible = false) }
const ratio = innerWidth / innerHeight, fov = FOV, far = Math.max(H, W / ratio) * 0.52 / Math.tan(fov / 2 * Math.PI / 180), mid = y0 + H / 2 - 0.12; s.view.own = c => { c.position.set(0, mid + far * 0.03, z0 + far); c.up.set(0, 1, 0); c.lookAt(0, mid, z0); c.fov = fov; c.updateProjectionMatrix() }
s.picture.focus.value = far; s.picture.blur.value = 0
for (const [k, w] of WORN.entries()) { all.forEach((p, i) => { p.worn = w === 'each' ? SETS[(i % ids.length) % SETS.length] : w }); step(14); const n = `${NAME}-${w === 'each' ? 'sets' : Object.values(w).join('+') || 'nothing'}`; await big(n); await pic(n) }
globalThis.notes = []; await done(NAME)

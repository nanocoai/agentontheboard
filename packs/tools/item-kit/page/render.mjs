// SPDX-License-Identifier: Apache-2.0
// Pictures from the BAKED GLBs: three's own GLTFLoader reads each file back (an independent importer, like Godot's),
// and the page renders shop icons (256 x 256, clear background, the item from the front and a little above) and the
// contact sheet (every model on a reference shape for its slot: a head for hats, a back for back items, a fist for
// smackers, the desk top, the default desk and chair, a person for scale; the axes mark the anchor).
// Look: NeutralToneMapping, sRGB, a RoomEnvironment reflection map, a key, a fill and a rim light.
import { fromB64 } from './util.mjs';

const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);

export async function parseGLB(GLTFLoader, b64) {
  const buf = fromB64(b64, Uint8Array).buffer, go = () => new Promise((res, rej) => new GLTFLoader().parse(buf.slice(0), '', res, rej));
  try { return await withTimeout(go(), 30000, 'GLTFLoader.parse'); }
  catch (e) { const cib = window.createImageBitmap; window.createImageBitmap = undefined; try { return await withTimeout(go(), 30000, 'GLTFLoader.parse (img)'); } finally { window.createImageBitmap = cib; } }
}

let R = null;
function renderer(THREE, RoomEnvironment, px) {
  if (!R) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05; r.setClearColor(0x000000, 0);
    const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    R = { r, env, px: 0 };
  }
  if (R.px !== px) { R.r.setSize(px, px, false); R.px = px; }
  return R;
}

function lights(THREE, scene) {
  scene.add(new THREE.HemisphereLight(0xe4ecff, 0x4a3c30, 0.9));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.1), fill = new THREE.DirectionalLight(0xd6e4ff, 0.6), rim = new THREE.DirectionalLight(0xcfe0ff, 1.1);
  scene.add(key, key.target, fill, fill.target, rim, rim.target);
  return { key, fill, rim };
}

// every vertex of the scene's meshes in world space (skinned meshes in their current pose)
function points(THREE, root, step = 1) {
  const out = [], v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || o.userData.ghost) return;
    const P = o.geometry.attributes.position, n = P.count, s = Math.max(1, Math.floor(step));
    for (let i = 0; i < n; i += s) { if (o.isSkinnedMesh) o.getVertexPosition(i, v); else v.fromBufferAttribute(P, i); out.push(v.clone().applyMatrix4(o.matrixWorld)); }
  });
  return out;
}

// place the camera along `dir` (unit, from the target) so the points fill `fill` of the frame (NDC half size)
function frame(THREE, cam, pts, dir, fill) {
  const box = new THREE.Box3().setFromPoints(pts), target = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  let D = Math.max(size.x, size.y, size.z, 0.05) * 2.5;
  const right = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3();
  for (let it = 0; it < 6; it++) {
    cam.position.copy(target).addScaledVector(dir, D); cam.lookAt(target); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const h = Math.tan((cam.fov * Math.PI) / 360) * D;
    right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
    target.addScaledVector(right, ((x0 + x1) / 2) * h).addScaledVector(up, ((y0 + y1) / 2) * h);
    D *= Math.max(x1 - x0, y1 - y0) / 2 / fill;
  }
  cam.position.copy(target).addScaledVector(dir, D); cam.lookAt(target); cam.updateMatrixWorld();
  return { target, D };
}

const viewDir = (THREE, yawDeg, pitchDeg) => { const y = (yawDeg * Math.PI) / 180, p = (pitchDeg * Math.PI) / 180; return new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).normalize(); };

function placeLights(THREE, L, cam, target, D) {
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3(0, 1, 0), back = cam.position.clone().sub(target).normalize();
  const at = (r, u, b) => target.clone().addScaledVector(right, r * D).addScaledVector(up, u * D).addScaledVector(back, b * D);
  L.key.position.copy(at(-0.7, 1.0, 0.8)); L.key.target.position.copy(target);
  L.fill.position.copy(at(1.0, 0.2, 0.6)); L.fill.target.position.copy(target);
  L.rim.position.copy(at(0.4, 0.8, -1.0)); L.rim.target.position.copy(target);
}

// a soft round shadow on the floor under a standing item (part of the icon, not of the model)
function shadowBlob(THREE, box) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,0.42)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const size = box.getSize(new THREE.Vector3()), m = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 1.3 + 0.01, size.z * 1.3 + 0.01), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.set((box.min.x + box.max.x) / 2, box.min.y + 0.0005, (box.min.z + box.max.z) / 2); m.userData.ghost = true; m.renderOrder = -1;
  return m;
}

// reference shapes for the contact sheet, by slot (see the header)
function ghost(THREE, kind, box) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x9aa6bf, roughness: 0.8, transparent: true, opacity: 0.28, depthWrite: false });
  const add = (geo, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.ghost = true; g.add(m); return m; };
  const person = (x) => { add(new THREE.CapsuleGeometry(0.3, 0.96, 6, 16), x, 0.78, 0); };
  const outline = (w, h, d, x, y, z) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: 0xc8d2e6, transparent: true, opacity: 0.8 })); l.position.set(x, y, z); l.userData.ghost = true; g.add(l); };
  if (kind === 'head') add(new THREE.SphereGeometry(0.25, 40, 24), 0, -0.25, 0);
  else if (kind === 'back') { add(new THREE.BoxGeometry(0.56, 0.72, 0.36), 0, -0.24, 0.18); add(new THREE.SphereGeometry(0.2, 32, 20), 0, 0.3, 0.18); }
  else if (kind === 'hand') add(new THREE.SphereGeometry(0.05, 24, 16), 0, 0, 0);
  else if (kind === 'desktop') add(new THREE.BoxGeometry(Math.max(0.5, box.max.x - box.min.x + 0.2), 0.04, Math.max(0.4, box.max.z - box.min.z + 0.2)), 0, -0.02, 0);
  else if (kind === 'floor') person(box.min.x - 0.45);
  else if (kind === 'desk') { outline(2.0, 0.78, 1.0, 0, 0.39, 0); add(new THREE.BoxGeometry(2.0, 0.055, 1.0), 0, 0.7525, 0); }
  else if (kind === 'chair') { add(new THREE.BoxGeometry(0.52, 0.132, 0.48), 0, 0.494, 0); add(new THREE.BoxGeometry(0.54, 0.5, 0.116), 0, 0.72, -0.248); outline(0.54, 0.97, 0.557, 0, 0.485, -0.0285); }
  else if (kind === 'wall') { add(new THREE.BoxGeometry(Math.max(3, box.max.x - box.min.x + 1.6), 3.0, 0.04), 0, 1.5, -0.02); person(box.min.x - 0.45); }
  // sport gear on the default cast's body (1.56 m): a shin and boot under the ankle, a mitten hand and forearm, the body
  // under a shirt (the origin at its hem) or a scarf (the origin at its height), a shelf under a trophy
  else if (kind === 'foot') { add(new THREE.CapsuleGeometry(0.047, 0.26, 6, 16), 0, 0.27, 0); const b = add(new THREE.BoxGeometry(0.164, 0.117, 0.234), 0, 0.0585, 0.044); b.scale.set(0.98, 0.98, 0.98); }
  else if (kind === 'mitt') { add(new THREE.SphereGeometry(0.078, 24, 16), 0.019, 0, 0); const a = add(new THREE.CapsuleGeometry(0.04, 0.2, 6, 16), -0.16, 0, 0); a.rotation.z = Math.PI / 2; }
  else if (kind === 'torso') { const b = add(new THREE.CapsuleGeometry(0.33, 0.62, 10, 32), 0, 0.53, 0); b.scale.set(1.08, 1, 1); }
  else if (kind === 'neck') { const b = add(new THREE.CapsuleGeometry(0.33, 0.62, 10, 32), 0, 0.02, 0); b.scale.set(1.08, 1, 1); }
  else if (kind === 'shelf') { add(new THREE.BoxGeometry(Math.max(0.5, box.max.x - box.min.x + 0.24), 0.03, 0.32), 0, -0.015, 0); add(new THREE.BoxGeometry(Math.max(0.5, box.max.x - box.min.x + 0.24), 0.62, 0.02), 0, 0.28, -0.17); }
  else if (kind === 'grip') add(new THREE.SphereGeometry(0.05, 24, 16), 0, 0.07, 0);
  return g;
}

// one model, rendered into a canvas of `px` pixels (cfg.view: yaw, pitch, fov, fill, tilt; cfg.shadow, cfg.ghost,
// cfg.axes; cfg.clip + cfg.t pose a skinned model)
async function draw(THREE, GLTFLoader, RoomEnvironment, cfg, px) {
  const { r, env } = renderer(THREE, RoomEnvironment, px), gltf = await parseGLB(GLTFLoader, window.__IN[cfg.glb]);
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = 0.85;
  const L = lights(THREE, scene), holder = new THREE.Group(), root = gltf.scene; holder.add(root); scene.add(holder);
  root.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });
  let mixer = null;
  if (cfg.clip) { mixer = new THREE.AnimationMixer(root); const c = gltf.animations.find((a) => a.name === cfg.clip); if (c) { mixer.clipAction(c).play(); mixer.setTime(cfg.t || 0); } }
  const view = { yaw: 30, pitch: 18, fov: 24, fill: 0.84, tilt: 0, ...(cfg.view || {}) };
  holder.rotation.z = (view.tilt * Math.PI) / 180; holder.updateMatrixWorld(true);
  const pts = points(THREE, holder, 1), box = new THREE.Box3().setFromPoints(pts);
  const framePts = [...pts];
  if (cfg.shadow) { // the blob's visible part joins the frame, so it never touches the edge of the icon
    const blob = shadowBlob(THREE, box), w = blob.geometry.parameters.width * 0.36, d = blob.geometry.parameters.height * 0.36, c = blob.position;
    scene.add(blob); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1.25], [0, -1.25], [1.25, 0], [-1.25, 0]]) framePts.push(new THREE.Vector3(c.x + sx * w, c.y, c.z + sz * d));
  }
  if (cfg.ghost) { const gh = ghost(THREE, cfg.ghost, box); scene.add(gh); if (cfg.ghostFrame) gh.traverse((o) => { if (o.isMesh) { o.updateMatrixWorld(true); const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 4) framePts.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); } }); }
  if (cfg.axes) { const a = new THREE.AxesHelper(cfg.axes); a.material.depthTest = false; a.renderOrder = 10; scene.add(a); }
  const cam = new THREE.PerspectiveCamera(view.fov, 1, 0.01, 200), f = frame(THREE, cam, framePts, viewDir(THREE, view.yaw, view.pitch), view.fill);
  cam.near = Math.max(0.005, f.D / 100); cam.far = f.D * 20; cam.updateProjectionMatrix();
  placeLights(THREE, L, cam, f.target, f.D);
  r.setClearColor(cfg.background ?? 0x000000, cfg.background != null ? 1 : 0);
  r.render(scene, cam);
  const stats = { meshes: 0, triangles: 0, materials: new Set(), box: { min: box.min.toArray(), max: box.max.toArray() } };
  root.traverse((o) => { if (o.isMesh) { stats.meshes++; const g = o.geometry; stats.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3; [].concat(o.material).forEach((m) => stats.materials.add(m.name)); } });
  stats.materials = [...stats.materials];
  scene.traverse((o) => { if (o.isMesh && o.userData.ghost) { o.geometry.dispose(); } });
  return { canvas: r.domElement, stats };
}

// a model as a new canvas of `size` px (clear background), rendered at twice the size and scaled down; cfg.glow
// { color, blur, strength } adds a soft halo of that colour around it (aura emblems)
export async function renderCanvas(THREE, GLTFLoader, RoomEnvironment, cfg) {
  const size = cfg.size || 256, { canvas, stats } = await draw(THREE, GLTFLoader, RoomEnvironment, cfg, size * 2);
  const out = document.createElement('canvas'); out.width = out.height = size; const g = out.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  if (cfg.glow) {
    const tint = document.createElement('canvas'); tint.width = tint.height = size; const t = tint.getContext('2d');
    t.drawImage(canvas, 0, 0, size, size); t.globalCompositeOperation = 'source-in'; t.fillStyle = cfg.glow.color; t.fillRect(0, 0, size, size);
    for (const [b, a] of [[cfg.glow.blur ?? 14, cfg.glow.strength ?? 0.9], [(cfg.glow.blur ?? 14) * 0.4, (cfg.glow.strength ?? 0.9) * 0.8]]) { g.save(); g.filter = `blur(${b}px)`; g.globalAlpha = Math.min(1, a); g.drawImage(tint, 0, 0); g.restore(); }
  }
  g.drawImage(canvas, 0, 0, size, size);
  return { canvas: out, stats };
}

// a shop icon: cfg.size px (256)
export async function renderIcon(THREE, GLTFLoader, RoomEnvironment, cfg) {
  const { canvas, stats } = await renderCanvas(THREE, GLTFLoader, RoomEnvironment, cfg);
  return { png: canvas.toDataURL('image/png'), stats };
}

// the contact sheet: cfg.cells [{ glb, label: [line, ...], view, ghost, axes }], cfg.cols, cfg.cell (px), cfg.title
export async function renderSheet(THREE, GLTFLoader, RoomEnvironment, cfg) {
  const cell = cfg.cell || 256, cols = cfg.cols || 8, rows = Math.ceil(cfg.cells.length / cols), head = 44, lab = 34;
  const sheet = document.createElement('canvas'); sheet.width = cell * cols; sheet.height = head + rows * (cell + lab);
  const o = sheet.getContext('2d'); o.fillStyle = '#1b1f2e'; o.fillRect(0, 0, sheet.width, sheet.height);
  o.font = 'bold 20px sans-serif'; o.fillStyle = '#ffffff'; o.fillText(cfg.title, 12, 28);
  const stats = [];
  for (let i = 0; i < cfg.cells.length; i++) {
    const c = cfg.cells[i], x = (i % cols) * cell, y = head + Math.floor(i / cols) * (cell + lab);
    const { canvas, stats: s } = await draw(THREE, GLTFLoader, RoomEnvironment, { ...c, background: 0x262b3d, ghostFrame: true }, cell * 2);
    o.drawImage(canvas, x + 1, y + 1, cell - 2, cell - 2); stats.push(s);
    o.font = 'bold 13px sans-serif'; o.fillStyle = '#ffffff'; o.fillText(c.label[0], x + 6, y + cell + 14);
    o.font = '11px sans-serif'; o.fillStyle = '#aab4cc'; o.fillText(c.label[1] || '', x + 6, y + cell + 28);
  }
  return { png: sheet.toDataURL('image/png'), stats, width: sheet.width, height: sheet.height };
}

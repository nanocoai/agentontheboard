// SPDX-License-Identifier: Apache-2.0
// Contact sheet from the BAKED GLB: three's own GLTFLoader reads the file back (an independent importer, like Godot's),
// an AnimationMixer plays its clips, and the face decal shows atlas tiles through a UV offset. Look: NeutralToneMapping,
// sRGB, a RoomEnvironment reflection map (material extras may lower it with envMapIntensity), sky light and a sun.
import { fromB64 } from './extract.mjs';

const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);

async function parseGLB(GLTFLoader, buf) {
  const go = () => new Promise((res, rej) => new GLTFLoader().parse(buf.slice(0), '', res, rej));
  try { return { gltf: await withTimeout(go(), 30000, 'GLTFLoader.parse'), path: 'GLTFLoader (ImageBitmap)' }; }
  catch (e) { // the async ImageBitmap path can hang in some headless builds; <img> textures are the usual cure
    const cib = window.createImageBitmap; window.createImageBitmap = undefined;
    try { return { gltf: await withTimeout(go(), 30000, 'GLTFLoader.parse (img)'), path: 'GLTFLoader (img textures)' }; } finally { window.createImageBitmap = cib; }
  }
}

// cfg: { glb: key in window.__IN, atlas: key in window.__IN (PNG data URL) or null, face: face.json's face block or null,
//        height (m), faceY (m, centre of the decal) or null, cells: [{ clip, t, view, label } | { tile, view, label } | { rest }], title,
//        hide: node names to leave out (optional) }
export async function renderPreview(THREE, GLTFLoader, RoomEnvironment, cfg) {
  const T = THREE, buf = fromB64(window.__IN[cfg.glb], Uint8Array).buffer;
  const { gltf, path } = await parseGLB(GLTFLoader, buf);
  const CW = 360, CH = 400, R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(CW, CH);
  R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.NeutralToneMapping;
  const scene = new T.Scene(); scene.background = new T.Color(0x2a2f45);
  const ENV = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = ENV;
  scene.add(new T.HemisphereLight(0xcfe3ff, 0x3a2a20, 1.2)); const sun = new T.DirectionalLight(0xffffff, 2.0); sun.position.set(3, 5, 4); scene.add(sun);
  const rim = new T.DirectionalLight(0xbfd4ff, 0.8); rim.position.set(-4, 3, -3); scene.add(rim);
  const root = gltf.scene; scene.add(root);
  let skinned = 0, faceMesh = null; const bones = new Set();
  root.traverse((o) => { if (o.isBone) o.userData.rest = { p: o.position.clone(), q: o.quaternion.clone() }; }); // the bind pose (T-pose)
  root.traverse((o) => {
    if (o.isSkinnedMesh) { skinned++; o.frustumCulled = false; o.skeleton.bones.forEach((b) => bones.add(b.name)); }
    if (o.isMesh && o.material) { const x = o.material.userData || {}; // the bake's material extras: render settings glTF has no field for
      if (x.envMapIntensity != null) o.material.envMapIntensity = x.envMapIntensity;
      if (x.polygonOffset) { o.material.polygonOffset = true; [o.material.polygonOffsetFactor, o.material.polygonOffsetUnits] = x.polygonOffset; }
      if (x.renderOrder) o.renderOrder = x.renderOrder; if (x.depthWrite === false) o.material.depthWrite = false;
      o.material.needsUpdate = true; }
    if (o.name === 'face' && o.isMesh) faceMesh = o;
    if ((cfg.hide || []).includes(o.name)) o.visible = false; // alternatives a client shows one at a time (an athlete's hair styles)
  });
  let atlas = null;
  if (cfg.atlas && faceMesh) {
    const img = new Image(); img.src = window.__IN[cfg.atlas]; await withTimeout(img.decode(), 20000, 'atlas decode');
    atlas = new T.Texture(img); atlas.flipY = false; atlas.colorSpace = T.SRGBColorSpace; atlas.wrapS = atlas.wrapT = T.ClampToEdgeWrapping;
    atlas.repeat.set(1 / cfg.face.columns, 1 / cfg.face.rows); atlas.needsUpdate = true;
  }
  const mixer = new T.AnimationMixer(root), clips = Object.fromEntries(gltf.animations.map((c) => [c.name, c]));
  const H = cfg.height, fy = cfg.faceY ?? 0.6 * H, cam = new T.PerspectiveCamera(30, CW / CH, 0.01, 50);
  const views = {
    w: [[0, 0.55 * H, 3.0 * H], [0, 0.5 * H, 0]], s: [[1.9 * H, 0.75 * H, 2.2 * H], [0, 0.5 * H, 0]], b: [[-1.2 * H, 0.7 * H, -2.6 * H], [0, 0.5 * H, 0]],
    q: [[1.5 * H, 0.65 * H, 2.4 * H], [0, 0.5 * H, 0]], p: [[3.6 * H, 0.8 * H, 0.4 * H], [0, 0.6 * H, 0]], // p: the left side, room for a pet's jump
    c: [[0.03 * H, fy + 0.02 * H, 1.0 * H], [0, fy, 0]], cs: [[0.6 * H, fy + 0.05 * H, 0.8 * H], [0, fy, 0]], cx: [[1.0 * H, fy + 0.02 * H, 0.05 * H], [0, fy, 0]], cb: [[-0.1 * H, fy + 0.05 * H, -1.0 * H], [0, fy, 0]],
  };
  const cols = 6, rows = Math.ceil(cfg.cells.length / cols), sheet = document.createElement('canvas'); sheet.width = CW * cols; sheet.height = CH * rows + 40;
  const o = sheet.getContext('2d'); o.fillStyle = '#1b1f2e'; o.fillRect(0, 0, sheet.width, sheet.height);
  o.font = 'bold 22px sans-serif'; o.fillStyle = '#fff'; o.fillText(cfg.title, 12, 28);
  const faceMat = faceMesh && faceMesh.material, faceMap0 = faceMat && faceMat.map;
  cfg.cells.forEach((c, i) => {
    mixer.stopAllAction();
    if (c.clip) { const a = mixer.clipAction(clips[c.clip]); a.reset().play(); mixer.setTime(c.t); }
    else if (c.rest) { root.traverse((b) => { if (b.isBone && b.userData.rest) { b.position.copy(b.userData.rest.p); b.quaternion.copy(b.userData.rest.q); } }); }
    else { const a = mixer.clipAction(clips.idle); a.reset().play(); mixer.setTime(0.4); }
    if (faceMat) { if (c.tile != null && atlas) { const k = c.tile; atlas.offset.set((k % cfg.face.columns) / cfg.face.columns, Math.floor(k / cfg.face.columns) / cfg.face.rows); faceMat.map = atlas; } else faceMat.map = faceMap0; }
    root.updateMatrixWorld(true);
    const [p, l] = views[c.view || 'w']; cam.position.set(...p); cam.lookAt(...l);
    R.render(scene, cam); const x = (i % cols) * CW, y = 40 + Math.floor(i / cols) * CH;
    o.drawImage(R.domElement, x, y); o.font = 'bold 20px sans-serif'; o.fillStyle = 'rgba(0,0,0,0.55)'; o.fillText(c.label, x + 11, y + 27); o.fillStyle = '#fff'; o.fillText(c.label, x + 10, y + 26);
  });
  const anim = gltf.animations.map((c) => ({ name: c.name, duration: +c.duration.toFixed(4), tracks: c.tracks.length }));
  return { png: sheet.toDataURL('image/png'), loader: path, skinned, bones: [...bones], animations: anim, faceNode: !!faceMesh };
}

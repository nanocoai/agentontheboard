// SPDX-License-Identifier: Apache-2.0
// Pets: a four-legged companion that follows a person around the office (the feed's avatar.companion). A pet has its
// own 8-bone skeleton and five moves. Its model space is a person's: 1.0 model unit is the pet's height, feet at y = 0,
// +y up, +x the front (the nose), +z the pet's right (the viewer's left when it faces you).
// Rig numbers (model units):
//   body [x, y]          the body bone: it carries head, tail and legs (the trunk turns about it)
//   head [x, y]          the neck: the head looks round and nods about it
//   tail [x, y]          where the tail leaves the body
//   legTop               the height of the legs' pivots (shoulders and hips)
//   legFront, legBack    x of the front and the back legs
//   legSide              |z| of the legs
// Every pet bone turns in Euler order ZYX: rotation.z pitches (positive lifts the nose, swings a hanging foot forward
// and lowers a tail that points back), rotation.y turns to the pet's left, rotation.x rolls to the pet's right.
import { smooth } from './moves.mjs';

export const PET_BONE_NAMES = ['root', 'body', 'head', 'tail', 'legFL', 'legFR', 'legBL', 'legBR'];
export const PET_RIG_DEFAULTS = { body: [0, 0.32], head: [0.24, 0.55], tail: [-0.3, 0.47], legTop: 0.32, legFront: 0.2, legBack: -0.2, legSide: 0.1 };
export const PET_DEFAULT_SCALE = 0.6; // metres per model unit: a pet about knee high next to the default cast (1.56 m)
export const petRigWith = (r = {}) => ({ ...PET_RIG_DEFAULTS, ...r });

// [name, parent, world bind position]
export function petLayout(R) {
  return [
    ['root', null, [0, 0, 0]],
    ['body', 'root', [R.body[0], R.body[1], 0]],
    ['head', 'body', [R.head[0], R.head[1], 0]],
    ['tail', 'body', [R.tail[0], R.tail[1], 0]],
    ['legFL', 'body', [R.legFront, R.legTop, -R.legSide]], ['legFR', 'body', [R.legFront, R.legTop, R.legSide]],
    ['legBL', 'body', [R.legBack, R.legTop, -R.legSide]], ['legBR', 'body', [R.legBack, R.legTop, R.legSide]],
  ];
}

// three.js bones at bind (standing square, no rotations): { bones: {name: Bone}, list: [Bone] in PET_BONE_NAMES order, world }
export function makePetSkeleton(THREE, R) {
  const bones = {}, list = [], world = {};
  for (const [name, parent, p] of petLayout(R)) {
    const b = new THREE.Bone(); b.name = name; b.rotation.order = 'ZYX'; list.push(b); bones[name] = b; world[name] = p;
    const pp = parent ? world[parent] : [0, 0, 0];
    b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    if (parent) bones[parent].add(b);
  }
  return { bones, list, world };
}

// ---- moves: functions of time t (seconds) on the bones; b.y0 is the body bone's rest height ----
// Looping moves fit a whole number of every wave into their length, so the loop has no seam. The trot is one cycle at
// full pace: a client plays it slower for a slower pet (the web office's dog: 6 + 3 x speed radians a second, speed in
// m/s up to 3).
const TAU = Math.PI * 2, sin = Math.sin, clamp01 = (k) => Math.min(1, Math.max(0, k));
const legs = (b, f) => { b.legFL.rotation.z = f.FL; b.legFR.rotation.z = f.FR; b.legBL.rotation.z = f.BL; b.legBR.rotation.z = f.BR; };
const tailUp = (b, lift, wag) => { b.tail.rotation.z = -lift; b.tail.rotation.y = wag; };
export const PET_WALK_CYCLE = 0.4; // seconds for one trot cycle at full pace

export const PET_MOVES = {
  idle: { dur: 8, f(b, t) { const p = TAU * t / 8; // breathes, looks round slowly with a head tilt, wags
    b.body.position.y = b.y0 + 0.006 * sin(3 * p);
    b.head.rotation.set(0.12 * sin(p + 1.3), 0.35 * sin(p), 0);
    tailUp(b, 0.35 + 0.08 * sin(8 * p), 0.6 * sin(17 * p)); } },
  walk: { dur: PET_WALK_CYCLE, f(b, t) { const p = TAU * t / PET_WALK_CYCLE, s = sin(p); // a trot: diagonal legs together
    legs(b, { FR: -0.55 * s, BL: -0.55 * s, FL: 0.55 * s, BR: 0.55 * s });
    b.body.position.y = b.y0 + 0.025 * Math.abs(s); b.body.rotation.x = 0.04 * s;
    b.head.rotation.z = -0.05 * sin(2 * p);
    tailUp(b, 0.35 + 0.05 * sin(2 * p), 0.45 * s); } },
  sit: { dur: 4, f(b, t) { const p = TAU * t / 4, R = b.rig; // sits back: the hips come down, the tail sweeps the floor
    // the hips drop to a third of the leg length while the front feet stay on the floor with the front legs straight
    // down: the trunk tips nose up by a, and the back legs reach forward to the floor
    const fx = R.legFront - R.body[0], bx = R.legBack - R.body[0], ly = R.legTop - R.body[1], hip = 0.35 * R.legTop;
    const a = Math.asin(Math.min(0.9, (R.legTop - hip) / (fx - bx))), drop = R.body[1] + fx * sin(a) + ly * Math.cos(a) - R.legTop;
    b.body.position.y = b.y0 - drop + 0.004 * sin(2 * p); b.body.rotation.z = a;
    const back = Math.acos(hip / R.legTop) - a;
    legs(b, { FL: -a, FR: -a, BL: back, BR: back });
    b.head.rotation.set(0.1 * sin(p), 0, -0.6 * a);
    tailUp(b, -0.3, 0.5 * sin(6 * p)); } },
  jump: { dur: 0.9, f(b, t) { const hop = sin(clamp01(t / 0.9) * Math.PI); // straight up at something only it can see
    b.body.position.y = b.y0 + 0.55 * hop; b.body.rotation.z = 0.4 * hop; b.head.rotation.z = 0.6 * hop;
    legs(b, { FL: 0.9 * hop, FR: 0.9 * hop, BL: -0.8 * hop, BR: -0.8 * hop });
    tailUp(b, 0.35, 0.8 * sin(25 * t)); } },
  snap: { dur: 0.6, f(b, t) { const k = clamp01(t / 0.6); // the head shoots up and bites the air twice
    b.head.rotation.z = 0.7 * sin(k * Math.PI) - 0.12 * sin(k * Math.PI * 4); b.body.rotation.z = 0.15 * sin(k * Math.PI);
    tailUp(b, 0.35 + 0.08 * sin(6.5 * t), 0.6 * sin(13 * t)); } },
};
export const PET_MOVE_NAMES = ['idle', 'walk', 'sit', 'jump', 'snap'];
export const PET_ONE_SHOT = ['jump', 'snap'];
// the tricks a pet does in turn while it waits by its person; a pack may give lines for after a trick (lines.trick)
export const PET_TRICKS = ['jump', 'snap'];

// Pose the 8 bones for move `name` at time t.
export function petPose(bones, rig, name, t) {
  for (const b of Object.values(bones)) b.rotation.set(0, 0, 0);
  bones.body.position.set(rig.body[0], rig.body[1], 0);
  PET_MOVES[name].f({ ...bones, y0: rig.body[1], rig }, t);
}
// Sample a move at fps into an AnimationClip: one quaternion track per bone except root, plus body.position.
export function makePetClip(THREE, bones, rig, name, fps = 30) {
  const { dur } = PET_MOVES[name], N = Math.round(dur * fps) + 1, times = [], rot = {}, pos = [];
  for (const k of PET_BONE_NAMES) rot[k] = [];
  for (let f = 0; f < N; f++) {
    const t = f / fps; times.push(t); petPose(bones, rig, name, t);
    for (const k of PET_BONE_NAMES) rot[k].push(...bones[k].quaternion.toArray());
    pos.push(...bones.body.position.toArray());
  }
  const tracks = PET_BONE_NAMES.filter((k) => k !== 'root').map((k) => new THREE.QuaternionKeyframeTrack(k + '.quaternion', times, rot[k]));
  tracks.push(new THREE.VectorKeyframeTrack('body.position', times, pos));
  petPose(bones, rig, 'idle', 0);
  return new THREE.AnimationClip(name, dur, tracks);
}

// ---- the mesh route for pets: one textured mesh of an animal standing square becomes a skinned pet ----
// The mesh is turned by rig.turn (radians about y, after the module's `facing`) until its nose points to +x, then
// normalized to 1.0 tall (feet at y = 0, centred in x and z). Each vertex is skinned by soft regions: the head in front
// of and above the neck (blended over headBlend [x, y]), the tail behind and above its base (blended over tailBlend in
// x), the legs below legTop (blended over legBlend above it; front legs are those ahead of frontX), the rest the body.
// Leg pivots default to 0.55 of the half length ahead and behind and 0.45 of the half width to the sides.
export const PET_MESH_DEFAULTS = { turn: 0, headBlend: [0.06, 0.06], tailBlend: 0.05, legBlend: 0.05, frontX: 0 };

// geometry: BufferGeometry with position, uv, index (normals are recomputed). Returns { geometry (skinned), bones, list, rig }.
export function buildPetFromMesh(THREE, geometry, def) {
  const given = def.rig || {}, M = { ...PET_MESH_DEFAULTS, ...given };
  geometry.computeVertexNormals();
  if (M.turn) geometry.rotateY(M.turn);
  geometry.computeBoundingBox(); let bb = geometry.boundingBox; const s = 1 / (bb.max.y - bb.min.y);
  geometry.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); geometry.scale(s, s, s);
  geometry.computeBoundingBox(); bb = geometry.boundingBox;
  const k = (v) => +v.toFixed(4), legTop = given.legTop ?? PET_RIG_DEFAULTS.legTop;
  const R = petRigWith({ body: [0, legTop], legFront: k(bb.max.x * 0.55), legBack: k(bb.min.x * 0.55), legSide: k(bb.max.z * 0.45), ...given });
  const [hx, hy] = R.head, [tx, ty] = R.tail, [hbx, hby] = M.headBlend, tbx = M.tailBlend, P = geometry.attributes.position, n = P.count;
  const { bones, list } = makePetSkeleton(THREE, R), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    // the head: ahead of the neck and above it, and anything high up in front (the back of the skull)
    const wh = smooth(hx - hbx, hx + hbx, x) * smooth(hy - hby, hy + hby * 0.5, y) + smooth(hy + 0.12, hy + 0.2, y) * smooth(hx - 0.2, hx - 0.1, x);
    const wt = smooth(tx + tbx, tx - tbx, x) * smooth(ty - 0.06, ty + 0.02, y);
    const wl = smooth(R.legTop + M.legBlend, R.legTop - M.legBlend * 0.5, y);
    const leg = 4 + (x > M.frontX ? 0 : 2) + (z > 0 ? 1 : 0); // legFL, legFR, legBL, legBR
    const a = Math.min(1, wh), c = Math.min(1 - a, wt), l = Math.min(1 - a - c, wl);
    si.set([2, 3, leg, 1], i * 4); sw.set([a, c, l, 1 - a - c - l], i * 4);
  }
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return { geometry, bones, list, rig: R };
}

// SPDX-License-Identifier: Apache-2.0
// The 13-bone skeleton every Agent Office character shares, placed from a few rig numbers (model units: 1.0 = the
// character's height, feet at y = 0, +x = front, +y = up, +z = the viewer's left).
//   pelvis [x, y, z]   the pelvis and the body bone (the body bone carries head and torso and binds at the pelvis)
//   hipZ, kneeY        the legs: hips at pelvis height, +-hipZ to the sides; knees at kneeY (no foot bone)
//   armX, armY         the shoulder line (both arms are level along z in the bind pose: a T-pose)
//   sh, el, hand       |z| of shoulder, elbow and hand. The free arm is on -z (armS, armE, hand), the prop arm on +z
//                      (cardS, cardE, cards)
//   rest               how far the arms hang below level at rest (radians, 1.25 by default)
//   propBend           the prop arm's elbow bend at rest (0 = hanging straight; 1.35 holds a prop up in front)
export const BONE_NAMES = ['root', 'pelvis', 'body', 'hipL', 'kneeL', 'hipR', 'kneeR', 'armS', 'armE', 'cardS', 'cardE', 'cards', 'hand'];
// The classroom's characters (rig.school) have one bone more, `skirt`: on the pelvis, where the pelvis binds, so standing
// a skirt on it moves as on the pelvis. The seated moves lift it (rig/moves.mjs SCHOOL_SEAT.skirt, a position key in
// each clip), so a skirt's or a pinafore's back and sides rest on the chair's seat instead of hanging through it.
export const SCHOOL_BONE_NAMES = [...BONE_NAMES, 'skirt'];
export const boneNamesOf = (R) => (R && R.school ? SCHOOL_BONE_NAMES : BONE_NAMES);

export const RIG_DEFAULTS = { pelvis: [0, 0.22, 0], hipZ: 0.085, kneeY: 0.11, armX: 0, armY: 0.5, sh: 0.3, el: 0.43, hand: 0.57, rest: 1.25, propBend: 0 };

// [name, parent, world bind position]
export function boneLayout(R) {
  const P = R.pelvis, L = [
    ['root', null, [0, 0, 0]],
    ['pelvis', 'root', P],
    ['body', 'pelvis', P],
    ['hipL', 'pelvis', [0, P[1], R.hipZ]], ['kneeL', 'hipL', [0, R.kneeY, R.hipZ]],
    ['hipR', 'pelvis', [0, P[1], -R.hipZ]], ['kneeR', 'hipR', [0, R.kneeY, -R.hipZ]],
    ['armS', 'body', [R.armX, R.armY, -R.sh]], ['armE', 'armS', [R.armX, R.armY, -R.el]],
    ['cardS', 'body', [R.armX, R.armY, R.sh]], ['cardE', 'cardS', [R.armX, R.armY, R.el]], ['cards', 'cardE', [R.armX, R.armY, R.hand]],
    ['hand', 'armE', [R.armX, R.armY, -R.hand]],
  ];
  if (R.school) L.push(['skirt', 'pelvis', P]);
  return L;
}

// three.js bones at bind (T-pose, no rotations): { bones: {name: Bone}, list: [Bone] in boneNamesOf(R) order, world: {name: [x,y,z]} }
export function makeSkeleton(THREE, R) {
  const L = boneLayout(R), bones = {}, list = [], world = {};
  for (const [name, parent, p] of L) {
    const b = new THREE.Bone(); b.name = name; list.push(b); bones[name] = b; world[name] = p;
    const pp = parent ? world[parent] : [0, 0, 0];
    b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    if (parent) bones[parent].add(b);
  }
  for (const k of ['armS', 'armE', 'cardS', 'cardE']) bones[k].rotation.order = 'ZYX';
  return { bones, list, world };
}

export const rigWith = (r = {}) => ({ ...RIG_DEFAULTS, ...r });

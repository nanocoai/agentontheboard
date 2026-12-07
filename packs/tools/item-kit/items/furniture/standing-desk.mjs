// SPDX-License-Identifier: Apache-2.0
// Standing desk: a pale birch top raised on two telescopic graphite legs with long feet, a cable spine down to the
// floor, and a control paddle with a glowing height display. It brings its own monitor (on an arm) and keyboard.
// 2.0 m wide and 1.0 m deep like the standard desk, the top at 0.92 m (`top`: desk items stand on it).
// Desk set anchor: the origin is the middle of the desk's bottom at the floor; the front (+Z) faces the person.
import { keyboard, monitor } from '../_lib/desk-parts.mjs';

export default {
  id: 'standing-desk', name: 'Standing desk', kind: 'other', slot: 'deskset', rarity: 'epic', colour: '#3fcf9f', order: 2, anchor: 'bottom',
  top: 0.92, hides: ['monitor', 'keyboard'],
  description: 'Two quiet motors lift the top to standing height. A glowing panel shows how high.',
  motion: [{ material: 'code', prop: 'glow', wave: 'sine', amp: 0.2, freq: 1.6 }],
  build(THREE, k) {
    const birch = k.mat.wood('birch', 0xdcc29a, { roughness: 0.45 }), frame = k.mat.satin('frame', 0x3a3f4a, { roughness: 0.35, metalness: 0.45 }),
      dark = k.mat.satin('dark', 0x23262d, { roughness: 0.42 }), face = k.mat.glow('screen', 0x16203c, 0.9), code = k.mat.glow('code', 0x5cf2b0, 1.4),
      keys = k.mat.plastic('keys', 0xf3efe6, { roughness: 0.4 }), rubber = k.mat.rubber('pads', 0x1c1e23);
    const TOP = 0.92, T = 0.04, UNDER = TOP - T;
    k.add(birch, k.box([2.0, T, 1.0], { r: 0.022, seg: 2, at: [0, TOP - T / 2, 0] }), { crease: 40 });
    for (const s of [-1, 1]) {
      const x = s * 0.78;
      k.add(frame, k.box([0.09, 0.04, 0.78], { r: 0.014, seg: 2, at: [x, 0.032, 0] }), { crease: 40 }); // the foot
      for (const z of [-0.34, 0.34]) k.add(rubber, k.cyl(0.022, 0.012, { seg: 16, at: [x, 0.006, z] }));
      k.add(frame, k.box([0.095, 0.48, 0.07], { r: 0.01, seg: 1, at: [x, 0.05 + 0.24, 0] }), { crease: 40 }); // the outer tube
      k.add(frame, k.box([0.078, UNDER - 0.5, 0.055], { r: 0.008, seg: 1, at: [x, 0.5 + (UNDER - 0.5) / 2, 0] }), { crease: 40 }); // the inner tube
      k.add(dark, k.box([0.1, 0.012, 0.075], { r: 0.004, seg: 1, at: [x, 0.534, 0] }), { crease: 40 }); // the seam between them
      k.add(frame, k.box([0.07, 0.035, 0.86], { r: 0.008, seg: 1, at: [x, UNDER - 0.0175, 0] }), { crease: 40 }); // the rail under the top
    }
    k.add(frame, k.box([1.5, 0.05, 0.05], { r: 0.01, seg: 1, at: [0, UNDER - 0.03, -0.05] }), { crease: 40 }); // the crossbar
    // the control paddle under the front edge, with a glowing height display and two buttons
    k.add(dark, k.box([0.17, 0.028, 0.07], { r: 0.01, seg: 2, at: [0.62, UNDER - 0.012, 0.47] }), { crease: 40 });
    k.add(code, k.box([0.05, 0.012, 0.003], { at: [0.59, UNDER - 0.012, 0.506] }));
    for (const x of [0.66, 0.685]) k.add(keys, k.cyl(0.008, 0.006, { axis: 'z', seg: 12, at: [x, UNDER - 0.012, 0.507] }));
    // a cable spine from the top down to the floor at the back
    const spine = [[-0.55, UNDER, -0.36], [-0.56, 0.6, -0.4], [-0.6, 0.25, -0.38], [-0.66, 0.02, -0.3]];
    k.add(frame, k.sweep(spine, 0.016, { seg: 24, radial: 8, caps: 'flat' }), { crease: 60 });
    const curve = new THREE.CatmullRomCurve3(spine.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    for (let i = 1; i < 10; i++) { const p = curve.getPointAt(i / 10), t = curve.getTangentAt(i / 10); const g = k.torus(0.019, 0.006, { radial: 5, tubular: 10 });
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), t)); g.translate(p.x, p.y, p.z); k.add(dark, g, { crease: 60 }); }
    // its own monitor (on an arm from a clamp at the back edge) and keyboard
    monitor(k, THREE, { body: dark, face, code, stand: frame }, { top: TOP, arm: { back: -0.34 } });
    keyboard(k, THREE, { case: dark, keys }, { top: TOP });
  },
};

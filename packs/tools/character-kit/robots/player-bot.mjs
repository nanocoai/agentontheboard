// SPDX-License-Identifier: Apache-2.0
// player-bot: the sport worlds' player, a small and funny robot of the office's bot family (spec/docs/packs.md
// "Athletes"). A big round head with the office bots' light face screen, ear lights and an antenna ball, on a small
// body in the athletes' kit: the shirt with its number, shorts, socks and boots; steel hose arms with big round mitts,
// short legs in big boots. The shell is white plastic (`body`); the kit is the athletes' (robot-kit.mjs), so a client
// dresses it as it dressed the athletes. 1.0 = 1.2 m: the top of the head (the antenna's ball reaches 1.34 m).
//
// For a client (face.json `looks`): `robot` (the palette's skin, hands and wrists cells keep the bake's colours),
// `accent` (the ear lights and the antenna's ball: the palette's `accent` cell, lit by its glow picture; a client
// colours it per person), `antenna` (the antenna's node: any hat takes it down), `skirt` (the padel skirt's node,
// hidden unless a kit has one). The face screen, the steel and the screen's rubber ring are palette cells too, so a
// robot draws five surfaces: its shell, the shirt, the palette, the antenna (the palette) and the face.
import { FACE_INK, faceLayout, profile } from '../bots/common.mjs';
import { ATHLETE_MOVES } from '../rig/moves.mjs';
import * as K from './robot-kit.mjs';

export const SCALE = 1.2;
const HC = [0, 0.775, 0], HA = [0.205, 0.225, 0.24], HN = 2.4; // the head: a rounded ball, a little wider than deep
const headR = K.superR(HA, HN);
const inHead = (x, y, z) => { const v = [x - HC[0], y - HC[1], z - HC[2]], l = Math.hypot(...v); return l < 1e-9 || l < headR(v.map((q) => q / l)); };
const headSurf = K.frontSurf(inHead, HC[0], HC[0] + 0.4, HC[0] - 0.05);
const FACE_C = 0.785, FACE_H = 0.132;
const HEM = 0.225, NECK = 0.52;
const RIG = { pelvis: [0, 0.235, 0], hipZ: 0.075, kneeY: 0.12, armX: 0, armY: 0.455, sh: 0.158, el: 0.258, hand: 0.358, rest: 1.25, propBend: 0 };

// the shirt: a small round body, a little fuller at the chest, round shoulders up to the collar
const W = profile([[0.148, HEM], [0.147, 0.26], [0.143, 0.32], [0.15, 0.4], [0.148, 0.45], [0.132, 0.48], [0.1, 0.5], [0.062, NECK]]);
const D = profile([[0.112, HEM], [0.11, 0.26], [0.108, 0.32], [0.113, 0.4], [0.108, 0.45], [0.098, 0.48], [0.078, 0.5], [0.052, NECK]]);
const TORSO = { y0: HEM, y1: NECK, w: W, d: D, cx: () => 0.004 };
// the robot's own colours: where a person's skin would show, and its own parts (the accent: the bake's and the
// preview's; a client colours it per person)
const COLOURS = { skin: '#dfe3e8', hands: '#f7f7f5', wrists: '#c7ccd4', screen: '#f6fbfc', steel: '#c9ced6', rubber: '#30343c', accent: '#56e3ff' };
const GLOW = 2.4; // the accent lights' strength

// the shorts (their seat, and the skirt round it)
const SHORTS_Y0 = 0.185, SHORTS_Y1 = 0.29, LEG_Y0 = 0.152;
const SW = profile([[0.004, SHORTS_Y0], [0.128, 0.195], [0.138, 0.215], [0.138, 0.235], [0.133, 0.26], [0.122, SHORTS_Y1]]);
const SD = profile([[0.004, SHORTS_Y0], [0.085, 0.195], [0.092, 0.215], [0.092, 0.235], [0.088, 0.26], [0.08, SHORTS_Y1]]);

// the looks block (face.json): the palette, the shirt's measures (the loft's sections, measured here in Node), robot: true
const T = K.perimeterOf(TORSO);
const BIG_Y = HEM + (NECK - HEM) * 0.5, SMALL_Y = 0.405;
const LOOKS = K.looksOf({ scale: SCALE, torso: T, hem: HEM, top: NECK, bigY: BIG_Y, smallY: SMALL_Y, frontRoom: 0.47 - HEM,
  colours: { ...K.KIT_COLOURS, ...COLOURS },
  extra: {
    accent: { cell: 'accent', energy: GLOW, note: 'the ear lights and the antenna\'s ball: a palette cell that glows (the palette\'s glow picture lights it alone, at this energy); a client colours it per person, and its glow' },
    antenna: 'antenna', // the antenna's node (items: its top_m); any hat hides it and sits on the head
    skirt: 'skirt', // the padel skirt's node: hidden unless a kit has one (palette cells shorts and shorts_trim)
  } });

export default {
  id: 'player-bot',
  colour: '#56e3ff',
  scale: SCALE,
  rig: RIG,
  face: { ...faceLayout(FACE_C, FACE_H, { eyeW: +(0.36 * FACE_H).toFixed(4), eyeH: +(0.64 * FACE_H).toFixed(4) }), eyes: 'oval', ...FACE_INK },
  looks: LOOKS,
  moves: ATHLETE_MOVES,
  racketHand: 'right', // the racket moves played mirrored, the racket in the right hand (rig/moves.mjs RACKET_MOVES; face.json)
  previewHide: ['skirt'],
  build(THREE, kit) {
    const { mat } = kit, parts = [], R = kit.rig;
    const M = K.kitMaterials(THREE, kit, { ...COLOURS, glow: GLOW });
    const shell = mat.plastic('body', 0xf3f5f7);
    const P = (g, cell) => K.paint(THREE, g, cell); // the robot's own parts: palette cells (screen, steel, rubber, accent)

    // the head: the shell, the screen (a raised panel that bulges a little, like the office bots'), a rubber bezel
    parts.push(kit.rigid(K.blob(THREE, HC, headR, { w: 64, h: 44 }), shell, 'body'));
    const bulge = (y, z) => 0.022 * Math.max(0, 1 - (z / 0.2) ** 2) * Math.max(0, 1 - ((y - FACE_C) / 0.19) ** 2);
    const fp = kit.facePlate(THREE, (y, z) => headSurf(y, z) + bulge(y, z), { yc: FACE_C, h: 0.31, w: 0.35, corner: 3.4, lift: 0.01, depth: 0.04, seg: 88, rings: 16 });
    parts.push(kit.rigid(P(fp.geometry, 'screen'), M.palette, 'body'));
    { // the bezel: a soft rubber ring round the screen's edge
      const pts = [], N = 72, e = 2 / 3.4;
      for (let j = 0; j < N; j++) { const th = (j / N) * Math.PI * 2, s = Math.sin(th), c = Math.cos(th), y = FACE_C + 0.155 * 1.02 * Math.sign(s) * Math.abs(s) ** e, z = 0.175 * 1.02 * Math.sign(c) * Math.abs(c) ** e; pts.push([headSurf(y, z) + 0.004, y, z]); }
      parts.push(kit.rigid(P(kit.tube(THREE, pts, 0.0085, { segs: 144, radial: 10, closed: true }), 'rubber'), M.palette, 'body'));
    }
    // ear bolts with a light (the accent), the neck
    for (const s of [-1, 1]) {
      parts.push(kit.rigid(P(kit.cylinder(THREE, [0, HC[1], s * (HA[2] + 0.006)], 0.05, 0.05, 0.04, { axis: 'z', radial: 36 }), 'steel'), M.palette, 'body'));
      parts.push(kit.rigid(P(kit.cylinder(THREE, [0, HC[1], s * (HA[2] + 0.028)], 0.027, 0.027, 0.008, { axis: 'z', radial: 28 }), 'accent'), M.palette, 'body'));
    }
    parts.push(kit.rigid(P(kit.cylinder(THREE, [0, 0.548, 0], 0.052, 0.058, 0.07, { radial: 36 }), 'steel'), M.palette, 'body'));

    // the antenna (its own node, so a hat can hide it): a steel stalk from the top of the head and a glowing ball
    const antenna = new THREE.Group();
    antenna.add(new THREE.Mesh(P(kit.cylinder(THREE, [-0.02, 1.03, 0], 0.008, 0.012, 0.075, { radial: 16 }), 'steel'), M.palette));
    antenna.add(new THREE.Mesh(P(kit.sphere(THREE, [-0.02, 1.083, 0], 0.03, { w: 24, h: 16 }), 'accent'), M.palette));

    // the kit: the shirt (with the collar), short sleeves, steel hose arms with round mitts, shorts, legs, socks, boots
    const torso = K.shirt(THREE, kit, M, parts, TORSO, { waist: [0.27, 0.38] });
    K.sleeves(THREE, kit, M, parts, { z0: R.sh - 0.035, z1: R.sh + 0.062, r: 0.049, cap: 0.052, y: R.armY, x: R.armX });
    K.arms(THREE, kit, M, parts, 'steel', { q0: R.sh + 0.02, r0: 0.026, r1: 0.022, wristBack: 0.046, wristR: 0.032, wristW: 0.026, hand: [0.056, 0.05, 0.06], handOut: 0.018, thumb: 0.024 });
    K.shorts(THREE, kit, M, parts, { y0: SHORTS_Y0, y1: SHORTS_Y1, SW, SD, legY0: LEG_Y0, legY1: 0.245, legZ: R.hipZ + 0.004, legR: (q) => 0.064 + 0.002 * (q / 0.093) });
    const legR = profile([[0.033, 0.06], [0.037, 0.085], [0.041, 0.11], [0.042, 0.13], [0.042, 0.15]]);
    K.legs(THREE, kit, M, parts, 'steel', { top: 0.205, sockTop: 0.15, bandH: 0.016, ankleY0: 0.058, ankleY1: 0.078, legR, hoseR: 0.03,
      boot: { len: 0.086, w: 0.047, h: 0.042, x: 0.028, collarR: 0.041, collarTop: 0.08, trimR: 0.005 } });

    // the padel skirt over the shorts (hidden unless a kit has one): from under the shirt's hem to 2 cm below the
    // shorts' legs, wide enough at its hem for the legs' stride
    const skirt = K.skirt(THREE, M, { y0: HEM - 0.012, y1: LEG_Y0 - 0.017, w0: 0.143, d0: 0.097, w1: 0.172, d1: 0.128 });
    return { parts, faceSurface: fp.surf, shirt: torso,
      attach: [{ name: 'antenna', bone: 'body', object: antenna }, { name: 'skirt', bone: 'pelvis', object: skirt }] };
  },
};

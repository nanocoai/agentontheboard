// SPDX-License-Identifier: Apache-2.0
// The move library. Every move is a function of time t (seconds) written on a few proxies and bones:
//   armS / armE   the free arm (on -z): armS.rotation.x lifts it sideways, .y turns it forward around the body, .z swings
//                 it forward; armE.rotation.z bends the elbow
//   cards / cardE the prop arm (on +z): cards.rotation.x (negative lifts), .y, .z; cardE.rotation.z adds elbow bend
//   body          rotation (x: side tilt, y: turn, z: lean, positive = back)
//   hipL/hipR/kneeL/kneeR  rotation.z (hip swing forward, knee bend negative)
//   pelvis        position (b.y0 / b.z0 = the rest height and side offset)
// pose() maps the proxies onto the 13 bones; makeClip() samples a move into a three.js AnimationClip.
// Arms rest hanging down (rig.rest radians below the T-pose); rig.propBend bends the prop arm's elbow at rest.
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, max = Math.max;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3), lerp = (a, b, k) => a + (b - a) * k;
const D2R = Math.PI / 180;

export const MOVES = {
  // ---- the 12 rig moves ----
  idle: { dur: 2.4, f(b, t) { const p = TAU * t / 2.4;
    b.pelvis.position.y = b.y0 + 0.005 * sin(2 * p); b.body.rotation.x = 0.035 * sin(p); b.body.rotation.z = 0.02 * sin(2 * p + 1);
    b.armS.rotation.z = 0.08 * sin(p + 0.5); b.armS.rotation.x = 0.06 + 0.04 * sin(2 * p); b.armE.rotation.z = 0.12 + 0.06 * sin(p);
    b.cards.rotation.z = 0.05 * sin(p + 2); b.cards.rotation.x = -0.03 * sin(2 * p); } },
  walk: { dur: 0.9, f(b, t) { const p = TAU * t / 0.9;
    b.hipL.rotation.z = 0.5 * sin(p); b.hipR.rotation.z = -0.5 * sin(p);
    b.kneeL.rotation.z = -0.8 * max(0, sin(p + 1.9)); b.kneeR.rotation.z = -0.8 * max(0, sin(p + 1.9 + Math.PI));
    b.pelvis.position.y = b.y0 + 0.014 * Math.abs(cos(p)) - 0.01;
    b.body.rotation.x = 0.07 * sin(p); b.body.rotation.y = 0.07 * sin(p); b.body.rotation.z = -0.07;
    b.armS.rotation.z = 0.55 * sin(p); b.armS.rotation.x = 0.12; b.armE.rotation.z = 0.35 + 0.25 * sin(p);
    b.cards.rotation.z = -0.18 * sin(p); b.cards.rotation.x = -0.05; } },
  cheer: { dur: 1.6, f(b, t) { const p = (t % 1.6) / 1.6, hop = max(0, sin(TAU * p * 2 - 0.4)), crouch = max(0, -sin(TAU * p * 2 - 0.4));
    b.pelvis.position.y = b.y0 + 0.09 * hop - 0.035 * crouch;
    b.hipL.rotation.z = b.hipR.rotation.z = 0.35 * crouch + 0.25 * hop; b.kneeL.rotation.z = b.kneeR.rotation.z = -(0.7 * crouch + 0.5 * hop);
    b.body.rotation.z = 0.1 * hop - 0.1 * crouch; b.body.rotation.x = 0.05 * sin(TAU * p);
    b.armS.rotation.x = 1.35 + 0.35 * sin(TAU * p * 4); b.armE.rotation.z = 0.3 + 0.3 * sin(TAU * p * 4);
    b.cards.rotation.x = -0.55 - 0.2 * sin(TAU * p * 4); b.cards.rotation.y = 0.2 * sin(TAU * p * 4); } },
  complain: { dur: 2.0, f(b, t) { const p = TAU * t / 2.0, shake = sin(p * 4), stomp = max(0, sin(p * 2));
    b.body.rotation.z = 0.12 + 0.03 * shake; b.body.rotation.x = 0.1 * sin(p);
    b.armS.rotation.z = 1.0 + 0.25 * shake; b.armS.rotation.x = 0.5; b.armE.rotation.z = 0.9 + 0.3 * shake;
    b.hipL.rotation.z = 0.35 * stomp; b.kneeL.rotation.z = -0.6 * stomp;
    b.pelvis.position.y = b.y0 + 0.012 * stomp; b.cards.rotation.x = -0.15 - 0.1 * shake; b.cards.rotation.z = -0.15; } },
  dance: { dur: 1.6, f(b, t) { const p = TAU * t / 0.8;
    b.pelvis.position.y = b.y0 - 0.02 + 0.02 * Math.abs(sin(p)); b.pelvis.position.z = b.z0 + 0.03 * sin(p / 2);
    b.body.rotation.x = 0.16 * sin(p / 2); b.body.rotation.y = 0.25 * sin(p / 2);
    b.hipL.rotation.z = 0.3 * max(0, sin(p)); b.kneeL.rotation.z = -0.6 * max(0, sin(p));
    b.hipR.rotation.z = 0.3 * max(0, -sin(p)); b.kneeR.rotation.z = -0.6 * max(0, -sin(p));
    b.armS.rotation.x = 1.3 + 0.6 * sin(p / 2); b.armS.rotation.z = 0.4 * sin(p); b.armE.rotation.z = 0.8 + 0.4 * sin(p);
    b.cards.rotation.x = -0.35 + 0.3 * sin(p / 2); b.cards.rotation.z = 0.2 * sin(p); } },
  highfive: { dur: 1.4, f(b, t) { const p = (t % 1.4) / 1.4, up = smooth(0, 0.3, p) * (1 - smooth(0.75, 1, p)), slap = max(0, sin(Math.PI * (p - 0.35) / 0.2)) * (p > 0.35 && p < 0.55 ? 1 : 0);
    b.armS.rotation.x = 0.9 * up; b.armS.rotation.z = 1.9 * up + 0.25 * slap; b.armE.rotation.z = 0.5 * up - 0.3 * slap;
    b.body.rotation.z = -0.08 * up - 0.06 * slap; b.body.rotation.y = -0.2 * up; b.pelvis.position.y = b.y0 + 0.02 * up;
    b.hipL.rotation.z = 0.15 * up; b.cards.rotation.x = -0.1 * up; } },
  sit: { dur: 2.4, f(b, t) { const p = TAU * t / 2.4;
    b.pelvis.position.y = b.y0 - 0.06; b.pelvis.position.x = -0.03;
    b.hipL.rotation.z = b.hipR.rotation.z = 1.35; b.kneeL.rotation.z = -1.3 + 0.12 * sin(p); b.kneeR.rotation.z = -1.3 - 0.12 * sin(p);
    b.body.rotation.z = 0.06 + 0.015 * sin(p); b.armS.rotation.z = 0.25; b.armE.rotation.z = 0.5; b.cards.rotation.z = 0.05 * sin(p); } },
  type: { dur: 1.2, f(b, t) { const p = TAU * t / 1.2;
    b.pelvis.position.y = b.y0 - 0.06; b.pelvis.position.x = -0.03;
    b.hipL.rotation.z = b.hipR.rotation.z = 1.35; b.kneeL.rotation.z = b.kneeR.rotation.z = -1.3;
    b.body.rotation.z = -0.1 + 0.02 * sin(p); b.armS.rotation.z = 0.9; b.armS.rotation.x = -0.25; b.armE.rotation.z = 0.9 + 0.12 * max(0, sin(p * 3));
    b.cards.rotation.z = 0.35; b.cards.rotation.x = 0.1 + 0.06 * max(0, sin(p * 3 + 1.5)); } },
  // game moves: the office bots stand at their desks
  stype: { dur: 1.2, f(b, t) { const p = TAU * t / 1.2, tap = max(0, sin(p * 3)); // the fist rests on the desk top and taps (tuned for the office desk at 1.56 m per model unit; the arm reaches out sideways so the shoulder never folds)
    b.pelvis.position.y = b.y0 + 0.003 * sin(2 * p); b.body.rotation.z = -0.07 + 0.012 * sin(p);
    b.armS.rotation.x = 0.17; b.armS.rotation.z = 1.87 + 0.1 * tap; b.armE.rotation.z = 0.06 * tap;
    b.cards.rotation.x = 0.588 + 0.03 * max(0, sin(p * 3 + 1.5)); b.cards.rotation.y = 0.793; b.cards.rotation.z = 0.469; } }, // the prop arm holds its hand up beside the face, clear of the desk
  wave: { dur: 1.0, f(b, t) { const p = TAU * t;
    b.body.rotation.x = 0.05 * sin(p); b.body.rotation.z = 0.03;
    b.armS.rotation.x = 1.35; b.armS.rotation.z = 0.25; b.armE.rotation.z = 0.5 + 0.45 * sin(p * 2);
    b.cards.rotation.x = -0.1; } },
  sip: { dur: 2.0, f(b, t) { const p = TAU * t / 2.0;
    b.body.rotation.z = 0.06 + 0.02 * sin(p); b.armS.rotation.z = 1.15; b.armS.rotation.x = 0.35; b.armE.rotation.z = 1.85 + 0.12 * sin(p);
    b.cards.rotation.z = 0.05 * sin(p); } },
  talk: { dur: 1.4, f(b, t) { const p = TAU * t / 1.4;
    b.body.rotation.y = 0.08 * sin(p); b.body.rotation.z = -0.03;
    b.armS.rotation.z = 0.6 + 0.25 * sin(2 * p); b.armS.rotation.x = 0.3; b.armE.rotation.z = 0.8 + 0.3 * sin(2 * p + 1);
    b.cards.rotation.x = -0.12 - 0.1 * sin(p); } },
};

// ---- office moves: the smack swing and padel, as pose overrides on the free arm and the body lean ----
// They set the real bones to armS = (-rest + 0.14, 0, arm + PI/2), armE = (0, -elbow, 0), body.rotation.z = -lean;
// pose() maps the proxies as armS = (-rest + 1.15 a.x, a.y, a.z) and armE = (0, -e.z, 0), so a.x = 0.14 / 1.15, e.z = elbow.
export const SMACK = { heavy: 1, thHit: 35 }; // the default smacker (heavy 1); aim: a same-size target's head is clamped to 35 degrees
SMACK.wind = 0.5 + SMACK.heavy * 0.07; SMACK.armHit = clamp(SMACK.thHit - 6, -25, 25); SMACK.dur = SMACK.wind + 0.1 + 0.6 + 0.35;
function smackArm(t) { // wind up, strike, follow through, lower: [arm deg, elbow rad, lean rad]
  const W = SMACK.wind, H = SMACK.armHit; t = clamp(t, 0, SMACK.dur);
  if (t < W) { const e = ease(t / W); return [25 + 92 * e, 0.4 + 0.6 * e, -0.16 * e]; }
  t -= W; if (t < 0.1) { const kk = (t / 0.1) ** 2; return [lerp(117, H, kk), lerp(1, 0.05, kk), lerp(-0.16, 0.26, kk)]; }
  t -= 0.1; if (t < 0.6) { const k = t / 0.6, bo = Math.sin(Math.min(1, k * 2) * Math.PI) * (1 - k); return [H + 16 * bo, 0.05 + 0.25 * k, 0.26 * (1 - k)]; }
  t -= 0.6; const e = ease(t / 0.35); return [lerp(H, 25, e), 0.05 + 0.35 * e, 0];
}
function hold(b, armDeg, elbow, lean) { b.armS.rotation.set(0.14 / 1.15, 0, armDeg * D2R + Math.PI / 2); b.armE.rotation.set(0, 0, elbow); b.body.rotation.z = -lean; }
const M = MOVES;
M.smack = { dur: SMACK.dur, f(b, t) { M.idle.f(b, t); const [a, e, l] = smackArm(t); hold(b, a, e, l); } }; // the swing (the smacker stands: idle under it)
M.smackwalk = { dur: 0.9, f(b, t) { M.walk.f(b, t); hold(b, 25, 0.4, 0); } }; // walking over and back with the smacker raised
M.pongready = { dur: 2.4, f(b, t) { M.idle.f(b, t); hold(b, 40, 0.6, 0); } }; // padel: racket arm up and forward
M.pong = { dur: 0.32, f(b, t) { M.idle.f(b, t); const u = Math.sin(clamp(t / 0.32, 0, 1) * Math.PI); hold(b, 40 + 50 * u, 0.6 - 0.4 * u, 0.12 * u); } }; // one forehand

// ---- act moves: hug, smoke (a drag) and smokeH (holding it between drags) ----
// hug: both arms come up level, turn forward around the body and bend in until the hands meet, with a lean in and a
// small sway; the office envelope (rises over the first 80 %, lets go in the last 20 %).
function hugArms(b, u) {
  const pb = b.rig.propBend || 0, CX = -0.588, CY = -1.0, CZ = -0.136; // prop arm level (x), turned forward (y), no swing (z)
  b.armS.rotation.set(lerp(b.armS.rotation.x, 0.87, u), lerp(b.armS.rotation.y, -1.0, u), lerp(b.armS.rotation.z, 0, u));
  b.armE.rotation.z = lerp(b.armE.rotation.z, 1.3, u);
  const cx = lerp(b.cards.rotation.x, CX, u), cz = lerp(b.cards.rotation.z, CZ, u);
  b.cards.rotation.set(cx, lerp(b.cards.rotation.y, CY, u), cz);
  b.cardE.rotation.z = u * (1.3 - (pb + 0.8 * cz - 0.6 * cx)); // the elbow reaches 1.3 whatever the prop arm's rest bend
}
M.hug = { dur: 2.4, f(b, t) { M.idle.f(b, t); const k = t / 2.4, u = sin(clamp(k * 1.25, 0, 1) * Math.PI * 0.5 + (k > 0.8 ? (k - 0.8) * 7.8 : 0));
  hugArms(b, u); b.body.rotation.z = lerp(b.body.rotation.z, -0.12, u); b.body.rotation.x += 0.05 * sin(t * 5) * u; } };
// smokeH: the free hand held in front of the chest, forearm up, a small flick now and then
function smokeHold(b, t) { const p = TAU * t / 2.4; b.armS.rotation.set(0.1, -0.3, 0.35); b.armE.rotation.z = 1.6 + 0.04 * sin(p) + 0.05 * max(0, sin(3 * p) - 0.6); }
M.smokeH = { dur: 2.4, f(b, t) { M.idle.f(b, t); smokeHold(b, t); } };
// smoke: from the hold, the hand comes up to the mouth (0.6 s), stays for the drag, goes back down (2.0 .. 2.6 s), head tipped back
M.smoke = { dur: 2.6, f(b, t) { M.idle.f(b, t); smokeHold(b, 0); const k = t / 2.6, u = clamp(sin(k * Math.PI) * 1.6, 0, 1), s = u * u * (3 - 2 * u);
  b.armS.rotation.set(lerp(0.1, 0.35, s), lerp(-0.3, 0, s), lerp(0.35, 1.15, s)); b.armE.rotation.z = lerp(1.6, 1.85, s); b.body.rotation.z += 0.05 * s; } };

export const RIG_MOVES = ['idle', 'walk', 'cheer', 'complain', 'dance', 'highfive', 'sit', 'type', 'stype', 'wave', 'sip', 'talk'];
export const OFFICE_MOVES = ['smack', 'smackwalk', 'pongready', 'pong'];
export const ACT_MOVES = ['hug', 'smoke', 'smokeH'];
export const MOVE_NAMES = [...RIG_MOVES, ...OFFICE_MOVES, ...ACT_MOVES];
// clips that play once (the rest loop); glTF has no loop flag, so the bake writes these into face.json and the clip extras
export const ONE_SHOT = ['smack', 'pong', 'hug', 'smoke'];
// which face goes with which move (the game can still override, e.g. "surprised" when coins land)
export const MOVE_FACE = { idle: 'neutral', walk: 'neutral', stype: 'focus', type: 'focus', sit: 'neutral', cheer: 'happy', dance: 'happy', wave: 'wink', complain: 'grumpy', sip: 'content', highfive: 'excited', talk: 'talk',
  smack: 'neutral', smackwalk: 'neutral', pongready: 'neutral', pong: 'neutral', hug: 'happy', smoke: 'content', smokeH: 'neutral' };
// office runtime numbers the client applies on top of the clips (model units where noted)
export const OFFICE = { walkTimeScale: 1.75, crossfade_s: 0.22, deskStepBack: 0.18 };
export const TIME_SCALE = { walk: OFFICE.walkTimeScale, smackwalk: OFFICE.walkTimeScale };

const P = () => ({ rotation: { x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; } } });
const PX = { armS: P(), armE: P(), cards: P(), cardE: P() };
// Pose the 13 bones for move `name` at time t. rig: the character's rig numbers (pelvis, rest, propBend).
export function pose(bones, rig, name, t) {
  const PELVIS = rig.pelvis;
  for (const b of Object.values(bones)) b.rotation.set(0, 0, 0);
  for (const p of Object.values(PX)) p.rotation.set(0, 0, 0);
  bones.pelvis.position.set(...PELVIS);
  MOVES[name].f({ ...bones, ...PX, y0: PELVIS[1], z0: PELVIS[2], rig }, t);
  const a = PX.armS.rotation, e = PX.armE.rotation, c = PX.cards.rotation, ce = PX.cardE.rotation;
  bones.armS.rotation.set(-rig.rest + 1.15 * a.x, a.y, a.z); bones.armE.rotation.set(0, -e.z, 0);
  bones.cardS.rotation.set(rig.rest + 1.7 * c.x, -c.y, 0.3 + 2.2 * c.z); bones.cardE.rotation.set(0, rig.propBend + 0.8 * c.z - 0.6 * c.x + ce.z, 0);
  bones.cards.rotation.set(0, 0, 0);
}
// Sample a move at fps into an AnimationClip: one quaternion track per bone except root, plus pelvis.position.
export function makeClip(THREE, bones, rig, name, fps = 30) {
  const { dur } = MOVES[name], N = Math.round(dur * fps) + 1, times = [], rot = {}, pel = [];
  for (const k of Object.keys(bones)) rot[k] = [];
  for (let f = 0; f < N; f++) {
    const t = f / fps; times.push(t); pose(bones, rig, name, t);
    for (const [k, b] of Object.entries(bones)) rot[k].push(...b.quaternion.toArray());
    pel.push(...bones.pelvis.position.toArray());
  }
  const tracks = Object.keys(bones).filter((k) => k !== 'root').map((k) => new THREE.QuaternionKeyframeTrack(k + '.quaternion', times, rot[k]));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pel));
  pose(bones, rig, 'idle', 0);
  return new THREE.AnimationClip(name, dur, tracks);
}

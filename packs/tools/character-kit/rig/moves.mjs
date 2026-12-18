// SPDX-License-Identifier: Apache-2.0
// The move library. Every move is a function of time t (seconds) written on a few proxies and bones:
//   armS / armE   the free arm (on -z): armS.rotation.x lifts it sideways, .y turns it forward around the body, .z swings
//                 it forward; armE.rotation.z bends the elbow
//   cards / cardE the prop arm (on +z): cards.rotation.x (negative lifts), .y, .z; cardE.rotation.z adds elbow bend
//   hand          the free arm's hand bone itself (the wrist): only the padel strokes turn it
//   body          rotation (x: side tilt, y: turn, z: lean, positive = back)
//   hipL/hipR/kneeL/kneeR  rotation.z (hip swing forward, knee bend negative)
//   pelvis        position (b.y0 / b.z0 = the rest height and side offset)
// pose() maps the proxies onto the 13 bones (and mirrors a racket move for a right-handed character: RACKET_MOVES,
// mirroredFor); makeClip() samples a move into a three.js AnimationClip.
// Arms rest hanging down (rig.rest radians below the T-pose); rig.propBend bends the prop arm's elbow at rest.
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, max = Math.max;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3), lerp = (a, b, k) => a + (b - a) * k;
const D2R = Math.PI / 180;

export const MOVES = {
  // ---- the 12 rig moves ----
  idle: { dur: 2.4, f(b, t) { if (b.rig && b.rig.school) schoolIdle(b, t); else idle0(b, t); } }, // the school's own: a bounce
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

// the idle stance (every character's but the school's; the school's moves stand on it too)
function idle0(b, t) { const p = TAU * t / 2.4;
  b.pelvis.position.y = b.y0 + 0.005 * sin(2 * p); b.body.rotation.x = 0.035 * sin(p); b.body.rotation.z = 0.02 * sin(2 * p + 1);
  b.armS.rotation.z = 0.08 * sin(p + 0.5); b.armS.rotation.x = 0.06 + 0.04 * sin(2 * p); b.armE.rotation.z = 0.12 + 0.06 * sin(p);
  b.cards.rotation.z = 0.05 * sin(p + 2); b.cards.rotation.x = -0.03 * sin(2 * p); }
// the school's idle: a gentle bounce on the knees (twice a loop, the feet still), the head tilted one way and then the
// other, the arms swinging a little (the teacher's is calmer)
function schoolIdle(b, t) { const p = TAU * t / 2.4, k = b.rig.school === 'teacher' ? 0.6 : 1, dip = 0.5 - 0.5 * cos(2 * p), th = 0.26 * k * dip;
  idle0(b, t);
  b.pelvis.position.y = b.y0 * cos(th); // thigh and shin tip by th each way (the knee bends 2 th): the pelvis drops, the feet stay
  b.hipL.rotation.z = b.hipR.rotation.z = th; b.kneeL.rotation.z = b.kneeR.rotation.z = -2 * th;
  b.body.rotation.x = 0.085 * k * sin(p) * (1.15 - 0.15 * cos(2 * p)); b.body.rotation.z = -0.02 * dip + 0.015 * sin(p + 1);
  b.armS.rotation.z = 0.1 * k * sin(p + 0.5); b.cards.rotation.z = 0.07 * k * sin(p + 2); }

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

// ---- sport moves (the soccer match): runs, touches, the keeper, tackles and celebrations ----
// The view drives these from the match's plan: it paces run, dribble and airplane by the player's speed, starts the
// one-shots so the foot meets the ball at the plan's time (kick 0.24 s in, shoot 0.3 s, punt 0.4 s, throw 0.4 s,
// tackle 0.35 s, poke 0.22 s), and rolls the whole character for a dive or a slide, so these clips stay on the spot.
// hipL and the prop arm are on +z (the character's right), hipR and the free arm on -z.
function runLegs(b, p, stride, knee, lean) {
  b.hipL.rotation.z = stride * sin(p); b.hipR.rotation.z = -stride * sin(p);
  b.kneeL.rotation.z = -knee * max(0, sin(p + 1.6)) - 0.15; b.kneeR.rotation.z = -knee * max(0, sin(p + 1.6 + Math.PI)) - 0.15;
  b.pelvis.position.y = b.y0 + 0.024 * Math.abs(sin(p)) - 0.014;
  b.body.rotation.z = -lean + 0.03 * sin(2 * p); b.body.rotation.y = 0.12 * sin(p); b.body.rotation.x = 0.035 * sin(p);
}
function runArms(b, p, swing) {
  b.armS.rotation.z = swing * sin(p); b.armS.rotation.x = 0.2; b.armE.rotation.z = 1.2 + 0.15 * sin(p);
  b.cards.rotation.z = -0.4 * swing * sin(p); b.cards.rotation.x = -0.1; b.cardE.rotation.z = 1.0 - 0.15 * sin(p);
}
// one kick of the leg on +z: back, through the ball at `hit` seconds, follow through to `high`, then down by `dur`
function kickLeg(b, t, hit, dur, back, high) {
  const w = smooth(0, hit * 0.7, t) * (1 - smooth(hit * 0.7, hit, t)), s = smooth(hit * 0.7, hit + 0.12, t) * (1 - smooth(hit + 0.2, dur, t));
  b.hipL.rotation.z = -back * w + high * s; b.kneeL.rotation.z = -1.4 * w - 0.15 * s;
  b.hipR.rotation.z = -0.15 * (w + s); b.kneeR.rotation.z = -0.35 * (w + s); // the standing leg bends a little
  b.pelvis.position.y = b.y0 - 0.012 * (w + s);
  b.body.rotation.z = -0.12 * w + 0.16 * s; b.body.rotation.y = 0.18 * w - 0.22 * s; // lean in, then back; turn into it
  b.armS.rotation.x = 0.35 + 0.65 * (w + s); b.armS.rotation.z = 0.3 * s; b.armE.rotation.z = 0.4; // the free arm out for balance
  b.cards.rotation.x = -0.15 - 0.2 * (w + s); b.cards.rotation.z = -0.15 * w + 0.12 * s;
}
function keeperStance(b, t) { const p = TAU * t / 1.2;
  b.hipL.rotation.z = b.hipR.rotation.z = 0.55; b.kneeL.rotation.z = b.kneeR.rotation.z = -0.95;
  b.pelvis.position.y = b.y0 - 0.035 + 0.006 * sin(2 * p); b.pelvis.position.z = b.z0 + 0.008 * sin(p);
  b.body.rotation.z = -0.3; b.body.rotation.x = 0.03 * sin(p);
  b.armS.rotation.x = 0.55; b.armS.rotation.z = 0.75; b.armE.rotation.z = 0.7;
  b.cards.rotation.x = -0.32; b.cards.rotation.z = 0.32; b.cardE.rotation.z = 0.6;
}
function holdBall(b, u) { hugArms(b, u); b.armS.rotation.y *= 0.7; b.cards.rotation.y *= 0.7; } // the ball held at the chest
M.run = { dur: 0.6, f(b, t) { const p = TAU * t / 0.6; runLegs(b, p, 0.85, 1.25, 0.22); runArms(b, p, 0.9); } };
M.dribble = { dur: 0.5, f(b, t) { const p = TAU * t / 0.5; runLegs(b, p, 0.55, 1.0, 0.3);
  b.hipL.rotation.z += 0.25 * max(0, sin(p)); b.pelvis.position.y -= 0.008; // a small push of the ball on the right foot's step
  b.armS.rotation.x = 0.45; b.armS.rotation.z = 0.35 * sin(p); b.armE.rotation.z = 0.7; b.cards.rotation.x = -0.3; b.cards.rotation.z = -0.1 * sin(p); } };
M.kick = { dur: 0.62, f(b, t) { M.idle.f(b, t); kickLeg(b, t, 0.24, 0.62, 0.7, 1.0); } };
M.shoot = { dur: 0.85, f(b, t) { M.idle.f(b, t); kickLeg(b, t, 0.3, 0.85, 1.0, 1.45);
  const hop = sin(clamp((t - 0.38) / 0.24, 0, 1) * Math.PI); b.pelvis.position.y += 0.03 * hop; b.hipR.rotation.z += 0.2 * hop; b.kneeR.rotation.z -= 0.4 * hop; } };
M.keeper = { dur: 1.2, f(b, t) { keeperStance(b, t); } };
// dive: the take-off crouch, then stretched out with both arms past the head (the view rolls the keeper onto the
// side the ball is on), curled round the ball on landing, and up again
M.dive = { dur: 1.9, f(b, t) { keeperStance(b, 0); const out = smooth(0.08, 0.3, t) * (1 - smooth(0.75, 1.05, t)), curl = smooth(0.75, 1.05, t) * (1 - smooth(1.45, 1.85, t));
  const stance = 1 - out - curl; b.hipL.rotation.z = b.hipR.rotation.z = 0.55 * stance + 0.6 * curl; b.kneeL.rotation.z = b.kneeR.rotation.z = -0.95 * stance - 0.1 * out - 0.9 * curl;
  b.pelvis.position.y = b.y0 - 0.035 * stance; b.body.rotation.z = -0.3 * stance + 0.05 * out - 0.35 * curl;
  b.armS.rotation.x = lerp(0.55, 2.55, out); b.armS.rotation.z = lerp(0.75, 0.3, out); b.armE.rotation.z = lerp(0.7, 0.1, out);
  b.cards.rotation.x = lerp(-0.32, -1.55, out); b.cards.rotation.z = lerp(0.32, 0.1, out); b.cardE.rotation.z = lerp(0.6, 0.0, out);
  if (curl > 0) holdBall(b, curl); } };
M.catch = { dur: 1.1, f(b, t) { keeperStance(b, t * 0.3); const reach = smooth(0.05, 0.3, t) * (1 - smooth(0.3, 0.5, t)), hold = smooth(0.3, 0.55, t);
  b.armS.rotation.z = lerp(b.armS.rotation.z, 1.35, reach); b.armS.rotation.x = lerp(b.armS.rotation.x, 0.45, reach); b.armE.rotation.z = lerp(b.armE.rotation.z, 0.25, reach);
  b.cards.rotation.z = lerp(b.cards.rotation.z, 0.6, reach); b.cards.rotation.x = lerp(b.cards.rotation.x, -0.25, reach);
  if (hold > 0) holdBall(b, hold); const stand = smooth(0.5, 1.1, t);
  b.hipL.rotation.z = b.hipR.rotation.z = 0.55 * (1 - stand); b.kneeL.rotation.z = b.kneeR.rotation.z = -0.95 * (1 - stand); b.body.rotation.z = -0.3 * (1 - stand) - 0.05; b.pelvis.position.y = b.y0 - 0.035 * (1 - stand); } };
M.hold = { dur: 2.4, f(b, t) { M.idle.f(b, t); holdBall(b, 1); } };
M.throw = { dur: 0.8, f(b, t) { M.idle.f(b, t); const back = smooth(0.0, 0.3, t) * (1 - smooth(0.3, 0.42, t)), fwd = smooth(0.3, 0.45, t) * (1 - smooth(0.55, 0.8, t)), held = 1 - smooth(0.0, 0.2, t);
  holdBall(b, held); b.armS.rotation.x = lerp(b.armS.rotation.x, 1.9, back + fwd); b.armS.rotation.y = lerp(b.armS.rotation.y, 0, back + fwd); b.armS.rotation.z = -0.9 * back + 1.9 * fwd; b.armE.rotation.z = 1.2 * back + 0.2 * fwd;
  b.hipR.rotation.z = 0.35 * (back + fwd); b.kneeL.rotation.z = -0.3 * fwd; b.body.rotation.z = 0.15 * back - 0.25 * fwd; b.body.rotation.y = 0.35 * back - 0.25 * fwd; } };
M.punt = { dur: 0.9, f(b, t) { M.idle.f(b, t); kickLeg(b, t, 0.4, 0.9, 0.5, 1.7); holdBall(b, 1 - smooth(0.2, 0.35, t));
  const hop = sin(clamp((t - 0.42) / 0.25, 0, 1) * Math.PI); b.pelvis.position.y += 0.035 * hop; b.body.rotation.z += 0.12 * hop; } };
// tackle: a slide, feet first: down on the side, the right leg out at the ball, the left tucked under, the free arm
// back on the grass; then up again
M.tackle = { dur: 1.25, f(b, t) { const d = smooth(0.0, 0.28, t) * (1 - smooth(0.78, 1.2, t));
  b.pelvis.position.y = b.y0 * (1 - 0.62 * d); b.body.rotation.z = 0.95 * d; b.body.rotation.x = 0.25 * d;
  b.hipL.rotation.z = 1.45 * d; b.kneeL.rotation.z = -0.05 * d; b.hipR.rotation.z = 0.25 * d; b.kneeR.rotation.z = -1.85 * d;
  b.armS.rotation.x = 0.5 + 0.4 * d; b.armS.rotation.z = -0.7 * d; b.armE.rotation.z = 0.2;
  b.cards.rotation.x = -0.2 - 0.5 * d; b.cards.rotation.z = 0.25 * d; } };
M.poke = { dur: 0.6, f(b, t) { M.idle.f(b, t); const r = smooth(0.0, 0.2, t) * (1 - smooth(0.32, 0.6, t));
  b.hipL.rotation.z = 1.05 * r; b.kneeL.rotation.z = -0.2 * r; b.hipR.rotation.z = -0.35 * r; b.kneeR.rotation.z = -0.55 * r;
  b.pelvis.position.y = b.y0 - 0.035 * r; b.body.rotation.z = -0.3 * r; b.armS.rotation.x = 0.4 + 0.6 * r; b.cards.rotation.x = -0.1 - 0.35 * r; } };
M.lunge = { dur: 0.9, f(b, t) { M.poke.f(b, t * 0.62 / 0.9); const w = smooth(0.2, 0.5, t) * (1 - smooth(0.6, 0.9, t)); b.body.rotation.y = 0.45 * w; b.body.rotation.x = 0.15 * w; } };
// fall: tripped, down on hands and knees, and up again
M.fall = { dur: 1.4, f(b, t) { M.idle.f(b, t); const trip = smooth(0.0, 0.22, t) * (1 - smooth(0.22, 0.4, t)), down = smooth(0.2, 0.5, t) * (1 - smooth(0.85, 1.35, t));
  b.body.rotation.z = -0.45 * trip - 0.85 * down; b.hipL.rotation.z = 0.5 * trip + 0.05 * down; b.hipR.rotation.z = -0.4 * trip + 0.05 * down;
  b.kneeL.rotation.z = b.kneeR.rotation.z = -0.4 * trip - 1.65 * down; b.pelvis.position.y = b.y0 * (1 - 0.48 * down);
  b.armS.rotation.z = 1.2 * (trip + down); b.armS.rotation.x = 0.3; b.armE.rotation.z = 0.15; b.cards.rotation.z = 0.5 * (trip + down); b.cards.rotation.x = -0.15; } };
// the celebrations: a run with the arms out like wings, and a slide on the knees with the arms up
M.airplane = { dur: 1.2, f(b, t) { const p = TAU * t / 0.6; runLegs(b, p, 0.75, 1.1, 0.12);
  b.body.rotation.x = 0.28 * sin(TAU * t / 1.2); b.armS.rotation.x = 1.35; b.armS.rotation.z = 0.1; b.armE.rotation.z = 0.05;
  b.cards.rotation.x = -0.78; b.cards.rotation.z = 0.0; b.cardE.rotation.z = -0.1; } };
M.kneeslide = { dur: 1.6, f(b, t) { const k = smooth(0.0, 0.25, t) * (1 - smooth(1.2, 1.6, t)), arms = smooth(0.1, 0.4, t) * (1 - smooth(1.3, 1.6, t));
  b.hipL.rotation.z = b.hipR.rotation.z = -0.1 * k; b.kneeL.rotation.z = b.kneeR.rotation.z = -1.75 * k; b.pelvis.position.y = b.y0 * (1 - 0.45 * k);
  b.body.rotation.z = 0.4 * k; b.armS.rotation.x = 2.3 * arms + 0.1; b.armE.rotation.z = 0.25 * arms; b.cards.rotation.x = -1.2 * arms; b.cards.rotation.z = 0.1 * arms; } };

// ---- the athletes' own moves (athletes/body.mjs lists them: no office character has them) ----
// Soccer (the match's moves by name, client/app/soccer/match/soccer_moves.gd, met the ball at its CONTACT times): a
// jog and a sprint (paced by the view like run, in step with it), a side-foot pass (the ball met 0.24 s in) and a
// header (the head on the ball 0.35 s in; on the spot: the view lifts the whole player up to the ball). Padel: the
// ready stance (padel_ready: the keeper's is the match's "ready"), the runs with the racket (padel_jog, padel_sprint)
// and the strokes, the racket in the hand: a forehand and a backhand (the ball met 0.3 s in), a volley (0.18 s), a
// smash from over the head (0.38 s). They are the racket moves (RACKET_MOVES): written for the free hand, played
// mirrored for a character whose racket is in its right hand (racketHand: 'right', the athletes').
M.jog = { dur: 0.72, f(b, t) { const p = TAU * t / 0.72; runLegs(b, p, 0.55, 0.95, 0.1); runArms(b, p, 0.55);
  b.pelvis.position.y = b.y0 + 0.016 * Math.abs(sin(p)) - 0.01; b.armE.rotation.z = 1.35; b.cardE.rotation.z = 1.15; } };
M.sprint = { dur: 0.5, f(b, t) { const p = TAU * t / 0.5; runLegs(b, p, 1.05, 1.6, 0.36); runArms(b, p, 1.25);
  b.armE.rotation.z = 1.45 + 0.2 * sin(p); b.cardE.rotation.z = 1.25 - 0.2 * sin(p); b.body.rotation.y = 0.16 * sin(p); } };
M.pass = { dur: 0.62, f(b, t) { M.idle.f(b, t); kickLeg(b, t, 0.24, 0.62, 0.42, 0.55);
  const w = smooth(0.0, 0.18, t) * (1 - smooth(0.3, 0.6, t)); b.hipL.rotation.y = -0.65 * w; b.hipL.rotation.x = 0.18 * w; b.kneeL.rotation.z -= 0.25 * w; b.body.rotation.y += 0.12 * w; } };
M.header = { dur: 0.9, f(b, t) { M.idle.f(b, t);
  const crouch = smooth(0.0, 0.08, t) * (1 - smooth(0.08, 0.16, t)), air = sin(clamp((t - 0.05) / 0.6, 0, 1) * Math.PI), land = smooth(0.62, 0.7, t) * (1 - smooth(0.7, 0.9, t));
  const back = smooth(0.08, 0.28, t) * (1 - smooth(0.28, 0.35, t)), nod = smooth(0.28, 0.35, t) * (1 - smooth(0.42, 0.7, t));
  b.pelvis.position.y = b.y0 - 0.035 * (crouch + land);
  b.hipL.rotation.z = b.hipR.rotation.z = 0.45 * (crouch + land) + 0.25 * air; b.kneeL.rotation.z = b.kneeR.rotation.z = -0.85 * (crouch + land) - 0.55 * air;
  b.body.rotation.z = 0.28 * back - 0.42 * nod - 0.1 * crouch;
  b.armS.rotation.x = 0.4 + 0.9 * air; b.armS.rotation.z = 0.5 * air; b.armE.rotation.z = 0.6 + 0.4 * air;
  b.cards.rotation.x = -0.15 - 0.45 * air; b.cards.rotation.z = 0.35 * air; b.cardE.rotation.z = 0.5 * air; } };
// the prop arm (cards, cardE) as the mirror image of free-arm controls (armS x, y, z and the elbow): the same pose on
// the other side of the body (pose() maps the two arms differently)
function propAs(b, x, y, z, elbow) { const cx = -0.676 * x, cz = (z - 0.3) / 2.2;
  b.cards.rotation.x = cx; b.cards.rotation.y = y; b.cards.rotation.z = cz; b.cardE.rotation.z = elbow - (b.rig.propBend || 0) - 0.8 * cz + 0.6 * cx; }
// the padel stance: knees bent, the racket out in front of the chest, its head up across the body and a hand's width
// clear of the big round head, the other hand forward, a small bounce. Every stroke, run and office move is a
// cross-fade from here or back: the client's mixer composes the two clips' rotations (it does not go straight from pose
// to pose), so a racket held near the face would swing into it on the way. The boots are rigid on the shins (no ankle
// bone): a shin tilted back would push the toes into the court, so the shins stay near upright (the knees' bend over
// the hips') and the pelvis just low enough for the soles to meet the court
const PADEL_ARM = [0.806, -0.948, -0.23, 0.844], PADEL_WRIST = [-0.681, -0.012, 0.974], PADEL_PROP = [1.116, -0.871, -0.212, 1.646];
function padelStance(b, t) { const p = TAU * t / 1.2, bob = Math.abs(sin(p));
  b.hipL.rotation.z = b.hipR.rotation.z = 0.5; b.kneeL.rotation.z = b.kneeR.rotation.z = -0.6; b.hipL.rotation.x = 0.1; b.hipR.rotation.x = -0.1;
  b.pelvis.position.y = b.y0 - 0.004 + 0.007 * bob; b.body.rotation.z = -0.2; b.body.rotation.x = 0.02 * sin(p);
  const [ax, ay, az, ae] = PADEL_ARM; b.armS.rotation.x = ax; b.armS.rotation.y = ay; b.armS.rotation.z = az; b.armE.rotation.z = ae;
  b.hand.rotation.set(...PADEL_WRIST); propAs(b, ...PADEL_PROP);
}
M.padel_ready = { dur: 1.2, f(b, t) { padelStance(b, t); } };
// the runs with a racket: the jog's and the sprint's legs and body, the arms as in the ready stance (the racket up in
// front, clear of the head; the other hand forward), a small pump of both with the stride. The ready stance and every
// stroke start from these arms, so a cross-fade from a run never takes the racket through the head or the body. The
// pelvis a little higher than the jog's: the boots (on the shins) keep their toes out of the court at the push-off.
function padelRunArms(b, p, k) {
  const [ax, ay, az, ae] = PADEL_ARM, [cx, cy, cz, ce] = PADEL_PROP;
  b.armS.rotation.x = ax; b.armS.rotation.y = ay; b.armS.rotation.z = az + 0.06 * k * sin(p); b.armE.rotation.z = ae - 0.05 * k * sin(p);
  b.hand.rotation.set(...PADEL_WRIST); propAs(b, cx, cy, cz - 0.2 * k * sin(p), ce + 0.08 * k * sin(p));
}
M.padel_jog = { dur: 0.72, f(b, t) { M.jog.f(b, t); padelRunArms(b, TAU * t / 0.72, 0.6); b.pelvis.position.y += 0.035; } };
M.padel_sprint = { dur: 0.5, f(b, t) { M.sprint.f(b, t); padelRunArms(b, TAU * t / 0.5, 1); b.pelvis.position.y += 0.03; } };
// The strokes are keyed poses of both arms, the racket hand's wrist and the body, eased from key to key and back to the
// stance: { a: the free arm (armS x, y, z, elbow: the racket's hand), w: its wrist (the hand bone's rotation x, y, z;
// y turns the racket toward the forearm's line), c: the prop arm as its mirror (propAs), body: [turn, lean, side tilt] }.
// A key marked via is passed through without a stop (the stretch between the keys around it is eased as one); the via
// keys steer the arm, the mitt and the racket around the head and the body: every pose all through each stroke is
// clear of both.
const PADEL_READY = { a: PADEL_ARM, w: PADEL_WRIST, c: PADEL_PROP, body: [0, -0.2, 0] };
const lerpN = (A, B, u) => A.map((v, i) => v + (B[i] - v) * u);
const blend = (P, Q, u) => ({ a: lerpN(P.a, Q.a, u), w: lerpN(P.w, Q.w, u), c: lerpN(P.c, Q.c, u), body: lerpN(P.body, Q.body, u) });
function keyed(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  let i0 = 0;
  for (let i = 1; i < keys.length; i++) {
    if (keys[i][1].via) continue;
    if (t <= keys[i][0]) { const T0 = keys[i0][0], T1 = keys[i][0], s = smooth(T0, T1, t);
      for (let j = i0 + 1; j <= i; j++) { const sp = smooth(T0, T1, keys[j - 1][0]), sj = smooth(T0, T1, keys[j][0]);
        if (s <= sj) return blend(keys[j - 1][1], keys[j][1], sj > sp ? (s - sp) / (sj - sp) : 1); } }
    i0 = i;
  }
  return keys[keys.length - 1][1];
}
function strokePose(b, keys, t) { const P = keyed(keys, t); const [ax, ay, az, ae] = P.a;
  b.armS.rotation.x = ax; b.armS.rotation.y = ay; b.armS.rotation.z = az; b.armE.rotation.z = ae; b.hand.rotation.set(...P.w); propAs(b, ...P.c);
  b.body.rotation.y = P.body[0]; b.body.rotation.z = P.body[1]; b.body.rotation.x += P.body[2]; }
// side 1, the forehand: the racket's own side; taken back with the shoulders turned (out wide, then up and back: clear
// of the big round head), through the ball at 0.3 s out at the side with its face to the net, a finish across the
// body. -1, the backhand, a slice played side-on: the shoulders turned the other way and the racket taken back high
// over the other shoulder (the other hand down and back, out of its way), down through the ball at 0.3 s low and out on
// that side, beside the hips, its face to the net (below and beside the head, so the club's cameras see it from either
// end of the court, on a computer and on a phone held either way), and on forward.
const FOREHAND = [[0, PADEL_READY],
  [0.11, { a: [0.81, 0.513, 0.025, 0.35], w: [-0.74, 0.16, 0.57], c: [1.2, -0.292, 0.057, 1.645], body: [0.157, -0.245, 0.007], via: true }],
  [0.22, { a: [1.341, 0.595, 2.943, 0.509], w: [-0.016, 0.083, -0.104], c: [1.189, -0.482, 0.253, 1.644], body: [0.3, -0.326, 0] }],
  [0.3, { a: [0.663, 0.466, 1.616, 0], w: [0.415, -0.289, 0.114], c: [0.577, 0.093, -0.427, 2.2], body: [-0.1, -0.45, 0] }],
  [0.45, { a: [1.9, -0.86, -0.261, 0.364], w: [0.488, 0.559, -0.095], c: [0.768, -0.066, -0.454, 1.884], body: [-0.6, -0.128, 0] }],
  [0.6, { a: [1.506, -0.604, -0.426, 0.746], w: [-0.455, 0.09, 0.438], c: [1.003, -0.09, -0.301, 1.766], body: [-0.283, -0.15, -0.004], via: true }],
  [0.75, PADEL_READY]];
const BACKHAND = [[0, PADEL_READY],
  [0.11, { a: [1.339, -0.435, -0.478, 1.145], w: [-0.473, 0.23, 0.844], c: [0.789, -0.448, -0.245, 1.524], body: [-0.743, -0.199, 0], via: true }],
  [0.22, { a: [1.917, -0.701, -0.143, 1.177], w: [-0.317, 0.86, 0.959], c: [0.461, -0.025, -0.279, 1.402], body: [-1.485, -0.197, 0] }],
  [0.3, { a: [1.2, -1.781, -0.912, 0.064], w: [-0.904, 0.119, 1.35], c: [0.461, -0.025, -0.28, 1.401], body: [-1.538, -0.287, -0.13] }],
  [0.45, { a: [1.386, -1.202, -0.724, 0.489], w: [0.267, 1.237, 0.536], c: [0.507, 0.461, -0.597, 1.554], body: [-0.9, -0.255, 0] }],
  [0.75, PADEL_READY]];
// the feet stay planted as the stance has them (the body turns and leans over them)
function stroke(b, t, side) { padelStance(b, t); strokePose(b, side > 0 ? FOREHAND : BACKHAND, t); }
M.forehand = { dur: 0.75, f(b, t) { stroke(b, t, 1); } };
M.backhand = { dur: 0.75, f(b, t) { stroke(b, t, -1); } };
// the volley: a short block in front and out on the racket's side (clear of the head from the cameras behind), its face
// to the net, met at 0.18 s and held, the feet planted; the racket goes out low and in front first and rises to the
// ball late, so the cross-fade into it (as long as the time to the ball) keeps it off the face
const VOLLEY_HIT = { a: [0.831, 0.483, 1.185, 0.234], w: [0.619, -0.055, 0.13], c: [0.916, -0.878, 0.159, 1.711], body: [-0.424, -0.486, 0] };
const VOLLEY = [[0, PADEL_READY],
  [0.13, { a: [0.453, 0.277, 0.068, 0.741], w: [-0.147, 0.034, 0.626], c: [1.016, -0.873, -0.026, 1.679], body: [-0.542, -0.328, 0], via: true }],
  [0.18, VOLLEY_HIT], [0.3, VOLLEY_HIT],
  [0.4, { a: [0.863, -0.266, -0.086, 0.585], w: [-0.392, -0.217, 0.371], c: [1.16, -0.266, 0.04, 1.68], body: [-0.134, -0.3, 0.005], via: true }],
  [0.5, PADEL_READY]];
M.volley = { dur: 0.5, f(b, t) { padelStance(b, t); strokePose(b, VOLLEY, t); } };
// the smash: the racket up behind the head (the elbow high, the other hand up at the ball), a hop, the arm and the
// racket up over the shoulder through the ball at 0.38 s high in front of the head (the body tilted away from the
// racket: the head, and a visor's brim, stay clear of it), down across the body
const SMASH = [[0, PADEL_READY],
  [0.14, { a: [1.184, 0.171, 0.518, 0.624], w: [-0.522, 0.441, 0.51], c: [1.2, -0.571, 0.277, 0.947], body: [0.213, -0.051, 0.049], via: true }],
  [0.28, { a: [0.144, 0.614, 2.539, 0.874], w: [0.079, 0.559, -0.19], c: [1.2, -1.081, 0.695, 0.243], body: [0.359, 0.059, 0.074] }],
  [0.38, { a: [1.624, -0.663, 0.815, 0.002], w: [0.028, 1.524, 0.043], c: [1.198, -1.091, 0.243, 1.013], body: [-0.642, -0.003, 0.259] }],
  [0.55, { a: [0.597, -0.233, 0.14, 0.329], w: [-0.567, -0.065, 0.052], c: [0.944, -0.531, -0.503, 1.288], body: [-0.848, -0.244, -0.041] }],
  [0.95, PADEL_READY]];
M.smash = { dur: 0.95, f(b, t) { padelStance(b, t); strokePose(b, SMASH, t); const hop = sin(clamp((t - 0.18) / 0.4, 0, 1) * Math.PI);
  b.pelvis.position.y += 0.08 * hop; b.kneeL.rotation.z += 0.3 * hop; b.kneeR.rotation.z += 0.3 * hop; } };
// The racket moves are written for the free arm (the office's padel hand) and played mirrored for a character that
// holds its racket in the right hand: its module says racketHand: 'right' (the athletes' do), the bake mirrors these
// clips and writes racketHand into face.json, and a client hangs the racket on the prop arm's hand (cards). One
// declaration, so the clips and the hand cannot disagree. mirror() turns the posed bones into their mirror image across
// the body's middle (z -> -z): left and right swap, and each rotation keeps its z angle and turns its x and y the other
// way (in any Euler order; each pair shares its order). The rig's two arms mirror each other (boneLayout), except a prop
// arm bent at rest (propBend): makeClip refuses to mirror for such a rig.
export const RACKET_MOVES = ['padel_ready', 'padel_jog', 'padel_sprint', 'forehand', 'backhand', 'volley', 'smash'];
export const mirroredFor = (def, name) => !!def && def.racketHand === 'right' && RACKET_MOVES.includes(name);
const PAIRS = [['hipL', 'hipR'], ['kneeL', 'kneeR'], ['armS', 'cardS'], ['armE', 'cardE'], ['hand', 'cards']];
function mirror(bones) {
  const m = (r) => [-r.x, -r.y, r.z];
  for (const [l, r] of PAIRS) { const a = m(bones[l].rotation), c = m(bones[r].rotation); bones[l].rotation.set(...c); bones[r].rotation.set(...a); }
  for (const k of ['root', 'pelvis', 'body']) bones[k].rotation.set(...m(bones[k].rotation));
  bones.pelvis.position.z = -bones.pelvis.position.z;
}

// ---- the school's moves (the classroom's students and teacher list them in `moves`; no other character has them) ----
// The arm poses are free-arm controls [x lift, y turn, z swing, elbow] solved for the student's mitts to land on their
// marks (a desk top, a book held up, an easel's canvas, a bunny's back; the right arm as the mirror, propAs); the
// teacher's desk, book and clap poses are its own (POSES.teacher). Seated moves keep the pelvis at its standing height with the
// thighs level (a child's chair: the feet hang free and swing); SCHOOL_SEAT has the numbers, and a room's chairs and
// desks come from the seat contract in face.json (looks.seat_m). The right hand holds the props (the pencil, the book,
// the brush, the watering can): the client shows each while its move plays (looks.props).
// skirt: how far the seated moves lift the skirt bone (model units), so the skirt's back and sides lie on the seat
export const SCHOOL_SEAT = { pelvisX: -0.02, hip: 1.5, knee: -1.38, skirt: 0.05 };
const KNEEL = { pelvisY: 0.637, pelvisX: -0.01, hip: 0.1, knee: -2.37 }; // kneeling up, the shins raised behind (pelvisY: a share of the rest height)
// the breath only lifts (the bottom rests on the seat at its lowest)
function seated(b, t, swing = 1) { const p = TAU * t / 2.4;
  b.pelvis.position.x = SCHOOL_SEAT.pelvisX; b.pelvis.position.y = b.y0 + 0.0015 * (1 + sin(2 * p));
  if (b.skirt) b.skirt.position.y = SCHOOL_SEAT.skirt;
  b.hipL.rotation.z = b.hipR.rotation.z = SCHOOL_SEAT.hip;
  b.kneeL.rotation.z = SCHOOL_SEAT.knee + 0.14 * swing * sin(p); b.kneeR.rotation.z = SCHOOL_SEAT.knee - 0.14 * swing * sin(p); // the feet swing under the chair
}
// both arms: the free (left) arm from controls, the prop (right) arm as the mirror of its own controls
function arms2(b, L, R) { b.armS.rotation.x = L[0]; b.armS.rotation.y = L[1]; b.armS.rotation.z = L[2]; b.armE.rotation.z = L[3]; propAs(b, ...R); }
const mixN = (A, B, u) => A.map((v, i) => v + (B[i] - v) * u);
// the poses for the student's rig, and the teacher's own (rig.school 'teacher': longer arms on narrower shoulders); LEAN:
// how far each seated move leans in (the teacher less: the teacher's tummy and name card stay behind the desk's edge)
const POSES = {
  student: { LEAN: { desk: -0.1, write: -0.22, read: -0.08 }, WIGGLE: [0.05, 0.03, 0.01], DESK: [-0.338, -1.473, 1.445, 0.643], WRITE_L: [0.008, -1.141, 0.998, 1.053], WRITE_R: [1.093, -1.706, 0.028, 0.714], WRITE_R2: [1.032, -1.716, 0.108, 0.717],
    READ: [-0.537, -0.543, 1.583, 0.761], READ_TURN: [-0.611, -0.894, 1.847, 0.736], CLAP_IN: [-0.569, -1.055, 1.351, 0.67], CLAP_OUT: [0.091, -0.573, 0.568, 1.253] },
  teacher: { LEAN: { desk: -0.03, write: -0.07, read: -0.02 }, WIGGLE: [0.0, 0.02, 0.0], DESK: [-0.388, -0.912, 1.259, 0.419], WRITE_L: [-0.13, -1.054, 1.007, 0.659], WRITE_R: [-0.608, -0.979, 1.591, 0.454], WRITE_R2: [-0.62, -0.912, 1.566, 0.498],
    READ: [-0.433, -0.392, 1.264, 0.792], READ_TURN: [-0.606, -0.6, 1.594, 0.53], CLAP_IN: [-0.393, -0.945, 1.062, 0.777], CLAP_OUT: [0.06, -0.464, 0.572, 1.311] },
};
const posesOf = (b) => POSES[b.rig && b.rig.school === 'teacher' ? 'teacher' : 'student'];
M.desk = { dur: 2.4, f(b, t) { const p = TAU * t / 2.4, { DESK, LEAN } = posesOf(b); seated(b, t); b.body.rotation.z = LEAN.desk + 0.012 * sin(p); b.body.rotation.x = 0.03 * sin(p + 1);
  const L = [...DESK]; L[3] += 0.05 * (0.5 + 0.5 * sin(p)); arms2(b, L, DESK); } };
// writing: leaning in, the left mitt holds the page flat, the right writes small loops with the pencil
M.write = { dur: 1.6, f(b, t) { const p = TAU * t / 1.6, { WRITE_L, WRITE_R, WRITE_R2, WIGGLE, LEAN } = posesOf(b);
  seated(b, t, 0.5); b.body.rotation.z = LEAN.write + WIGGLE[2] * sin(p); b.body.rotation.y = -0.04;
  const R = mixN(WRITE_R, WRITE_R2, 0.5 + 0.5 * sin(p * 2)); R[3] += WIGGLE[0] * sin(p * 4); R[1] += WIGGLE[1] * cos(p * 4);
  arms2(b, WRITE_L, R); } };
// reading: the open book held up in both mitts, a page turned now and then (the left mitt over to the right)
M.read = { dur: 3.2, f(b, t) { const k = t / 3.2, p = TAU * k, turn = smooth(0.6, 0.72, k) * (1 - smooth(0.78, 0.92, k)), { READ, READ_TURN, LEAN } = posesOf(b);
  seated(b, t, 0.6); b.body.rotation.z = LEAN.read + 0.015 * sin(p); b.body.rotation.x = 0.025 * sin(p);
  arms2(b, mixN(READ, READ_TURN, turn), READ); } };
// a hand up: sitting up tall, the right arm stretched up and out, waving a little; a hop off the seat as the hand goes
// up (the clip's start), then small bounces on the seat; the left mitt on the desk
const RAISE = [1.139, -0.81, 0.931, 0.002], RAISE_DESK = [0.603, -1.704, 0.345, 0.439];
M.raisehand = { dur: 2.4, f(b, t) { const p = TAU * t / 1.2, bob = Math.abs(sin(p)) * smooth(0.3, 0.5, t), hop = sin(clamp((t - 0.04) / 0.34, 0, 1) * Math.PI);
  seated(b, t, 1.6); b.pelvis.position.y = b.y0 + 0.006 * bob + 0.032 * hop; b.body.rotation.z = 0.02 + 0.05 * hop; b.body.rotation.x = -0.07 - 0.02 * sin(p);
  const R = [...RAISE]; R[0] += 0.06 * sin(p * 2) + 0.1 * hop; R[3] = 0.18 + 0.15 * sin(p * 2) - 0.1 * hop; arms2(b, RAISE_DESK, R); } };
// the teacher at the desk, the right arm resting on it as in desk: a sip of tea (the left mitt brings the mug up, as
// sip) and a wave to the class (the left arm up, as wave); seated, so the right arm never sweeps down through the desk
M.desksip = { dur: 2.0, f(b, t) { const p = TAU * t / 2.0, { DESK, LEAN } = posesOf(b); seated(b, t); b.body.rotation.z = LEAN.desk + 0.012 * sin(p);
  propAs(b, ...DESK); b.armS.rotation.z = 1.15; b.armS.rotation.x = 0.35; b.armE.rotation.z = 1.85 + 0.12 * sin(p); } };
M.deskwave = { dur: 1.0, f(b, t) { const p = TAU * t, { DESK, LEAN } = posesOf(b); seated(b, t); b.body.rotation.z = LEAN.desk; b.body.rotation.x = 0.04 * sin(p);
  propAs(b, ...DESK); b.armS.rotation.x = 1.35; b.armS.rotation.z = 0.25; b.armE.rotation.z = 0.5 + 0.45 * sin(p * 2); } };
// clapping: standing, the mitts meet in front of the chest twice a second, a small bounce
M.clap = { dur: 1.0, f(b, t) { const p = TAU * t, u = 0.5 + 0.5 * cos(p * 2), bob = Math.abs(sin(p * 2)), { CLAP_IN, CLAP_OUT } = posesOf(b);
  idle0(b, t); b.pelvis.position.y = b.y0 + 0.006 * bob; b.body.rotation.z = 0.04;
  const A = mixN(CLAP_IN, CLAP_OUT, u); arms2(b, A, A); } };
// painting at an easel: the right mitt puts up-and-down strokes on the canvas in front, the left rests bent
const PAINT_A = [-0.331, -0.794, 1.514, 0.804], PAINT_B = [-0.021, -0.888, 1.497, 0.79], PAINT_L = [0.348, -0.725, -0.238, 0.707];
M.paint = { dur: 2.0, f(b, t) { const p = TAU * t / 2.0;
  idle0(b, t); b.body.rotation.z = -0.08; b.body.rotation.y = 0.12 + 0.03 * sin(p);
  const R = mixN(PAINT_A, PAINT_B, 0.5 + 0.5 * sin(p * 2)); R[1] += 0.06 * sin(p); arms2(b, PAINT_L, R); } };
// watering a plant: the right mitt holds the can out and tips it to pour, the left on the hip
const WATER_UP = [0.165, -0.897, 0.434, 0.87], WATER_POUR = [0.26, -1.317, 0.304, 0.453], WATER_HIP = [0.26, -0.372, -1.002, 1.311];
M.water = { dur: 2.4, f(b, t) { const k = t / 2.4, tip = smooth(0.12, 0.32, k) * (1 - smooth(0.68, 0.88, k));
  idle0(b, t); b.body.rotation.z = -0.08 - 0.03 * tip;
  arms2(b, WATER_HIP, mixN(WATER_UP, WATER_POUR, tip)); } };
// kneeling by the bunny: up on both knees, the feet raised behind and swinging, leaning in; the right mitt strokes its
// back, the left rests on a knee
const PET_A = [-0.416, -1.054, 1.003, 0.878], PET_B = [-0.605, -0.973, 1.306, 0.597], PET_KNEE = [-0.399, -0.625, 0.253, 0.64];
M.petbunny = { dur: 2.0, f(b, t) { const p = TAU * t / 2.0;
  b.pelvis.position.y = b.y0 * KNEEL.pelvisY + 0.002 * sin(2 * p); b.pelvis.position.x = KNEEL.pelvisX;
  b.hipL.rotation.z = b.hipR.rotation.z = KNEEL.hip; b.kneeL.rotation.z = KNEEL.knee + 0.12 * sin(p); b.kneeR.rotation.z = KNEEL.knee - 0.12 * sin(p);
  b.body.rotation.z = -0.58 + 0.02 * sin(2 * p);
  arms2(b, PET_KNEE, mixN(PET_A, PET_B, 0.5 + 0.5 * sin(p))); } };
// a star earned: a small happy jump, both arms up in a V, and a soft landing (plays once)
const JUMP_UP = [1.2, -0.897, 1.002, 0.019];
M.starjump = { dur: 1.0, f(b, t) { idle0(b, 0);
  const crouch = smooth(0.0, 0.14, t) * (1 - smooth(0.14, 0.26, t)), air = sin(clamp((t - 0.18) / 0.36, 0, 1) * Math.PI),
    land = smooth(0.5, 0.6, t) * (1 - smooth(0.62, 0.86, t)), up = smooth(0.08, 0.28, t) * (1 - smooth(0.72, 1.0, t));
  b.pelvis.position.y = b.y0 - 0.03 * (crouch + land) + 0.09 * air;
  b.hipL.rotation.z = b.hipR.rotation.z = 0.42 * (crouch + land) + 0.3 * air; b.kneeL.rotation.z = b.kneeR.rotation.z = -0.85 * (crouch + land) - 0.65 * air;
  b.body.rotation.z = 0.08 * air - 0.12 * crouch;
  const rest = [b.armS.rotation.x, b.armS.rotation.y, b.armS.rotation.z, b.armE.rotation.z], A = mixN(rest, JUMP_UP, up); arms2(b, A, A); } };
export const SCHOOL_MOVES = ['desk', 'write', 'read', 'raisehand', 'clap', 'paint', 'water', 'petbunny', 'starjump', 'desksip', 'deskwave'];
export const SCHOOL_MOVE_FACE = { desk: 'neutral', write: 'focus', read: 'content', raisehand: 'excited', clap: 'happy', paint: 'happy', water: 'content',
  petbunny: 'happy', starjump: 'proud', desksip: 'content', deskwave: 'happy' };

export const RIG_MOVES = ['idle', 'walk', 'cheer', 'complain', 'dance', 'highfive', 'sit', 'type', 'stype', 'wave', 'sip', 'talk'];
export const OFFICE_MOVES = ['smack', 'smackwalk', 'pongready', 'pong'];
export const ACT_MOVES = ['hug', 'smoke', 'smokeH'];
export const SPORT_MOVES = ['run', 'dribble', 'kick', 'shoot', 'keeper', 'dive', 'catch', 'hold', 'throw', 'punt', 'tackle', 'poke', 'lunge', 'fall', 'airplane', 'kneeslide'];
export const MOVE_NAMES = [...RIG_MOVES, ...OFFICE_MOVES, ...ACT_MOVES, ...SPORT_MOVES];
export const ATHLETE_MOVES = ['jog', 'sprint', 'pass', 'header', 'padel_ready', 'padel_jog', 'padel_sprint', 'forehand', 'backhand', 'volley', 'smash'];
// a character's clips: everyone's, and the moves its module adds (def.moves: names in MOVES)
// def.only: a character that keeps a chosen set instead of the vocabulary (the school's: no office games, no smoke
// break, no sport), plus its own moves
export const movesOf = (def) => (def && def.only ? [...def.only, ...((def.moves) || []).filter((m) => !def.only.includes(m))]
  : [...MOVE_NAMES, ...((def && def.moves) || []).filter((m) => !MOVE_NAMES.includes(m))]);
// clips that play once (the rest loop); glTF has no loop flag, so the bake writes these into face.json and the clip extras
export const ONE_SHOT = ['smack', 'pong', 'hug', 'smoke', 'kick', 'shoot', 'dive', 'catch', 'throw', 'punt', 'tackle', 'poke', 'lunge', 'fall', 'kneeslide',
  'pass', 'header', 'forehand', 'backhand', 'volley', 'smash', 'starjump'];
// which face goes with which move (the game can still override, e.g. "surprised" when coins land)
export const MOVE_FACE = { idle: 'neutral', walk: 'neutral', stype: 'focus', type: 'focus', sit: 'neutral', cheer: 'happy', dance: 'happy', wave: 'wink', complain: 'grumpy', sip: 'content', highfive: 'excited', talk: 'talk',
  smack: 'neutral', smackwalk: 'neutral', pongready: 'neutral', pong: 'neutral', hug: 'happy', smoke: 'content', smokeH: 'neutral',
  run: 'focus', dribble: 'focus', kick: 'focus', shoot: 'excited', keeper: 'focus', dive: 'surprised', catch: 'focus', hold: 'content', throw: 'focus',
  punt: 'focus', tackle: 'focus', poke: 'focus', lunge: 'surprised', fall: 'surprised', airplane: 'excited', kneeslide: 'excited',
  jog: 'neutral', sprint: 'focus', pass: 'focus', header: 'excited', padel_ready: 'focus', padel_jog: 'focus', padel_sprint: 'focus', forehand: 'focus', backhand: 'focus', volley: 'focus', smash: 'excited' };
// the faces a character's moves ask for: the vocabulary's (every character's face.json lists them all, as ever), or
// for a character with its own set (def.only) its clips' alone, the school's moves among them
export const moveFaceOf = (def) => (def && def.only ? Object.fromEntries(movesOf(def).map((m) => [m, MOVE_FACE[m] || SCHOOL_MOVE_FACE[m] || 'neutral'])) : MOVE_FACE);
// office runtime numbers the client applies on top of the clips (model units where noted)
export const OFFICE = { walkTimeScale: 1.75, crossfade_s: 0.22, deskStepBack: 0.18 };
export const TIME_SCALE = { walk: OFFICE.walkTimeScale, smackwalk: OFFICE.walkTimeScale };

const P = () => ({ rotation: { x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; } } });
const PX = { armS: P(), armE: P(), cards: P(), cardE: P() };
// Pose the 13 bones for move `name` at time t. rig: the character's rig numbers (pelvis, rest, propBend); mirrored: as
// its mirror image (a racket move for a right-handed character: mirroredFor).
export function pose(bones, rig, name, t, mirrored = false) {
  const PELVIS = rig.pelvis;
  for (const b of Object.values(bones)) b.rotation.set(0, 0, 0);
  for (const p of Object.values(PX)) p.rotation.set(0, 0, 0);
  bones.pelvis.position.set(...PELVIS);
  if (bones.skirt) bones.skirt.position.set(0, 0, 0); // the school's skirt bone (rig.school): where the pelvis is, unless a seated move lifts it
  MOVES[name].f({ ...bones, ...PX, y0: PELVIS[1], z0: PELVIS[2], rig }, t);
  const a = PX.armS.rotation, e = PX.armE.rotation, c = PX.cards.rotation, ce = PX.cardE.rotation;
  bones.armS.rotation.set(-rig.rest + 1.15 * a.x, a.y, a.z); bones.armE.rotation.set(0, -e.z, 0);
  bones.cardS.rotation.set(rig.rest + 1.7 * c.x, -c.y, 0.3 + 2.2 * c.z); bones.cardE.rotation.set(0, rig.propBend + 0.8 * c.z - 0.6 * c.x + ce.z, 0);
  bones.cards.rotation.set(0, 0, 0);
  if (mirrored) mirror(bones);
}
// Sample a move at fps into an AnimationClip: one quaternion track per bone except root, plus pelvis.position.
// mirrored: the move's mirror image (pose()); only for a rig whose arms mirror each other.
export function makeClip(THREE, bones, rig, name, fps = 30, mirrored = false) {
  if (mirrored && (rig.propBend || 0) !== 0) throw new Error(`${name}: a mirrored move needs arms that mirror each other (propBend ${rig.propBend}, not 0)`);
  const { dur } = MOVES[name], N = Math.round(dur * fps) + 1, times = [], rot = {}, pel = [], sk = [];
  for (const k of Object.keys(bones)) rot[k] = [];
  for (let f = 0; f < N; f++) {
    const t = f / fps; times.push(t); pose(bones, rig, name, t, mirrored);
    for (const [k, b] of Object.entries(bones)) rot[k].push(...b.quaternion.toArray());
    pel.push(...bones.pelvis.position.toArray());
    if (bones.skirt) sk.push(...bones.skirt.position.toArray());
  }
  const tracks = Object.keys(bones).filter((k) => k !== 'root').map((k) => new THREE.QuaternionKeyframeTrack(k + '.quaternion', times, rot[k]));
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pel));
  if (bones.skirt) tracks.push(new THREE.VectorKeyframeTrack('skirt.position', times, sk)); // the school's: its lift (a seated move's)
  pose(bones, rig, 'idle', 0);
  return new THREE.AnimationClip(name, dur, tracks);
}

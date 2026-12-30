// SPDX-License-Identifier: Apache-2.0
// The launch film as a list: which scenes, in which order, how long, and the words over them. (film.mjs takes them, film-shots.js is what happens in them)
// The house with its panels (of which one only sees the bar and the button), and the same without any.
export const PAGES = { house: { ask: 'look=house&peek&still' }, room: { ask: 'look=house&peek&still&calm' } };
// a beat of the film, in seconds: the scenes are so many beats long, and whatever comes down comes down on one
export const B = 0.6;
// world: how loud the world of the scene itself is under the rhythm (a number, or by the second)
export const SCENES = [
  { name: 'open', page: 'house', long: 13 * B, world: (t) => t < 3.2 ? 0.85 : 0.4 },
  { name: 'room', page: 'room', long: 9 * B },
  { name: 'party', page: 'room', long: 4 * B },
  { name: 'build', page: 'house', built: ['pool', 'arcade'], long: 22 * B },
  { name: 'pool', page: 'house', built: ['pool', 'arcade', 'cinema'], long: 4 * B },
  { name: 'cinema', page: 'house', built: ['pool', 'arcade', 'cinema'], long: 4 * B },
  { name: 'ping', page: 'house', built: ['pool', 'arcade', 'cinema'], long: 8 * B },
  { name: 'robot', page: 'house', built: ['pool', 'arcade', 'cinema'], long: 4 * B, files: { fridge: 'packs/default/items/mini-fridge.glb', duck: 'packs/default/items/rubber-duck.glb', dragon: 'packs/default/cast/dragon/dragon.glb' } },
  { name: 'end', page: 'house', built: ['pool', 'arcade', 'cinema', 'canteen', 'pool', 'arcade'], long: 12 * B },
];

// The short one without words and sound that begins again where it ends: so long, and `fade` seconds more, which film-join.js lays over its beginning
export const LOOP = { name: 'loop', page: 'house', built: ['pool', 'arcade'], long: 7.2, fade: 0.6 };

// The words. from, to: seconds in their scene. when: when each word comes (after `from`). Warm white; look: 'ink' (dark, on a light ground),
// 'high' (at the upper edge). Both cuts have the same, or each its own: { wide, tall }. SHADE: a soft shadow under them, where the room is busy
const SHADE = { when: [0], html: () => '<u data-secs=".5"></u>' };
export const WORDS = [
  { scene: 'open', from: 0, to: 4.8 * B, look: 'ink high', say: ['Your merges', 'build this house.'], when: [0, 0, 2 * B - 0.04, 2 * B + 0.02, 2 * B + 0.08] },
  { scene: 'open', from: 8.8 * B, to: 13 * B, look: 'shade', ...SHADE },
  { scene: 'open', from: 9 * B, to: 13 * B, say: ['Your AI agents', 'have desks, too.'] },
  { scene: 'room', from: 0, to: 1.5 * B, say: ['Ship work.'], when: [0, 0] },
  { scene: 'room', from: 2.2 * B, to: 4.7 * B, look: 'ink', say: ['Get a room.'] },
  { scene: 'room', from: 4.8 * B, to: 9 * B, look: 'ink', say: ['Fill it.'] },
  { scene: 'build', from: 0, to: 2.6 * B, look: 'ink', say: ['Ship together.'] },
  { scene: 'build', from: 8.3 * B, to: 11.9 * B, look: 'ink up', say: ['Get the', 'next floor.'] },
  { scene: 'ping', from: 0, to: 5.2 * B, look: 'shade', ...SHADE },
  { scene: 'ping', from: 0, to: 2.2 * B, say: ['Somebody keeps', 'you waiting?'], when: [0, 0, 0, 0] },
  { scene: 'ping', from: 2.3 * B, to: 5.2 * B, say: ['Ping them.'] },
  { scene: 'robot', from: 0, to: 4 * B, say: ['Bring your', 'own robot.'], when: [0, 0, 0, 0] },
  ...['fridge', 'duck', 'dragon'].map((x, i) => ({ scene: 'robot', from: (i + 1) * B, to: (i + 2) * B + (i === 2 ? 1 : 0), look: 'file', hard: true, when: [0], html: () => `<i>${x}.glb</i>` })),
  { scene: 'end', from: B, to: 99, look: 'dusk', when: [0], html: () => '<u></u>' },
  { scene: 'end', from: 5 * B, to: 99, look: 'last', html: () => `<b><i>Agent Office</i></b><em><i>agentontheboard.dev</i></em><small><i>Open source.</i> <i>In your browser.</i></small>`, when: [0, 1 * B, 2 * B, 2.6 * B] },
];
// the picture that stands there before a film begins is its first one; and the one to choose where a feed asks for a cover: all the words, and the dust
export const still = 0, cover = 1.72;
export const css = `* { margin: 0; box-sizing: border-box } body { background: none; font-family: N; color: #fff4e2; overflow: hidden; -webkit-font-smoothing: antialiased }
  .line { position: absolute; left: 44px; bottom: 38px; font: 900 48px/1.02 N; letter-spacing: -.022em; text-shadow: 0 1px 2px rgba(40, 20, 8, .5), 0 2px 18px rgba(40, 20, 8, .55) } .line span { display: block } .line i { display: inline-block; font-style: normal; transform-origin: 0 100% }
  .ink { color: #3a2a20; text-shadow: none } .up { bottom: auto; top: 34px }
  .none { display: none } .shade { inset: 0 } .shade u { position: absolute; inset: 0; background: radial-gradient(74% 86% at 4% 100%, rgba(30, 16, 8, .72), rgba(30, 16, 8, .4) 45%, rgba(30, 16, 8, 0) 100%) }
  .tall .line { left: 34px; right: 34px; bottom: auto; top: 112px; font-size: 54px } .tall .high { top: 72px }
  .tall .shade { inset: 0 } .tall .shade u { background: linear-gradient(rgba(30, 16, 8, .62), rgba(30, 16, 8, .58) 20%, rgba(30, 16, 8, .3) 29%, rgba(30, 16, 8, 0) 40%) } .tall .open u { mask-image: radial-gradient(62% 13% at 86% 2%, transparent 52%, #000 100%) }
  .dusk { inset: 0; bottom: 0 } .dusk u { position: absolute; inset: 0; background: radial-gradient(95% 120% at 75% 40%, rgba(8, 8, 34, 0) 30%, rgba(8, 8, 34, .62) 100%) } .tall .dusk { inset: 0; top: 0 } .tall .dusk u { background: radial-gradient(120% 80% at 50% 58%, rgba(8, 8, 34, 0) 35%, rgba(8, 8, 34, .66) 100%) }
  .file { bottom: 146px; font-size: 30px; color: #ffd05e } .tall .file { top: 232px; font-size: 30px; color: #b3471b; text-shadow: none }
  .last { bottom: auto; top: 50%; transform: translateY(-50%); text-shadow: none } .last b { display: block; font: 900 76px/1 N } .last em { display: block; margin-top: 16px; font: 900 34px N; font-style: normal; color: #ffc861 } .last small { display: block; margin-top: 10px; font: 700 21px N; color: #cfd6f2 }
  .tall .last { top: 104px; transform: none; text-align: center } .tall .last b { font-size: 74px }`;

// SPDX-License-Identifier: Apache-2.0
// Runs in the demo (pictures.mjs puts it there): the picture beside the points. A design review in the evening, and the burger has concerns.
// The room, the things, the clothes, the faces and the moves are those of the game. Set for the photo is only who stands where, a low sun, and a sign that glows more.
//   await review({ tall })      then the picture stands on the canvas and does not change any more. tall: closer, with fewer guests, for a phone
const at = (p) => import(`/world${p}`), { cos, sin } = Math;
const TURN = 0.4, TABLE = [7.5, 4.6], SUN = { to: [0.95, 0.75, 0.9], colour: [0.55, 0.37, 0.23] }, LIGHT = 1.14, STEP = 1 / 30, REST = 100;
/** A place in the room, as the camera sees it from the middle of the table: how far to the right, how far towards the camera, how high. */
const place = (right, near, high = 0) => [TABLE[0] + right * cos(TURN) + near * sin(TURN), high, TABLE[1] - right * sin(TURN) + near * cos(TURN)];
// [the thing, x, z, turn], as the office keeps it: quarter metres, eighths of a turn. (The burger stands on the key: else the pizza would hide it)
const things = (tall) => [['rug', 30, 18, 0], ['pizza-table', 30, 18, 0], ['enter', 27, 13, 0], tall ? ['duck-xl', 20, 8, 1] : ['duck-xl', 16, 10, 1], ['aquarium', 13, 3, 0], ['plant', 19, 5, 0], ['sudo', 26, 0, 0], ['reactor', 38, 5, 0]];
// Who comes: which body, where (right, near, high), turned how far to the right, in what, with which face, in which moment of which move, and where they look
const guests = (tall) => [
  { body: 'bot-gold', at: [0, -1.4, 0.36], turn: 0, wears: 'burger', face: 'oops', move: ['hug', 0.6], sees: [0, 1.4, 1] },
  { body: 'bot-blue', at: [-1.2, -1.5], turn: 0.3, wears: 'ghost', face: 'surprised', sees: [0.1, -0.4, 1.5] },
  { body: 'bot-violet', at: [1.2, -1.45], turn: -0.3, wears: 'wizard', face: 'thinking', move: ['talk', 0.3], sees: [-0.1, -0.5, 1.5] },
  { body: 'corgi', at: tall ? [1.05, 0.88] : [1.3, 1], turn: -1.75, move: ['sit', 0.2], sees: [0, 0, 1] },
  ...(tall ? [] : [
    { body: 'bot-mint', at: [-2.1, -0.75], turn: 0.45, wears: 'dino', face: 'joy', move: ['idle', 0.3], sees: [0.3, 0.6, 1.4] },
    { body: 'bot-coral', at: [2, -0.8], turn: -0.45, wears: 'king', face: 'happy', sees: [-0.3, 0.6, 1.4] },
    { body: 'bot-sky', at: [2.65, 0.05], turn: -0.25, wears: 'banana', face: 'wink', move: ['hug', 0.72], sees: [1.5, 6, 2] }, // (this one looks at us)
  ]),
];
globalThis.review = async ({ tall = false } = {}) => {
  const { Vector3 } = await import('three/webgpu'), { Room } = await at('/home/room.js'), { CAST } = await at('/office/crowd.js'), { wardrobe } = await at('/home/worn.js'), stage = globalThis.game, list = things(tall);
  const room = new Room(stage, 'monolith'), { light, view } = room, { camera } = view; room.calm = true; room.hush = true;
  await room.load(list.map(([id]) => id), CAST); room.setHour('evening'); await room.set({ wall: 'blueprint', floor: 'oak', things: list });
  const crew = guests(tall).map(({ body, at: [right, near, high = 0], turn, wears, face = 'happy', move: [move, from] = ['idle', 0.2], sees }, i) => {
    const w = room.join(room.kit.make(body), { id: `guest-${i}` }), [x, , z] = place(right, near), r = w.robot; w.acts = true; w.high = high; w.wears = wears ? { outfit: wears } : null;
    w.at(x, z, TURN + turn); r.feel(face); r.play(move, { fade: 0, from, speed: 1e-4 }); r.lookAt?.(new Vector3(...place(...sees))); return w;
  });
  const picture = room.pictures(), clothes = wardrobe(room), done = await picture.ready(light); await light.first; room.rail = await clothes; room.update(1); picture.blur.value = 0.3; picture.glow.value = 0.5; stage.picture.lit.setSize(8, 8);
  light.sunFrom(SUN.to, SUN.colour); light.exposure.value = LIGHT; light.still.shadow.needsUpdate = true; for (const p of room.things) if (p.id === 'sudo') p.power = 4; room.settle({ times: 3 });
  // the camera. (A phone shows only the middle of the tall picture: style.css)
  const far = 8.3, high = 0.25, to = tall ? place(0.05, -0.2, 1.03) : [7.72, 1, 4.15]; view.is.far = far; camera.fov = tall ? 31.5 : 24; camera.aspect = innerWidth / innerHeight; camera.view = null;
  camera.position.set(to[0] + sin(TURN) * cos(high) * far, to[1] + sin(high) * far, to[2] + cos(TURN) * cos(high) * far); camera.lookAt(...to); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  // when everybody is dressed and the light has gone round the room, three seconds more; then everything stands still
  let rest = 0; const still = new Promise((ready) => {
    stage.frame = () => {
      const dt = rest < REST ? STEP : 0; room.update(dt); for (const w of crew) { w.busy = 9; w.robot.blink = 9; w.update(dt); if (w.high) w.show(w.high); } room.draw();
      if (!light.busy && light.turn >= 1 && crew.every((w) => !w.wears || w.body?.clothes) && ++rest === REST + 2) ready();
    };
  });
  done(); picture.size(); room.ball(); await still;
};

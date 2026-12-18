# Character kit

The character kit turns a model into an Agent Office character: a glTF binary (`.glb`) with the shared 13-bone rig and one
animation clip per move, a live face atlas, a `face.json` that tells the client how to play it, and a preview sheet. The
six bots of the default pack (`packs/default/cast/`) are made with it, and so can yours. It also makes **pets**: a
four-legged companion with its own 8-bone rig that follows a person round the office (see [Pets](#pets)).

- Code: `packs/tools/character-kit/` (Apache-2.0).
- Default cast sources: `packs/tools/character-kit/bots/` (one module per bot) and `pets/` (the default pack's five pets).
- Output layout, per character: `<cast dir>/<id>/<id>.glb`, `face_atlas.png`, `face.json`, `preview.png`.

| Path | What it does |
|---|---|
| `rig/skeleton.mjs` | the 13 bones and the rig numbers that place them |
| `rig/moves.mjs` | the move library: every move is a function of time, sampled into clips |
| `rig/face.mjs` | the live face: eyes, brows and mouth drawn from a few numbers per expression |
| `rig/parts.mjs` | parts route: shapes, materials and skin bindings for characters built from three.js shapes |
| `rig/mesh.mjs` | mesh route: one textured mesh is normalized, straightened and skinned by region |
| `rig/pet.mjs` | pets: the 8 bones, the five pet moves, and the mesh route for an animal standing square |
| `bake/` | the bake: headless Chrome page, face atlas, GLB writer, validator, preview renderer |
| `bake.mjs` | the bake runner (command line) |
| `check.mjs` | the checker for any cast folder (command line) |
| `bots/` | the default cast and its shared helpers (`common.mjs`) |
| `pets/` | the default pack's pets: `robo-pup.mjs`, `turtle.mjs`, `hamster.mjs`, `corgi.mjs`, `dragon.mjs` |
| `robots/` | the sport worlds' player robot (`player-bot.mjs`, `robot-kit.mjs`): see [Athletes](#athletes) |

## Quick start

You need Node 22 or newer, pnpm, and Google Chrome or Chromium. The bake renders in headless Chrome with software WebGL
(SwiftShader), so it needs no GPU and does not load the one you have. If Chrome is not in a standard place, set
`CHROME=/path/to/chrome`.

```sh
cd packs/tools/character-kit
pnpm install --frozen-lockfile        # three.js, glTF-Transform, esbuild, meshoptimizer (pinned dev dependencies)
pnpm run bake:default                 # bakes bots/*.mjs and pets/*.mjs into packs/default/cast/
pnpm run check:default                # checks packs/default/cast/
node bake.mjs my-bots/ --out /tmp/cast   # your own characters: a module, or a folder of modules
node check.mjs /tmp/cast                 # a cast folder, or one character folder
```

`node bake.mjs <character.mjs | folder> [...] [--out <cast dir>] [--no-preview]` writes to `./cast` when `--out` is not
given. A folder bakes every `.mjs` file in it whose default export has an `id` (helpers such as `common.mjs` are skipped).
Both commands exit with code 1 when a check fails. A bake is deterministic: the same sources give byte-identical files.

## Model space, scale and facing

Characters are built in **model space**:

- 1.0 model unit is the character's height. The bake scales it to metres with `scale` (metres per model unit, default
  **1.56**, the office's standard height). Parts may stick out above 1.0 (an antenna, a lid).
- Feet at y = 0, **+y up**, **+x is the front**, **+z is the viewer's left** (when you look at the character's face).
- The bind pose is a **T-pose**: both arms level along z at shoulder height, legs straight down.

The GLB is written in the glTF frame: +Y up, the character faces **+Z**, metres, feet at y = 0 (model space turned by -90
degrees about Y and scaled). So in the GLB, the viewer's left is -X.

## The skeleton

Every character has the same 13 joints in this order (the skin's joint list), so one client code path drives every pack.
Positions are model-space numbers from the rig (see the next table); "free" and "prop" are the two arms.

| # | Bone | Parent | Where it sits | What moves it |
|---|---|---|---|---|
| 0 | `root` | none | the floor under the character (0, 0, 0) | nothing (the game moves the whole character) |
| 1 | `pelvis` | `root` | hip centre, `pelvis` | translation (bob, hop, sit) and rotation |
| 2 | `body` | `pelvis` | the same point as `pelvis` | rotation: torso and head lean, tilt and turn |
| 3 | `hipL` | `pelvis` | hip on +z (viewer's left, glTF -X) | leg swing |
| 4 | `kneeL` | `hipL` | knee at `kneeY` | knee bend (the foot is part of the shin) |
| 5 | `hipR` | `pelvis` | hip on -z (viewer's right, glTF +X) | leg swing |
| 6 | `kneeR` | `hipR` | knee at `kneeY` | knee bend |
| 7 | `armS` | `body` | free arm shoulder, z = -`sh` | arm lift, swing, turn |
| 8 | `armE` | `armS` | free arm elbow, z = -`el` | elbow bend |
| 9 | `cardS` | `body` | prop arm shoulder, z = +`sh` | arm lift, swing, turn |
| 10 | `cardE` | `cardS` | prop arm elbow, z = +`el` | elbow bend |
| 11 | `cards` | `cardE` | prop hand, z = +`hand` | hang held things here (a card, a cup, a phone, an athlete's racket); turned only as the wrist of the mirrored padel strokes |
| 12 | `hand` | `armE` | free hand, z = -`hand` | follows the free forearm; the padel strokes turn it (the wrist) |

The **free arm** waves, smacks and plays padel (a character whose module says `racketHand: 'right'`, as the athletes'
do, plays its racket moves mirrored: its racket is in the prop hand, the right); the **prop arm** holds things. Bones
have no rotation at bind, and `armS`, `armE`, `cardS` and `cardE` use Euler order ZYX in the move maths. Every clip has
one rotation channel per bone except `root`, plus the `pelvis` translation: 13 channels, keyed at 30 frames per
second.

Rig numbers (model units unless noted), given in the character module's `rig`:

| Number | Default | Meaning |
|---|---|---|
| `pelvis` | `[0, 0.22, 0]` | pelvis and body bone position |
| `hipZ` | 0.085 | hips at pelvis height, `hipZ` to each side |
| `kneeY` | 0.11 | knee height |
| `armX`, `armY` | 0, 0.5 | the shoulder line (front-back position and height) |
| `sh`, `el`, `hand` | 0.3, 0.43, 0.57 | distance from the middle (abs z) of shoulder, elbow and hand |
| `rest` | 1.25 | how far the arms hang below level at rest (radians) |
| `propBend` | 0 | the prop arm's elbow bend at rest (radians; 1.35 holds a prop up in front) |

Keep the arm length (`hand` - `sh`) near 0.27 and the shoulders at the body's side: the desk moves (`type`, `stype`) and
the act moves (`hug`, `smoke`) are tuned for the office desk at the standard scale.

## Two ways to build a character

A character is an ES module whose default export describes it. Pick one of two routes.

### Parts route: build from three.js shapes

Give `build(THREE, kit)`. It returns the parts, the face surface and optional attachments. This is how the default bots
are made. A short example:

```js
// SPDX-License-Identifier: Apache-2.0
import { FACE_INK, faceLayout, limbs, rigFor } from './common.mjs';

export default {
  id: 'bot-example',              // ^[a-z0-9][a-z0-9_-]*$, also the folder and file name
  colour: '#3fcf9f',
  rig: rigFor(0.31),              // rig numbers: shoulders at |z| = 0.31, the shared arm length
  face: { ...faceLayout(0.585, 0.135), eyes: 'oval', ...FACE_INK },   // see "The live face"
  build(THREE, kit) {
    const { mat } = kit, parts = [];
    const shell = mat.plastic('body', 0x3fcf9f), screen = mat.satin('screen', 0xeefaf4);
    parts.push(kit.rigid(kit.roundedBox(THREE, [0.44, 0.7, 0.62], 0.11, [0, 0.55, 0], 8), shell, 'body'));
    const fp = kit.facePlate(THREE, () => 0.22, { yc: 0.585, h: 0.34, w: 0.4 });
    parts.push(kit.rigid(fp.geometry, screen, 'body'));
    parts.push(...limbs(kit, { limb: mat.rubber('rubber'), hand: mat.satin('hands', 0xf6f3ec), boot: mat.rubber('boots') }));
    return { parts, faceSurface: fp.surf };
  },
};
```

- `parts`: `{ geometry, material, weights }` items. Geometry is a three.js `BufferGeometry` in model space at bind.
  `weights(x, y, z)` returns `[[bone, weight], ...]` for a vertex; use `kit.rigid(geometry, material, bone)` for a part
  that moves with one bone, `kit.armWeights(boneA, boneB, joint, blend)` for an arm that bends at |z| = joint, and
  `kit.legWeights(boneA, boneB, joint, blend)` for a leg that bends at y = joint.
- The bake welds each part, then merges all parts into one skinned mesh with one primitive per material.
- `faceSurface(y, z)` gives the x of the surface the face is drawn on (the front). `kit.facePlate(...)` returns a raised
  panel that hugs any surface, and its own `surf`.
- `attach` (optional): `[{ name, bone, object }]`, three.js objects in model space at bind. Each becomes a node under
  its bone (extras `{ item, bone }`) and is listed in `face.json` `items`.

The `kit` object holds:

| Group | Members |
|---|---|
| context | `THREE`, `rig` (the rig numbers in use), `doc` (the page document, for canvas textures), `smooth(a, b, x)` |
| materials | `kit.mat.plastic(name, colour)` (clearcoat), `satin`, `rubber`, `metal` (brushed normal map), `chrome`, `glow(name, colour, intensity)` |
| shapes (each takes `THREE` first) | `lathe(THREE, r(y), y0, y1, { kx })` (returns `{ geometry, surf }`), `roundedBox(THREE, [x, y, z], radius, at)`, `capsule(THREE, a, b, r)`, `sphere(THREE, at, r)`, `cylinder`, `torus`, `tube(THREE, points, r)`, `facePlate(THREE, surf, { yc, h, w })`; and `uvScale(geometry, su, sv)` |
| bindings | `rigid`, `armWeights`, `legWeights` |
| low level | `mergeParts`, `weldGeometry`, `brushedNormalMap`, `rng(seed)` (seeded, for repeatable textures) |

`bots/common.mjs` adds helpers the default bots share: `rigFor(sh)` (the shared rig), `faceLayout(c, h)` (a face that
fits a decal of half-size `h` at height `c`), `limbs(kit, materials)` (hose arms with mitten hands, legs with boots),
`dots(...)` (status lights) and `profile(points)` (a smooth radius profile for `lathe`).

Material names matter to the Agent Office client: it treats a material named **`body`** as painted plastic (metallic 0,
roughness kept between 0.42 and 0.7, a light clearcoat). Other materials keep their glTF values and get no clearcoat. Name
a metal shell something else (the gold bot uses `gold`). The face decal is drawn by the client's own face shader.

### Mesh route: rig a textured mesh

Give `mesh` instead of `build`:

```js
export default {
  id: 'my-character',
  mesh: 'my-character.glb',       // path relative to this module
  facing: '+z',                   // the source's front: '+z' (glTF default), '-z', '+x' or '-x'
  rig: { sh: 0.3, el: 0.43, hand: 0.57, armBand: [0.43, 0.6] },   // rig and region numbers (tables above and below)
  face: { /* face settings, plus fit or erase: see below */ },
  material: { roughness: 0.55 },  // optional: MeshPhysicalMaterial settings for the body
  scale: 1.56,                    // optional: metres per model unit (the character's height)
};
```

Mesh requirements:

- A `.glb` or `.gltf` file. The kit takes the **first node with a mesh** and its **first primitive**, with the node's
  world transform applied. Merge the body into one primitive first.
- `TEXCOORD_0` and a **base colour texture** are required; the texture is copied into the GLB byte for byte.
- Any size and position: the mesh is scaled to 1.0 tall, feet (its lowest point) at y = 0, centred front to back and
  side to side. Make the height you give in `scale` match the look you want.
- Facing: say where the front is with `facing`. The kit turns the mesh so the front is +x in model space.
- Pose: a **T-pose**, arms level and straight out to the sides. An A-pose works with `rig.droop` (below), which swings the
  arms up before skinning.
- Legs apart below the pelvis, arms clear of the body beyond |z| > `sh`. Skinning is by region, so the shape decides it.
- A smooth face area if you want a live face. A painted or sculpted face can be flattened with `face.erase`.
- Keep it light: up to about 25,000 triangles and a 1024 to 2048 px texture.
- Only your own work, or inputs under CC0 or another licence that allows it. Record credits in the pack (see below).

Region numbers for the mesh route (in `rig`, model units, defaults in brackets):

| Number | Meaning |
|---|---|
| `legTop` (0.22), `legHalf` (0.2) | the leg box: below `legTop`, within |z| < `legHalf` |
| `legR`, `legX`, `shoeTop` | only what lies near the leg axis is leg (for coats and capes): radius, axis x, shoe height |
| `armBand` (`[0.42, 0.62]`) | the height band of the arms; beyond |z| > `sh` inside it is arm |
| `root0` (0.28), `root1` (0.31) | where the arm eases from the body into the shoulder bone (abs z) |
| `rod` (0.04) | the arm's radius near its root |
| `droop` | arms modelled hanging: `[angle below level (rad), pivot y, pivot abs z, fist abs z, fist y]`, or `{ p: [x, y, abs z], f: [x, y, abs z] }` for arms that also reach forward |

Face extras for the mesh route: `fit: [y0, y1, halfWidth]` fits a smooth surface to the front of the face (vertices with
x > `front`); `erase: [[y0, y1, z0, z1], ...]` flattens painted features in those boxes onto that surface (the live face
replaces them); `skip: [abs z, y]` leaves out vertices beyond that |z| below that y (hands near the face). Without
`fit` or `erase` the character has no live face, and `face.json` says so (`liveFace: false`).

## The move vocabulary

Every character gets all 35 clips: the 19 office moves below and 16 sport moves (the soccer match). A module can add
moves of its own from `ATHLETE_MOVES` (its `moves`: the athletes add all eleven). A module can instead list the only
moves it has (`only`, from the whole vocabulary), and `face.json` lists them too (`moves`). A move is a function of
time (`rig/moves.mjs`); the bake samples it at 30 fps.

| Move | Seconds | Loop | Face | What it is |
|---|---|---|---|---|
| `idle` | 2.4 | yes | neutral | standing, a soft sway and breath |
| `walk` | 0.9 | yes | neutral | a walk cycle (play at time scale 1.75) |
| `cheer` | 1.6 | yes | happy | hops with both arms up |
| `complain` | 2.0 | yes | grumpy | leans back, shakes a fist and stomps |
| `dance` | 1.6 | yes | happy | a happy dance |
| `highfive` | 1.4 | yes | excited | the free arm reaches up and slaps |
| `sit` | 2.4 | yes | neutral | seated, legs forward |
| `type` | 1.2 | yes | focus | seated, typing |
| `stype` | 1.2 | yes | focus | standing at a desk: the free fist taps the desk top, the prop hand rests up by the face (tuned for the office desk) |
| `wave` | 1.0 | yes | wink | waves with the free arm |
| `sip` | 2.0 | yes | content | sips a drink held in the free hand |
| `talk` | 1.4 | yes | talk | turns a little and gestures with the free arm |
| `smack` | 1.62 | no | neutral | office: winds up and smacks with the free arm |
| `smackwalk` | 0.9 | yes | neutral | office: walks with the smacker raised (time scale 1.75) |
| `pongready` | 2.4 | yes | neutral | office: padel racket arm up and forward |
| `pong` | 0.32 | no | neutral | office: one forehand |
| `hug` | 2.4 | no | happy | both arms come up, turn forward and bend in, as if round a friend, with a lean in; lets go in the last 20 % |
| `smoke` | 2.6 | no | content | a break: from the `smokeH` hold, the free hand comes up to the mouth, stays, and goes back down |
| `smokeH` | 2.4 | yes | neutral | a break: the free hand held in front of the chest, forearm up, a small flick now and then |

**Sport moves** (`SPORT_MOVES`, for the soccer match: `docs/soccer-match.md`). The match view starts each one-shot so
the foot or the hands meet the ball at the match plan's time, paces the loops by the player's speed, and turns or rolls
the whole character for dives and slides (game code), so these clips stay on the spot.

| Move | Seconds | Loop | Face | What it is |
|---|---|---|---|---|
| `run` | 0.6 | yes | focus | a run: long strides, the arms pumping, a forward lean |
| `dribble` | 0.5 | yes | focus | a short-stride run, low over the ball, a push of the right foot each cycle |
| `kick` | 0.62 | no | focus | a pass with the right foot: back, through the ball at 0.24 s, follow through |
| `shoot` | 0.85 | no | excited | a shot: a bigger swing through the ball at 0.3 s and a hop on the standing leg |
| `keeper` | 1.2 | yes | focus | the keeper's ready stance: knees bent, hands out |
| `dive` | 1.9 | no | surprised | a keeper's dive: take-off, stretched with both arms past the head, curled round the ball, up again |
| `catch` | 1.1 | no | focus | the hands go to the ball at 0.3 s and bring it to the chest |
| `hold` | 2.4 | yes | content | standing with the ball held at the chest |
| `throw` | 0.8 | no | focus | the keeper throws the ball out overarm (out of the hand at 0.4 s) |
| `punt` | 0.9 | no | focus | the keeper drops the ball and kicks it long (contact at 0.4 s) |
| `tackle` | 1.25 | no | focus | a sliding tackle, feet first, the right leg out at the ball |
| `poke` | 0.6 | no | focus | a standing tackle: the right foot pokes the ball away |
| `lunge` | 0.9 | no | surprised | a defender beaten by a dribble: a late reach with a turn |
| `fall` | 1.4 | no | surprised | tripped: down on hands and knees, and up again |
| `airplane` | 1.2 | yes | excited | a goal's run with the arms out like wings |
| `kneeslide` | 1.6 | no | excited | a goal's slide on the knees with the arms up |

**Athlete moves** (`ATHLETE_MOVES`: only a module that lists them in `moves` has them; the athletes do). The soccer
match calls its moves by name (`client/app/soccer/match/soccer_moves.gd`) and plays these where a character has them,
the office's sport moves where not. The padel court starts each stroke so the racket meets the ball at the hit, and
stands the hitter so: where the stroke's racket head is at the contact (`Athletes.RACKET_REACH`, each character's, measured
from these clips with the body held still; the court fades its players' clips in quicker than a stroke reaches the
ball, so that holds whatever played before the stroke; a changed stroke clip needs it measured again, and
`test_padel_world` measures it). The athletes play padel right-handed, from one declaration: their module says
`racketHand: 'right'`, so the bake plays the racket moves (`RACKET_MOVES`: the ready stance, the padel runs and the
strokes, written for the free arm) mirrored (`pose()` swaps left and right, exactly) and writes `racketHand` into
`face.json`, and the client hangs the racket on the prop arm's hand by it (`cards`, `Athletes.racket_bone`): the
forehand is on the athlete's right. Without it (the office's bots) the moves play as written and the racket, their
pong's, is in the free hand (`hand`). A rig whose prop arm is bent at rest (`propBend`) has no mirror image: the bake
refuses to mirror for it. A racket in the hand points along the forearm's own forward axis (across the forearm, not
along it): the strokes are keyed poses of both arms (`propAs` puts the prop arm as the mirror image of free-arm
numbers), the racket hand's wrist (the `hand` bone's own turn) and the body that hold it so. Keys marked `via` are
passed through without a stop; they steer the arm, the mitt and the racket around the big round head, the body and
the other arm. Every racket move starts and ends at the ready stance, its racket a hand's width clear of the face:
the client's mixer composes the two clips of a cross-fade (it does not go straight from pose to pose), and from a
racket held near the face a fade into a stroke, a run or an office move (idle, cheer) would swing it through the head.
`test_padel_contacts` replays the club's demo match as drawn: no racket goes through its own player's body or their
visor or sweatband (in a stroke, a run, a cheer or a cross-fade between them), and from the club's camera (a
computer's window, a phone held upright and sideways) the ball and the racket head are seen at every hit, never behind
the hitter's own body, and at most half of the racket's rim is. `test_padel_game_strokes` and
`test_padel_game_strokes_phone` play the padel game a person plays (a demo game each to its end and through the
winner's dance, on a computer's window and on a phone held sideways), whose racket is 1.3 times the club's and whose
strokes play quicker: a forehand, a backhand and a volley start ahead of their hit, when the match foresees it within
7 steps and at least 4 (`PadelSim.next_hit` plays it on ahead on a copy, so the same seed still plays the same match;
`PadelView.FORESEE`, `FORESEE_MIN`; a hit seen 1 to 3 steps ahead gets its stroke at the hit), paced so that the clip
meets the ball as the ball leaves, and a forehand or a backhand is the one the ball's side picks at the hit, as the
player turns to it then; a smash and a power shot start at their hit, and the game holds the ball for them. A person's
player (and a live guest's, on the host) is looked at again each step while its stroke runs, and the stroke is paced
again to meet the hit foreseen then (`PadelView.REPACE`). A smash pressed after the look cuts the running stroke
(`PadelView.SMASH_CUT`): the smash's clip goes on from where its racket is near the cut stroke's contact, fades in
before its racket goes behind the head (a longer fade drew it through the headphones), and meets the ball as the match
lets it go. The leave dialog takes back a stroke not yet at its contact (the match stops under it). The clips meet the
ball beside the hip and the match hits it in front of the player, 0.6 to 1.1 m apart, so the view draws the ball at
the racket around the hit (`PadelView.BALL_LET_GO`; the match's ball stays where the sim has it): its path bends
toward where the racket head will be at the clip's contact, the frame nearest the contact draws its centre at the
racket head, a held ball (a smash's, a power shot's) goes to the racket during the hold and flies on from it at the
contact, and the ball goes back to its own path over 0.3 s; the hit's sparks come from the racket head. A live guest's
own screen runs no match and foresees no hit: its strokes start as the host's news of the hit comes, and the news says
whether the ball was taken out of the air (a volley) and how long the match holds it, so a smash's and a power shot's
ball meets the racket there too. One racket draws the ball at a time, the one whose hit comes first, and no step of
the drawn ball is more than 0.25 m longer than the ball's own at its speed (`PadelView.BALL_PULL`): a hit foreseen
wrong (a person's keys, or a live guest's player far from where the look had them) never throws the ball, it passes
the racket by. There no racket goes through its own player's body either, and at every forehand's, backhand's,
volley's and smash's contact the ball's centre is at the racket head, the drawn ball never moving a step much longer
than the ball's own. Each stroke fades in over the same share of its clip as the club's (`Athletes.quickest_lead`), at
its own pace, and in a stroke and in the winner's dance the racket is not turned to the camera: it is held as the
stroke holds it, its head dropped 20 degrees in the hand (`PadelView.STROKE_DROP`), and it turns back to the camera
over the base layer's own fade, about its handle only. In a backhand, a volley and a smash the held racket does turn a
little toward the camera about its handle (held as the stroke holds it, its face was often edge-on, a thin line): at
most 25 degrees in a volley and a smash, 10 in a backhand, whose swing passes close in front of the body
(`PadelView.STROKE_TURNS`), over the 0.05 s before the hit on the clip's own clock: at their hit its face shows at
least as much as with no turn, but where it is rolling over to its other side then. Where the face passes edge-on, the
turn goes over to its other side at most 750 degrees a second (`PadelView.TURN_RATE`): it rolls over in 0.07 s (a
backhand's in 0.03 s), not in one frame. At 120 frames a second a frame often falls as the face passes edge-on at the
hit, and there it shows less: a smash's and a volley's about 0.45 of the face against 0.54 with no limit, and a
backhand's hit comes while its face rolls over (turned about 4 degrees, not 10). Not in a forehand: turned all through
the stroke, its rim went through the body. The game paces its smash as if it met the ball at 0.5 s of its clip
(`PadelView.GAME_SMASH_LEAD`), not at 0.38 s, and keeps its act as long as before: at the hit, while the game still
holds the ball, the racket is in front of the player, not beside the ear. As in `test_padel_contacts`, the body is the
clip's pose; here the life modifier is off too (its breath and head turn run on the real time between frames, which
the racket's turn to the camera would read). The padel moves keep the boots flat on the court (the boots are rigid on
the shins: the shins stay near upright) and the feet planted through a stroke.

| Move | Seconds | Loop | Face | What it is |
|---|---|---|---|---|
| `jog` | 0.72 | yes | neutral | an easy run: short strides, the forearms up and close (paced by speed, as `run`) |
| `sprint` | 0.5 | yes | focus | flat out: long strides, a strong arm drive, a little turn of the body each step |
| `pass` | 0.62 | no | focus | a side-foot pass with the right foot, the ball met at 0.24 s |
| `header` | 0.9 | no | excited | a header: a crouch, the head back, a nod through the ball at 0.35 s, a soft landing (on the spot: the view lifts the player) |
| `padel_ready` | 1.2 | yes | focus | the padel ready stance: knees bent, the racket out in front of the chest in the right hand, its head up across the body, a hand's width clear of the head, the other hand forward, a small bounce |
| `padel_jog` | 0.72 | yes | focus | a padel player's easy run: the jog's legs with the ready stance's arms (the racket up in front, a small pump), so a run fades into the stance or a stroke with the racket clear of the head |
| `padel_sprint` | 0.5 | yes | focus | a padel player's run flat out: the sprint's legs with the ready stance's arms |
| `forehand` | 0.75 | no | focus | a ground stroke on the racket's side (the right): the shoulders turn and the racket goes out and back, through the ball at 0.3 s out at the side with its face to the net, a finish across the body |
| `backhand` | 0.75 | no | focus | a slice across the body, played side-on: the shoulders turned away and the racket taken back high over the left shoulder (the other hand down and back, out of its way), down through the ball at 0.3 s low and out on the left, beside the hips, its face to the net (below and beside the head: seen from both ends of the court, on a computer and on a phone held either way), then on forward |
| `volley` | 0.5 | no | focus | a short block at the ball out of the air, in front and out on the racket's side (clear of the head from behind), met at 0.18 s and held, from the ready stance: out low and in front first, up to the ball late |
| `smash` | 0.95 | no | excited | the racket up behind the head (the other hand up at the ball), a hop, the arm and the racket up over the shoulder through the ball at 0.38 s high in front of the head (about 1.15 m up, the robot's own height; clear of a visor's brim), down across the body |

**School moves** (`SCHOOL_MOVES`: only a character that lists them in its own move set has them). The seated ones keep
the pelvis at its standing height with the thighs level, so a character sits on its own place on a chair and at a desk
of the heights its `face.json` gives (`looks.seat_m`); the feet hang free and swing, and a school rig's `skirt` bone
lifts so a skirt's back and sides lie on the seat. The arm poses are solved so the mitts land on their marks (the desk
top, a book held up, an easel's canvas, a bunny's back); the teacher has its own (longer arms on narrower shoulders)
and leans in less at the teacher's desk (`POSES` `LEAN`).

| Move | Seconds | Loop | Face | What it is |
|---|---|---|---|---|
| `desk` | 2.4 | yes | neutral | sitting at the desk, both forearms on its top |
| `write` | 1.6 | yes | focus | sitting, leaning in: the left mitt holds the page, the right writes small loops (the pencil shows) |
| `read` | 3.2 | yes | content | sitting, an open book held up in both mitts, a page turned now and then (the book shows) |
| `raisehand` | 2.4 | yes | excited | sitting up tall, a little hop on the seat as the right arm goes up, then waving a little with a bounce |
| `clap` | 1.0 | yes | happy | standing, the mitts meet in front of the chest twice a second |
| `paint` | 2.0 | yes | happy | standing at an easel: the right mitt paints up and down on the canvas (the brush shows) |
| `water` | 2.4 | yes | content | the right mitt holds the watering can out and tips it to pour, the left on the hip (the can shows) |
| `petbunny` | 2.0 | yes | happy | up on both knees by the class bunny, leaning over it, the right mitt strokes its back (a client sends hearts up) |
| `starjump` | 1.0 | no | proud | a star earned: a small happy jump, both arms up in a V, a soft landing (a client bursts sparkles round the head) |
| `desksip` | 2.0 | yes | content | the teacher's: sitting at the desk, the right forearm on its top, the left mitt brings the mug up for a sip (the mug shows) |
| `deskwave` | 1.0 | yes | happy | the teacher's: sitting at the desk, the right forearm on its top, the left arm up, waving to the class |

A rig with `school` (`student` or `teacher`) has an `idle` of its own: a gentle bounce at the knees, small tilts of the
head and a little sway of the arms; the teacher's is calmer. Every other cast keeps its idle as it was.

The client also reads, from `face.json` `office`: play `walk` and `smackwalk` at time scale 1.75, crossfade 0.22 s
between moves, and step back `deskStepBack_m` from the desk for every move but `stype`. Hops, spins, squash and
knock-back are game code on the whole character, not clips. `smack` is baked for a same-size target and the default
smacker (`face.json` `smack`).

## The live face

The face is a decal mesh under the `body` bone, textured from an atlas. The client shows one tile at a time, so eyes,
brows and mouth animate with no extra geometry.

**Expressions** (10, `face.json` `faces`): `focus`, `neutral`, `happy`, `excited`, `wink`, `surprised`, `grumpy`,
`content`, `tired`, `talk`. Each is a few numbers in `rig/face.mjs` (`FACES`): eye opening, closed-eye arc, lid cut,
brow tilt and lift, smile, mouth opening, round mouth, width, sparkles, wink. A character can retune any expression with
`face.over: { happy: { smile: 0.8 } }`.

Two more a character can ask for (`face.extra`: `['thinking', 'proud']`, `EXTRA_FACES`): `thinking` (the eyes looking
up and aside, one brow up, a small mouth to one side) and `proud` (star eyes and a wide smile). `face.blush` (a CSS
colour) draws soft cheeks on every tile. The default cast and the athletes have none of them.

**Gem eyes** (`face.eyes: 'gem'`; opt-in, nothing else changes): big oval eyes in a soft gradient, dark at the top and
lighter at the bottom (`face.iris`: `[top, bottom]`, the middle `irisMid`; `rim`: the edge), a big highlight and a small
sparkle; shut or in a closed-eye face, a soft arc. `lashes` adds small lashes at the outer top, `freckles` (a CSS
colour) three dots on each cheek, `cheek` the blush's place and size. Thin, light brows: `browW` (their width),
`browLen` (their length), `browA` (how much of them each expression shows: none on `neutral`). The client blinks every
few seconds, as for every face.

**States** (4 per expression): `open` (eyes open, mouth at rest), `blink` (eyes shut), `talk1` (mouth half open),
`talk2` (mouth wide open).

**Atlas layout** (`face_atlas.png`): square tiles of `tile` px (256), `columns` per row (8), `rows` as needed. Tile
`k` sits at column `k % columns`, row `floor(k / columns)`, counted from the top left. `face.map[expression][state]`
gives the tile index. Inside a tile, u runs from the viewer's left to right and v from top to bottom, which is the decal's
own UV (glTF and Godot UV origin). The GLB's own face texture is the resting face, `neutral/open`.

**Split line**: `split_v` is a v inside the tile with all eye and brow ink above it and all mouth ink below it, for
every expression. To blink while talking, the client draws the blink tile above the line and the talk tile below it, so 4
states per expression cover every mix. An expression with no clean line (its eyes reach below the top of its mouth) is
listed in `split.noClean`, and its map gets two more whole tiles, `blink_talk1` and `blink_talk2`. The default bots have
none.

Face settings in the character module (`face`), model units:

| Setting | Meaning |
|---|---|
| `area: [y0, y1, halfWidth]` | the decal rectangle (keep it near square: the tile is square) |
| `eyeZ`, `eyeY`, `eyeW`, `eyeH` | eye distance from the middle, height, width and height |
| `mouthY`, `mouthW` | mouth height and width |
| `eyes` | `'oval'` (default), `'pill'`, `'round'` (white eyeballs with pupils) or `'block'` (a heavy lid bar) |
| `brows` | `false` for no brows |
| `cock` | raise one brow by this much |
| `lid`, `pupil`, `look`, `lookY` | round eyes: lid colour, pupil size, where the pupils look |
| `moustache: { y, w }` | a drawn moustache |
| `ink`, `lip`, `tongue` | colours (CSS) |
| `over` | per-expression number overrides |

Leave room inside `area`: a big open mouth while talking and raised brows reach further than the resting face.
`faceLayout(c, h)` in `bots/common.mjs` places eyes and mouth so that every expression fits and splits cleanly.

## face.json

| Field | Meaning |
|---|---|
| `id`, `kit`, `source` | the character, the kit version, the module (and mesh) it came from, and the route |
| `height_m`, `metresPerModelUnit` | the scale used (metres per model unit) |
| `bodyTop_m`, `bounds_m`, `bodyBounds_m` | real top and bounds in metres (glTF frame), with and without attachments |
| `frame` | the GLB's frame in words |
| `liveFace`, `faceNote` | whether there is a live face (and why not) |
| `face.atlas`, `tile`, `columns`, `rows`, `width`, `height` | the atlas file and its grid |
| `face.states`, `face.map` | state names and the tile index per expression and state |
| `face.split_v`, `face.split` | the split line, how it was found, `noClean` expressions, per-expression valid rows |
| `face.talk` | the talk offsets the talk tiles were drawn at |
| `face.edgeInk` | tiles with ink on their outer pixel ring (they may bleed with mipmaps; best empty) |
| `face.start`, `face.glbTexture` | the first expression to show; which tile the GLB carries |
| `face.colours`, `face.style` | colours and the eye and brow style |
| `face.decal` | the decal node, its bone and material, its model-space area and the UV convention |
| `faces`, `moveFace` | the expressions, and the face each move asks for |
| `clips` | per clip: `duration`, `keys`, `fps`, `loop`, `timeScale`, `face`, `officeOnly` |
| `smack`, `office` | the smack timing, and the office numbers and notes above |
| `racketHand` | `right` when the module says so (the athletes): its racket moves are mirrored and its racket hangs on the prop arm's hand (`cards`); absent, the racket is in the free hand (`hand`) |
| `items` | attachments: node, bone, item name, materials |
| `glb` | file stats: bytes, nodes, meshes, primitives, materials, textures, joints, animations, vertices, triangles |

glTF has no loop flag, so loops, time scales and faces are in `face.json`, and also in each animation's `extras`.

## Athletes

The sport worlds' players, in the parts route: `player-bot` (`robots/player-bot.mjs`, built with
`robots/robot-kit.mjs`), a small robot of the office bots' family, 1.2 m tall. A big round head with the bots' light
face screen (the live face: eyes, brows and mouth, the bots' expressions), ear lights and an antenna, on a small body
in the sport kit: a shirt with its number, shorts, socks and boots, steel hose arms with round mitts, short legs in
big boots. One robot plays every build (`slim`, `mid` and `broad` all map to it in the client), and it keeps the office
rig, so every move, worn item and celebration works on it.

- **The shell** is its own material `body` (white painted plastic): the client keeps its colour.
- **Colours**: the kit is one palette texture of 5 x 5 cells (8 px each) on the material `athlete`, and every part
  samples one cell (the cells of `athletes/body.mjs`: skin, the shirt's collar, sleeves and cuffs, shorts and their
  trim, socks, sock band, ankle, boots, soles, studs, the boots' stripes, hands, wrists, band; and the robot's own
  `screen`, `steel`, `rubber` and `accent`). A client paints one per person (the kit's colours). The robot's own colours are in
  the bake's `skin`, `hands` and `wrists` cells, and `looks.robot` tells a client to keep them (a robot has no skin
  tone) unless a kit paints them (a keeper's gloves, wristbands). The palette's roughness picture has each cell's
  roughness in green and its metalness in blue (the steel is metal).
- **Few surfaces**: the face screen, the steel (the ear bolts, the neck, the hose arms and legs, the antenna's
  stalk), the rubber ring round the screen and the lights are palette cells, not materials of their own, so a robot
  draws five surfaces: its shell, the shirt, the palette, the antenna (the palette) and the face.
- **The accent**: the ear lights and the antenna's ball are the palette's `accent` cell (`looks.accent`: `cell`,
  `energy`). The palette material's glow picture (its emission texture) lights that cell alone; a client colours the
  cell and its glow per person.
- **The antenna** is an attachment on the `body` bone (`looks.antenna`), so the body's top (`bodyTop_m`) is the head's
  (1.2 m) and the antenna's own top is in `face.json` `items` (`top_m`, 1.34 m). A client puts the name tags over the
  antenna; a hat takes it down and sits on the head.
- **The shirt** has its own material `shirt` with a knit normal map, and UVs for a picture (u round the body from the
  front, v from the hem up): the client draws the colours, the number and the name on it (`looks.shirt` in
  `face.json` has the measures).
- **The padel skirt**: an attachment on the `pelvis` bone (`skirt`), pleated, over the shorts' cells; hidden unless a
  kit has one. The club's kits are shorts for everyone: the skirt waits for people to choose their own outfit.
- `face.json` gets a `looks` block (`robot`, the palette, the shirt's measures, `shell`, `accent`, `antenna`, the
  skirt's node): the client dresses any character that has one as an athlete (`spec/docs/packs.md`, "Athletes").
- **Change it**: the robot's shapes, its rig, its own colours and its accent are in `player-bot.mjs`; the kit's parts
  (the shirt, sleeves, shorts, legs and boots, the skirt) and the `looks` block in `robot-kit.mjs`.
- **Bake it** from `packs/tools/character-kit`: `pnpm bake:athletes` (`node bake.mjs robots --out
  ../../athletes/cast`; `robot-kit.mjs` has no character of its own, so the bake skips it). Then index the pack from
  `packs/`: `node tools/index-cast.mjs athletes --names athletes/names.json`, and check it: `pnpm check:athletes`.
  The robot is about 28,000 triangles (its hidden skirt's too) in 6 primitives, a 1.5 MB GLB; Godot's import makes
  its LODs. A changed body, arm or stroke clip changes where the racket meets the ball: `test_padel_world` measures
  it again (`Athletes.RACKET_REACH`).
- `athletes/body.mjs` keeps the palette the robot uses and the earlier people athletes' builder (a module of one line,
  `export default athlete('mid')`, bakes one of them again).

## Pets

A pet is a character module with `kind: 'pet'`. It follows its person in the office (the feed's
`avatar.companion`, see `spec/docs/packs.md`), never stands in for a person, and has no live face (its face is part
of its model). Its model space is a person's: 1.0 model unit is its height, feet at y = 0, +x is its nose, +z its right.
`scale` is metres per model unit (default **0.6**: about knee high next to the default cast).

The skeleton has 8 joints in this order: `root, body, head, tail, legFL, legFR, legBL, legBR` (F front, B back, L its
left, R its right). Every pet bone turns in Euler order ZYX: rotation.z pitches (positive lifts the nose and swings a
hanging foot forward), rotation.y turns to its left, rotation.x rolls to its right.

| Rig number | Default | Meaning |
|---|---|---|
| `body` | `[0, 0.32]` | the body bone (x, y): it carries head, tail and legs |
| `head` | `[0.24, 0.55]` | the neck: the head nods and looks round about it |
| `tail` | `[-0.3, 0.47]` | where the tail leaves the body |
| `legTop` | 0.32 | the height of the shoulders and hips (the legs' pivots) |
| `legFront`, `legBack` | 0.2, -0.2 | x of the front and the back legs |
| `legSide` | 0.1 | abs z of the legs |

| Move | Seconds | Loop | What it is |
|---|---|---|---|
| `idle` | 8 | yes | breathes, looks round with a head tilt, wags |
| `walk` | 0.4 | yes | a trot (diagonal legs together), one cycle at full pace |
| `sit` | 4 | yes | sits back: the hips come down, the front legs stay straight, the tail sweeps the floor |
| `jump` | 0.9 | no | a trick: a hop straight up at something only it can see |
| `snap` | 0.6 | no | a trick: the head shoots up and bites the air twice |

Each clip has a rotation channel per bone except `root`, plus `body` translation (8 channels).

Both routes work for pets:

- **Parts route**: `build(THREE, kit)` as for a person, binding parts to the pet's bones (`kit.rigid(geometry,
  material, 'legFL')`, or `weights(x, y, z)` that blend bones). `pets/robo-pup.mjs` is the first example. The other
  default pets show other shapes: `turtle.mjs` (a domed shell on the body bone, a neck blended into the head by x),
  `hamster.mjs` (a round body and a head with no neck), `corgi.mjs` (long and low, with a collar that bends with the
  neck) and `dragon.mjs` (wings and spikes, and a tapered tail on the tail bone). Each sets its own `scale` and rig
  numbers: the turtle is 0.3 m tall, the hamster 0.26 m, the corgi 0.44 m and the dragon 0.48 m. Material names work
  as in the mesh route: the hamster and the corgi are `fur`, the turtle's shell and the dragon `body`.
- **Mesh route**: `mesh: 'dog.glb'` and `facing` as for a person, for an animal modelled standing square. `rig.turn`
  (radians about y, after `facing`) turns it until its nose is on +x. The mesh is normalized to 1.0 tall and skinned
  by soft regions: the head ahead of and above the neck (blended over `headBlend: [x, y]`, default `[0.06, 0.06]`),
  the tail behind and above its base (`tailBlend`, 0.05), the legs below `legTop` (`legBlend`, 0.05; the front legs
  are those ahead of `frontX`, default 0), the rest the body. Leg pivots default to 0.55 of the half length ahead
  and behind, and 0.45 of the half width to the sides; give `legFront`, `legBack` or `legSide` to place them.
  `materialName` names its material (`fur` gets a soft, matte look in the client; the default `body` the bots'
  plastic look), and `material` sets three.js material numbers (`roughness`, `color`).

A pet's `face.json` has `kind: "pet"`, `face: null` and `liveFace: false`, the clip table, and a `pet` block: `tricks`
(the moves it does in turn while it waits by its person), `walkCycle_s` (play the trot at (6 + 3 x min(v, 3)) x
walkCycle_s / 2 pi for a pet moving at v m/s), `rig_m` (body, head, tail and leg height in metres) and notes. Its
preview shows each of the five moves at three moments (the trot and the jump from the side), the bind pose, and the
front and back.

Give a pet the lines it says after a trick in the names file, `"lines": { "trick": ["...", "..."] }` (up to 32 lines
of 80 characters); `index-cast.mjs` copies them into the pack's cast entry, which also gets `kind: "pet"`.

## Bake and check

For each character, `bake.mjs` builds the skeleton, the skinned mesh and the face in headless Chrome (the kit's own
modules, bundled with esbuild), samples every move, draws the atlas, writes the GLB with glTF-Transform in Node, reads it
back and checks it, then renders `preview.png` from the baked GLB with three.js's GLTFLoader (an independent importer).
The preview shows key frames of the main moves, the act moves, the bind pose and some face tiles. Look at it.

The bake fails when a check fails: 13 joints in order (a pet's 8), inverse bind matrices, weights that sum to 1, no joint
index on a zero weight, unit normals, tangents on normal-mapped parts, every clip with 13 channels (a pet's 8), the face
node and material (not for pets), attachments under their bones, and the `face.json` shape.

`check.mjs` runs the same checks on finished files, for any cast folder (yours or a pack's). It reports problems (exit
code 1) and notes, for example a missing move or expression from the vocabulary.

It also checks each character against real-time budgets. An office shows 20 or more people at once, and the client
must stay smooth on a Mac (120 fps) and on a recent phone (60 fps), so each character gets a share:

| Budget | Note above | Problem above |
|---|---|---|
| Triangles, all meshes | 30,000 | 50,000 |
| Vertices, all meshes | 30,000 | 50,000 |
| Mesh primitives (each is a draw call) | 12 | 16 |
| Long side of a picture in the GLB | 1024 px | 2048 px |
| Long side of the face atlas | 2048 px | 2048 px |
| GLB file size | 4 MB | 8 MB |

The numbers live in `BUDGETS` in `check.mjs`. The default cast is about 20,000 to 31,000 triangles, 8 or 9
primitives and 256 px pictures.

Two more checks are worth running before you add a character to a pack:

- Khronos glTF-Validator on each `.glb`: expect no errors and no warnings.
- A Godot import: `Godot --headless --path client --import` (with the pack linked under `client/packs/`).

## Add characters to a pack

1. Bake into the pack's cast folder: `node bake.mjs my-bots --out <pack dir>/cast`. Each character is
   `<pack dir>/cast/<id>/` with `<id>.glb`, `face_atlas.png`, `face.json` and `preview.png`.
2. Give them names in a names file, `{ "<id>": { "name": "...", "tagline": "...", "colour": "#rrggbb" } }` (a pet
   may add `"lines": { "trick": [...] }`; any character may add `"idle_face": "content"`, the expression it wears
   while idle when nothing else shows, for a cheerful one).
3. Index the cast into the pack manifest:

   ```sh
   node packs/tools/index-cast.mjs <pack dir> --names <pack dir>/names.json
   ```

   This writes the `cast` list of `<pack dir>/pack.json` from the baked files (`id`, `name`, `tagline`, `colour`,
   `idle_face`, `kind` for a pet, `model`, `face`, `height_m`, `moves`, `lines`) and keeps everything else in the file, including
   names already there and any `credits`. Run it again after every bake.
4. Licence: say it in `pack.json` `license` (SPDX ids: a `default`, `files` for exceptions and a `notice` file), and add
   `credits` to a character entry when it uses someone else's work. The default pack uses CC-BY-4.0 for its art (credit:
   "Agent Office contributors") and Apache-2.0 for code; see `packs/default/LICENSE.md`.
5. Check: `node packs/tools/character-kit/check.mjs <pack dir>/cast`, and validate the manifest with
   `node spec/tools/validate.mjs <pack dir>/pack.json`.

## Troubleshooting

- **"no Chrome found"**: install Chrome or Chromium, or set `CHROME`.
- **A face expression in `split.noClean`**: the eyes reach below the top of the mouth in that expression. Move the eyes
  up, the mouth down, or make them smaller (or use `faceLayout`).
- **`edgeInk` tiles**: ink touches the tile border; make `area` larger or the face smaller.
- **Arms bend in the wrong place (mesh route)**: tune `sh`, `el`, `armBand`, `root0` and `root1`; check the arm rods
  lie beyond |z| > `sh` in the T-pose.
- **Legs pull the coat (mesh route)**: set `legR`, `legX` and `shoeTop` so only what is near the leg axis is leg.
- **A metal part looks like plastic in the client**: rename its material (only `body` gets the plastic treatment).

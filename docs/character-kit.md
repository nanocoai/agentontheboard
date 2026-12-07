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
| 11 | `cards` | `cardE` | prop hand, z = +`hand` | never animated: hang held things here (a card, a cup, a phone) |
| 12 | `hand` | `armE` | free hand, z = -`hand` | follows the free forearm |

The **free arm** waves, smacks and plays padel; the **prop arm** holds things. Bones have no rotation at bind, and
`armS`, `armE`, `cardS` and `cardE` use Euler order ZYX in the move maths. Every clip has one rotation channel per bone
except `root`, plus the `pelvis` translation: 13 channels, keyed at 30 frames per second.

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

Every character gets all 19 clips. A move is a function of time (`rig/moves.mjs`); the bake samples it at 30 fps.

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
| `items` | attachments: node, bone, item name, materials |
| `glb` | file stats: bytes, nodes, meshes, primitives, materials, textures, joints, animations, vertices, triangles |

glTF has no loop flag, so loops, time scales and faces are in `face.json`, and also in each animation's `extras`.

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

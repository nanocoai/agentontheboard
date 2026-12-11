# Item kit

The item kit makes a pack's shop items: the models the office shows (`items/<id>.glb`), the shop icons
(`icons/<id>.png`), the faces of collectible cards (`cards/<id>.png`), a contact sheet to review them all
(`items/preview.png`), and the `items` and `tabs` of `pack.json`. It also checks them against the rules in
[spec/docs/packs.md](../spec/docs/packs.md) ("Items"). Every shop item of the default pack is made with it.

- Code: `packs/tools/item-kit/` (Apache-2.0).
- The default pack's items: `packs/tools/item-kit/items/<tab>/<id>.mjs`, one module per item; `items/tabs.json` lists
  the shop tabs in order. Shared parts live in `items/_lib/` (files that start with `_` are not items).
- What it writes for the default pack is CC-BY-4.0, like the rest of the pack's own art (see `packs/default/LICENSE.md`).

| Path | What it does |
|---|---|
| `bake.mjs` | the bake runner (command line) |
| `check.mjs` | the checker for a pack's items (command line; no dependencies, so CI runs it before any install) |
| `page/build.mjs` | builds an item in the bake page: runs its `build`, creases normals, one primitive per material, the moving parts, the anchor |
| `page/shapes.mjs` | the shapes an item is made of (below) |
| `page/render.mjs` | icons and the contact sheet, rendered from the baked GLB by three.js's GLTFLoader |
| `page/cards.mjs`, `page/font.mjs` | card faces: the art toolkit, the foil frame and plates, a small stroke font |
| `lib/glb.mjs`, `lib/read-glb.mjs` | writes the GLB with glTF-Transform, and reads a GLB back for the checks |
| `lib/png.mjs` | reads PNGs, and writes them with a palette (below) |

## Quick start

You need Node 22 or newer, pnpm, and Google Chrome or Chromium (or `CHROME=/path/to/chrome`). The kit uses the
character kit's pinned dependencies (three.js, glTF-Transform, esbuild) and its headless Chrome driver, so install
those once:

```sh
(cd packs/tools/character-kit && pnpm install --frozen-lockfile)
node packs/tools/item-kit/bake.mjs                                     # every item into packs/default, the sheet, pack.json
node packs/tools/item-kit/bake.mjs --only cap,crown --no-index --no-sheet   # just these two, nothing else touched
node packs/tools/item-kit/bake.mjs --only cap --no-index --no-sheet --sheet-theme soccer,padel --sheet-out /tmp/sheets
                                                                       # a contact sheet of each world's items
node packs/tools/item-kit/check.mjs [<pack dir>]                       # check a pack's items (default: packs/default)
node --test packs/tools/test/*.test.mjs                                # the pack tools' tests, with the shop tests
```

`bake.mjs [--pack <pack dir>] [--only <id>,<id>] [--no-index] [--no-sheet]` bakes into `packs/default` unless
`--pack` is given. Without `--no-index` it writes `pack.json`'s `items` (in tab order) and `tabs`, and keeps
everything else in the file. It runs the checks on each item as it goes and exits with code 1 when one fails.
`--sheet-theme soccer,padel` also draws a contact sheet of the items whose `themes` name each world (models and
celebration emblems) into `--sheet-out` (`items-<theme>.png`), not into the pack.

The bake renders in headless Chrome with software WebGL (SwiftShader), so it needs no GPU. A bake is repeatable: the
same modules give the same models and pictures.

Pets come from the cast: bake the pet with the character kit first ([character-kit.md](character-kit.md#pets)) and
index the cast, then bake its shop item.

## An item module

```js
// SPDX-License-Identifier: Apache-2.0
export default {
  id: 'cap', name: 'Cap', kind: 'wearable', slot: 'hat', rarity: 'common', colour: '#3b7cf5', order: 1,
  description: 'A soft six-panel cap with a curved visor.',
  build(THREE, k) {
    const cloth = k.mat.fabric('cloth', 0x3b7cf5);
    k.add(cloth, k.sphere(0.27, { /* ... */ }));
  },
};
```

| Field | What it is |
|---|---|
| `id`, `name`, `description` | as in `pack.json` (an id matches `^[a-z0-9][a-z0-9_-]*$`) |
| `kind`, `slot`, `place` | as in `pack.json`: `wearable` (`hat`, `back`, `aura`, `smack`, `shirt`, `feet`, `hands`, `neck`), `desk` (`place: desk`, `floor` or `shelf`), `other` (`deskset`, `chair`, `racket`), `emote` (`celebration`), `pet`, `office`, `collectible` |
| `themes` | the worlds it is for (`soccer`, `padel`, `office`); none: every world (spec/docs/packs.md "Themes") |
| `rarity`, `colour` | the shop's rarity and the item's accent colour |
| `order` | its place in its tab |
| `anchor` | where the origin goes: `bottom` (the middle of the bottom), `back` (the middle of the bottom of the back face), `top` (the middle of the top); none: the origin the module made |
| `build(THREE, k)` | makes the model with the kit `k` (below) |
| `icon` | the icon's camera: `{ yaw, pitch, fov, fill, tilt }` in degrees, on top of the slot's default |
| `attach`, `stats` | copied to `pack.json` as they are |
| `motion` | its moves, copied to `pack.json` (see "Moving parts") |

The tab is the folder the module is in. Fields for some kinds, all copied to `pack.json`:

- desk sets: `top` (the desk top's height), `hides` (`monitor`, `keyboard`), `floor_x` (where floor items stand);
- gear: `replaces` (`monitor` or `keyboard`); a floor item that leans over the desk: `leans`;
- smackers: `stats: { weight, length }` and `hit: { word, debris, stars, sound, grabs }`;
- auras: `fx` and `colour`; their `build` makes only the shop icon's emblem (an aura has no model);
- pets: `pet`, the id of a cast entry of kind `pet`;
- office upgrades: `fixture`, `attach.offset`, `board`, and `hangs` (see "Office upgrades");
- cards: `season`, `number`, `of` and `art(g, A)` (see "Cards");
- sport gear (spec/docs/packs.md "Sport gear"): a shirt's `shirt: { pattern, colours, number }` (its model is the
  shop's picture; the apps draw the worn shirt from it), a celebration's `act` (like an aura, its `build` makes only
  the icon's emblem), keeper gloves' `keeper: true`, a headband's `band: true`. Shared shapes for them are in
  `items/_lib/` (shirt, shoe, ball, medal, racket, scarf, cloth, digits).

### The kit `k`

- `k.add(material, geometry, { crease, part })` adds a part. Normals are worked out from the faces: edges sharper
  than `crease` degrees (default 40) stay sharp, the rest is smooth. All parts with the same material become one mesh
  primitive (one draw call) in the GLB. With `part`, the geometry goes into that moving part (below).
- `k.part(name, pivot)` makes a moving part and returns its name: a node of its own in the GLB, at `pivot` (`[x, y,
  z]` in the item's space before the anchor, `[0, 0, 0]` without it), that the item's `motion` can turn, shift or
  scale about that point. A name matches `^[a-z][a-z0-9_]*$`.
- Materials by name (the same name is the same material): `k.mat.plastic`, `gloss`, `satin`, `matte`, `fabric`,
  `rubber`, `ceramic`, `wood`, `metal`, `chrome`, `gold`, `glow` (emissive), `glass` (see-through), each
  `(name, colour, options)`. No textures: colour, roughness, metalness and emission only.
- Solids: `k.box([w, h, d], { r })` (rounded edges), `k.cyl(r, h, { rTop, bevel, axis })`, `k.band`, `k.sphere`,
  `k.capsule(a, b, r)`, `k.torus(R, r, { arc, axis })`, `k.frustum`, `k.gem`, `k.keycap`, `k.lathe(points)` (a body of
  revolution), `k.sweep(points, r)` (a tube along a curve), `k.extrude(shape, depth, { bevel })` with the flat shapes
  `k.rrect`, `k.circle`, `k.poly`, `k.hole`, `k.star`, `k.heart`, and surfaces `k.surface(fn, nu, nv)` and
  `k.slab(fn, nu, nv, t)`. Most take `{ at: [x, y, z] }` to place them.
- Helpers: `k.round(points)` (soft corners on a profile), `k.spline`, `k.arc`, `k.warp(g, f)` (move every vertex),
  `k.mirrorX(g)` (the left of a pair), `k.rng(seed)` (repeatable random numbers), `k.noise3(seed)`, `k.P` (the colours
  of the default pack).

Make the item in metres with +Y up and +Z its front. Desk things (desk sets, desk and floor items, gear) face the
person at +Z.

## Moving parts

A desk item, desk set, chair, card figure or office upgrade can move on a loop: its `motion` lists the moves, with
the waves and values of [spec/docs/packs.md](../spec/docs/packs.md) ("Moving parts"). A move changes a moving part
(a node) or a material:

```js
export default {
  id: 'lava-lamp', /* ... */
  motion: [
    { node: 'blob', prop: 'position.y', wave: 'sine', amp: 0.035, freq: 0.55 },  // the blob rises and sinks
    { material: 'wax', prop: 'glow', wave: 'sine', amp: 0.15, freq: 1.1 },        // the wax pulses
  ],
  build(THREE, k) {
    const wax = k.mat.glow('wax', 0xff5a3c);
    const blob = k.part('blob', [0, 0.2, 0]);           // turns and scales about its own middle
    k.add(wax, k.sphere(0.03, { at: [0, 0.2, 0] }), { part: blob });
    /* ... the glass, the base and the cap stay still ... */
  },
};
```

- A moving part is one primitive per material, like the rest, so every part adds draw calls: keep moving parts few.
  The budgets count them (an office upgrade with moving parts may have 24 primitives, other items 8).
- A material that a move changes changes everywhere it is used in the item: give a light that pulses a material
  of its own. `glow` and `hue` need an emissive material (`k.mat.glow`, or `emissive` in the options).
- Rotations turn about the part's pivot; `position` moves are in metres from where the part rests. Every item
  runs on the same clock, and a part that leaves its place comes back on every loop.
- A loop that must look seamless, such as a column of bubbles, can rise by exactly the gap between two of its
  pieces with a `saw` wave: when it starts again, the column looks the same as before.
- The checker refuses a move that names a node or a material the model does not have, an unknown `prop` or `wave`,
  and values out of bounds; it warns when `glow` or `hue` changes a material that does not glow.

## Office upgrades

An office upgrade (`kind: office`) names its place in the layout with `fixture`. The client puts the item's origin
on the fixture's `position`, turned by its `yaw`; `attach.offset` (metres, in the fixture's frame) moves it from
there. The default pack's upgrades are made with `anchor: 'back'` (the middle of the bottom of the back face), so
their offset reaches back to the wall behind the fixture's point:

| Item | `fixture` | `attach.offset` |
|---|---|---|
| `upgrade-living-wall` | `living-wall` | `[0, 0, -0.19]` |
| `upgrade-espresso-bar` | `espresso-bar` | `[0, 0, -0.52]` |
| `upgrade-snack-bar` | `snack-bar` | `[0, 0, -0.46]` |
| `upgrade-lounge` | `lounge` | `[0, 0, -0.35]` |
| `upgrade-disco` | `disco` | none: its origin is the mirror ball's middle, the fixture's point (`hangs`) |
| `upgrade-arcade-corner` | `arcade-corner` | `[0, 0, -0.67]` |
| `upgrade-aquarium` | `aquarium` | `[0, 0, -0.37]` |
| `upgrade-skyline` | `skyline` | `[0, -0.45, -0.08]` |
| `upgrade-donor-wall` | `donor-wall` | `[0, 0, -0.32]` |

`hangs: true` tells the checker that the item hangs from the ceiling: its origin is inside it (the disco ball's middle)
rather than at the bottom of a back face. The donor wall's `board` is where the client draws the list of donors:
`{ position, size: [w, h], title, lines, colour }` in the item's frame.

## Cards

A card module (`kind: 'collectible'`, `season`, `number`, `of`, `rarity`) draws its own picture. The bake draws the
face, 512 x 768: the picture in the art window (452 x 500 px), a gold foil frame with corner gems in the card's
`accent`, the name, the number (`#3/8`), the season mark and "ONE OF ONE". The icon is the face, a little turned.

`art(g, A)` gets the art window's 2D canvas context `g` and a toolkit `A`:

- `A.W`, `A.H`; `A.rnd()` (the card's own repeatable random numbers); `A.hex(colour, alpha)`, `A.mix(a, b, t)`;
- `A.sky(stops)`, `A.linear(x0, y0, x1, y1, stops)`, `A.radial(x, y, r, stops)`, `A.glow(x, y, r, colour, a)`;
- `A.circle`, `A.poly`, `A.line(points, stroke, width, cap)`, `A.path(svgPath, x, y, scale, fill, stroke, width)`,
  `A.rrect`, `A.text(text, x, y, o)` (the kit's stroke font: capital letters, digits, `# / - . '` and space);
- `A.stars(n, o)`, `A.sparkle`, `A.rays`, `A.wave`, `A.hills`, `A.grid` (a floor in perspective);
- `A.put(A.emblem, x, y, width, { shadow, glow })` draws the card's 3D emblem: `emblemItem: '<item id>'` renders a
  baked shop item (`emblemView: { yaw, pitch, fill }`), or `emblem(THREE, k)` builds one like an item's `build`;
- `A.finish(grain, vignette)`.

Draw everything with code: no outside pictures and no fonts of the machine, so a bake gives the same face anywhere.

## Pictures

Icons, card faces and the contact sheet are written with a palette of up to 256 colours (`lib/png.mjs`: median cut
and k-means on premultiplied colours, then Floyd-Steinberg dithering, alpha in the palette). They are a third of the
size of the browser's own PNGs or less, and look the same at the size the shop shows them.

## Checks

`check.mjs` (and the bake, item by item) checks each item in `pack.json`:

- the files it names are there; the icon is 256 x 256 with a clear background (clear corners, at most 5% of the
  edge not clear); a card face is 512 x 768;
- the model: a GLB the kit can read back, its budgets (worn items, desk items and furniture up to 8 primitives and
  8,000 triangles; office fixtures up to 16 and 40,000; pictures up to 1024 px), and its anchor by slot (a hat rests
  on a reference head, a back item goes out behind, a desk item stands on its origin, a floor item is at most 1.2 m
  tall, an office item's back face is at z = 0, a smacker's `stats.length` and `hit`, a shoe stands on the floor
  with its toes to +Z, a glove is round the hand with the forearm at -X, a scarf goes round the body, a racket's grip
  ends at the origin, a trophy fits the shelf (at most 0.45 m wide and 0.6 m tall), and so on); a shirt's look and a
  celebration's act are ones the apps know;
- auras name a known `fx`; pets name a cast entry of kind `pet`; every item is in one of the `tabs`.

`packs/tools/test/items.test.mjs` also holds the default pack's shop against the server's catalogue
(`server/catalog/default.yaml`): every `default:<id>` item is in the pack with the catalogue's name, tab, rarity and
place, each office upgrade's `fixture` is its place name, and each card has the catalogue's number and season.

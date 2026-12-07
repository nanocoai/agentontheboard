# Content packs

A content pack holds what an office looks like: its characters (`cast`), offices (`layouts`), shop items
(`items`) and tabs. A pack is a folder `packs/<id>/` with a `pack.json` ([schema](../v0/pack.schema.json)) and the
files it names: glTF models, textures, floor scenes, baked light. Each pack has its own license, an SPDX expression
in `pack.json` (`license`), which the feed repeats.

A client app holds some packs itself (the open `default` pack). It gets every other pack the feed lists from the
office server, or from the URL the feed gives, and checks it before it uses it.

## Builds

Clients use packs as Godot pack files (`.pck`), built once per platform family:

| family | platforms | textures |
|---|---|---|
| `desktop` | macOS, Windows, Linux | S3TC / BPTC |
| `mobile` | iOS, Android | ETC2 / ASTC |

A build's `format` is `godot-pck/<major>.<minor>`, the engine version that wrote it. A client reads a build from its
own major version that is not newer than its own minor version.

`packs/tools/build-pack.mjs` builds a pack: it checks `pack.json`, the files it names and the cast's budgets,
exports one `.pck` per family with only the pack's own files, runs the data-only check below, and checks the
budgets of the whole build. See [packs/README.md](../../packs/README.md).

## In the feed

`office.packs` lists the packs the office needs ([feed schema](../v0/feed.schema.json)):

```json
{
  "id": "hats",
  "version": "1.2.0",
  "license": "CC-BY-4.0",
  "builds": {
    "desktop": { "url": "https://office.example.com/v0/packs/hats/1.2.0/hats-1.2.0-desktop.pck",
                 "sha256": "…", "size": 52428800, "format": "godot-pck/4.7" },
    "mobile":  { "url": "https://office.example.com/v0/packs/hats/1.2.0/hats-1.2.0-mobile.pck",
                 "sha256": "…", "size": 31457280, "format": "godot-pck/4.7" }
  }
}
```

- An id and a version always name the same content. A new build is a new version.
- A pack that has one build for every platform gives `url`, `sha256`, `size` and `format` at the top instead of
  `builds`.
- A pack the client holds itself may be listed with no build (`{"id": "default", "version": "0.1.0", …}`).

## On the server

`GET /v0/packs/<id>/<version>/<file>` serves the builds that `office.yaml` lists ([transport](transport.md)).
Members of the office only (a bearer token), unless the pack is `public: true` or the office has no sign-in. The
answer carries `ETag` (the SHA-256) and `Cache-Control: immutable`. A build may also live elsewhere (a CDN); the
server then only lists it.

Before the server lists or serves a Godot pack, it runs the data-only check. A pack that fails is left out, with one
error in the log that names the problems, so an admin sees them before any client does.

## The data-only check

Godot's file formats can carry code, and a mounted pack could replace or reach the app's own files. So a pack must
be data only. The check refuses:

- anything but a plain pack file: an encrypted or split directory, or a pack hidden at the end of another file;
- entries that are encrypted, or that remove or patch a file (Godot applies those even when a pack is mounted
  without replacing files);
- files outside the pack's own folder (`packs/<id>/`, or `packs/private/<id>/` for a private pack), except the
  imported and converted resources Godot keeps in `.godot/imported/` and `.godot/exported/`, and only those the
  pack's own `.import` and `.remap` notes point to;
- paths that are not plain: `..`, `//`, backslashes, colons, control characters;
- text that is not plain UTF-8: a NUL byte, a byte order mark at the start, or bytes that are not UTF-8, in a path
  or a note (NUL bytes at the very end are padding and are dropped first). Godot ends text at a NUL byte and drops a
  byte order mark, so what Godot read would not be what was checked;
- file kinds outside a list of data kinds: no scripts, shaders, native libraries or text resources;
- import and remap notes beyond the plain shape Godot's export writes (Godot reads notes with a parser that can load
  files and build objects);
- in binary resources, which the check reads whole, every stored value included: types outside a list of data
  types, script classes and script values, files used from outside the packs folder or loaded by name, absolute
  node paths, animation method calls, and animation paths that leave the scene; in scenes, also node classes
  outside a list of drawing, light and animation nodes, signal connections, placeholder instances, and node paths
  that leave the scene;
- compressed blocks that do not unpack to exactly the size they state.

The check also lists the UIDs the pack gives out (in its notes and resource headers) and the ones it uses from
elsewhere. Godot follows a UID it knows before it follows a path, so these matter to the client (below).

The server's check (`server/src/pck.ts`, `server/src/gdres.ts`) is the reference. The client runs its own copy
(`client/app/packs/pack_guard.gd`). Both must find the same problems, word for word, in the shared cases in
[`spec/v0/pack-checks`](../v0/pack-checks/README.md).

## On the client

The client's check is the one that counts. It does not trust a server's word that a pack is safe: anyone can run
a server, and a server can be wrong.

1. For each pack in `office.packs` that the app does not hold, the client takes the build for its platform family.
   It needs an `http` or `https` URL, a SHA-256, a size from 1 byte to 512 MB, and a format it can read.
2. It downloads the build once, into `user://packs/<id>/<version>/<family>-<first 16 hex of the SHA-256>.pck`
   (`.part` while it arrives). The download stops when it grows past the listed size. Sign-in headers go only to the
   office server's own origin, never to another host.
3. On every start, before it mounts the file, off the main thread:
   - the size and the SHA-256 must match the feed;
   - the data-only check must find no problem;
   - the pack's `pack.json` must name the same id and version.
4. Nothing in the pack may reach the app's own files: no file path the app already has, no UID the app already
   knows, whether the pack gives it out or uses it.
5. The client mounts the pack without replacing files, then registers the pack's UIDs (Godot reads a mounted pack's
   files, but not its list of UIDs), each for the file it names in the pack.
6. Scenes from a downloaded pack are cleaned as the office adds them (`client/app/packs/pack_safety.gd`): nodes of
   other classes are removed, scripts are dropped, and animation players keep to their own scene (their root back
   at the default; no method, audio or animation tracks; no track paths that are absolute or go up).

A kept build whose size or SHA-256 no longer matches is downloaded again. A build that fails the check is not: the
same file would fail again. After a mount, the client deletes the pack's other versions and builds.

When a pack fails, the client logs why. Each person whose character comes from it gets a stand-in from the app's own
pack, the same one for the same person every time, so nobody leaves the office.

## Items

A pack's `items` are the things the shop sells and the office shows. The server's catalogue names them
(`item: <pack id>:<item id>`) and sets the prices; the client draws them from the pack.

- `kind`: `wearable` (a person wears it), `desk` (a desk item), `office` (a fixture of the office, such as an office
  upgrade), `collectible` (a card), `pet` (a companion), `other`.
- `model`: a glTF binary in the pack (`items/<id>.glb`): a mesh tree with no skin and no animation clips, in
  metres, +Y up, +Z the front (the way the wearer or the desk faces). Parts that move are nodes of their own, named
  in the item's `motion` ("Moving parts", below). Budgets: wearables and desk items up to 8 mesh primitives and
  8,000 triangles; office fixtures up to 16 primitives and 40,000 triangles, or 24 primitives when the fixture has
  moving parts (one office has one of each fixture, and each moving part is a mesh of its own). Moving parts count
  in every budget. Pictures up to 1024 px.
- `icon`: a 256 x 256 PNG with a clear background, the item seen from the front and a little above, for the shop.
- The model's origin is the anchor of its slot, and the client puts that point on the anchor:

| slot or kind | the origin is | notes |
|---|---|---|
| `hat` | the middle of the top of the head; the item rests on it | made for a head about 0.5 m wide (the default cast); the client scales it to the wearer's head |
| `back` | the middle of the back, at the shoulders | the item goes out to -Z (behind) |
| `outfit` | the `body` bone (`attach.offset` moves it from there) | made around one body: `fits` names the cast entries it is made for (only they wear it; on anyone else the try-on stage stands it beside them), and `covers_head: true` for one with its own headwear (a worn hat steps aside) |
| `smack` | the grip of the hand | the handle along +Y, the striking end up; `stats.weight` 1 (light) to 5 (heavy), `stats.length` in metres; `hit` says what a hit does |
| `aura` | no model | `fx` names a built-in effect of the client (`ring`, `sparkles`, `lightning`, `galaxy`) and `colour` its colour |
| desk item (`place: desk`) | the middle of its bottom | it stands on the desk top; up to 0.45 m wide; made with the person at +Z |
| desk item (`place: floor`) | the middle of its bottom | it stands on the floor beside the desk; up to 1.2 m tall; made with the person at +Z |
| `deskset` | the middle of the desk's bottom at the floor | it takes the place of the desk at the person's seat; the front (+Z) faces the person |
| `chair` | the middle of the seat's bottom at the floor | the front (+Z) faces the desk |
| `office` | the middle of the bottom of its back face | for a wall: the back face at z = 0, the rest to +Z; the layout names the place (`fixtures`) |
| `collectible` | (no model needed) | `card`: the card's face, a 512 x 768 PNG; a model, if it has one, is a figure that stands on its owner's desk (made like a desk item) |
| `pet` | (the cast entry's model, or the item's own) | `pet` names a cast entry of kind `pet` in the same pack; without it, the item's own model follows its person and moves as a whole; `stays: true` keeps it at the desk |

- `attach`: an optional offset (metres), rotation (degrees) and scale on top of the slot's anchor.
- A `deskset` may say `top` (the height of its desk top in metres, 0.78 by default: desk items stand on it) and
  `hides` (standard parts of the desk it brings its own of: `monitor`, `keyboard`). The standard desk is hidden
  while a desk set stands in its place, and so is the standard chair while a person has a shop chair.
- A smacker's `hit`: the comic `word` over the hit (up to 16 characters), the `debris` that flies off (`keys`,
  `feathers`, `crumbs`, `sparks`, `glass`, `water`, `bubbles`), how many `stars` circle the one it hit (1 to 9), and
  its `sound` (`clack`, `squeak`, `crunch`, `boing`, `splat`, `clang`, `zap`, `thud`); `grabs: keyboard` makes the one
  who swings take the keyboard off their desk first. A person swings the smacker they wear (the feed's `worn.smack`).
- A wide `deskset` may say `floor_x`: the floor items stand out at that x on each side of it.
- `gear` (always at the person's desk) may say `replaces` (`monitor` or `keyboard`): it stands where that part of
  the desk stands, facing the person, and the part is hidden. Gear without it takes the next free desk spot. Gear
  that replaces a part the person's desk set hides is not shown (that desk has its own).
- A floor item that leans over the desk (an arched lamp) says `leans`: as made it reaches out to -X, and the client
  turns it so it leans over the desk from either side.
- An `office` item names its place in the layout with `fixture` (the layout's `fixtures` are named places, such as
  `living-wall` or `disco`; without it the item's own id is the name).
- An `office` item may have a `board`: a list of who gave coins to the upgrade, most first (a donor wall), at
  `position` (metres, in the item's frame), with up to `lines` names (8), `pixel_size` and `colour`. With `size`
  (width and height in metres) the client draws a panel of its own there, with `title` on top, which covers a
  plaque the model may have.
- An `office` item's origin goes on its fixture's `position`, turned by the fixture's `yaw`; `attach.offset` (in the
  fixture's frame) moves it from there, for an item made around another point.
- Where items go: a desk's spots are in the layout details (`desks[].slots`: `desk_items`, `card_items` for
  collectible figures, `floor_items`, desk-local), and the office upgrades' places are `fixtures` (named places:
  `position`, `yaw`, `hangs` for one that hangs from the ceiling, and `hides`: the office scene's nodes that an upgrade
  there takes the place of, hidden while it stands). Desk spots are desk-local: the desk's middle
  on the floor, the person's side at -Z, turning with the desk's `sitter_facing`. Every desk thing (desk set, desk and
  floor items, gear, card figures) is made as the desk set is, with the person at +Z (most face the person; a
  showpiece may face the room), so the client turns its model 180 degrees into that frame; a shop chair stands at the
  seat's chair and faces the desk.
- Item ids are unique in a pack, and every file an item names must be in the pack (the pack build checks it).

### Moving parts

A hat, back item, desk item, desk set, chair, floor item, card figure or office item may move on a loop: a globe that
turns, a cat that waves, a propeller that spins, a light that pulses or changes colour. Its `motion` lists the moves
(up to 64). A move is data that the client plays; a pack never brings code for it. A worn item's moves play in its
own frame, so they follow the wearer and its scale to the wearer's head.

```json
"motion": [
  { "node": "globe", "prop": "rotation.y", "wave": "line", "freq": 0.5 },
  { "node": "arm", "prop": "rotation.x", "wave": "half", "base": -0.2, "amp": 0.7, "freq": 4 },
  { "material": "gem", "prop": "glow", "wave": "sine", "amp": 0.4, "freq": 2.5 },
  { "material": "strip", "prop": "hue", "wave": "line", "freq": 0.12 }
]
```

- What moves: `node`, the name of a node in the item's model (everything under it moves with it), or `material`,
  the name of a material in the model (every surface with it changes). One of the two. A node that moves has a plain
  name (`^[a-z][a-z0-9_]*$`) that does not end in a word a scene importer reads as an order: `_col`, `_convcol`,
  `_colonly`, `_convcolonly`, `_noimp`, `_occ`, `_occonly`, `_navmesh`, `_rigid`, `_vehicle` or `_wheel`, with or
  without a number after it.
- `prop`, the value that changes:

| prop | of a | the value |
|---|---|---|
| `rotation.x`, `rotation.y`, `rotation.z` | node | an angle in radians; the node turns in X, then Y, then Z order (as three.js does) |
| `position.x`, `position.y`, `position.z` | node | metres, in the frame of the node's parent |
| `scale`, `scale.x`, `scale.y`, `scale.z` | node | a factor (`scale`: all three) |
| `glow` | material | a factor on the material's own emission strength (1: as made) |
| `hue` | material | the hue of its emission colour in turns (0 red, 1/3 green, 2/3 blue); saturation and brightness stay |
| `colour_hue` | material | the hue of its base colour, the same way |
| `brightness` | material | a factor on its base colour, in linear light (1: as made) |
| `alpha` | material | a factor on its opacity (1: as made); only a see-through material changes |

- `wave`, how the value changes over time. With `t` the client's clock in seconds and `a = freq * t + phase`:

| wave | the value | for |
|---|---|---|
| `sine` | `base + amp * sin(a)` | a sway, a bob, a pulse |
| `half` | `base + amp * max(0, sin(a)) ^ power` | a tap, a wave of the hand, a pinch |
| `saw` | `base + amp * fract(a / 2π)`: from `base` up to `base + amp`, then again | bubbles that rise |
| `square` | `base + amp` while `sin(a) > threshold`, else `base` | a blink |
| `line` | `base + freq * t` | a steady turn (radians a second), a hue that goes round (turns a second) |

- `freq`: radians a second, from -60 to 60 (`line`: the change a second). `phase`: radians (0 without it). `amp`: 1
  without it. `power` (`half`): 1 to 8, 1 without it. `threshold` (`square`): -1 to 1, 0 without it.
- `base` left out: for a node, its own value in the model; 1 for `glow`, `brightness` and `alpha`; the material's own
  hue for `hue` and `colour_hue`.
- Every item runs on the same clock, so two of the same item move together.
- The client skips a move whose node or material is not in the model, and keeps values in bounds: factors from 0 to
  8 (`alpha` 0 to 1), a node at most 1 m from where it rests, scale up to 4.
- For a pack's bake: a part a move names stays a node of its own (not merged into the rest), and a material that
  changes is not shared with surfaces that stay as they are.

## Pets

A cast entry with `"kind": "pet"` is a pet: a small companion that follows one person around the office. The feed
gives a person a pet with `avatar.companion` (`<pack id>:<pet id>`). A pet never stands in for a person, and a person
whose pet is not here (its pack is not listed, failed, or does not have it) simply has no pet.

- The model has the pet skeleton, 8 joints in this order: `root`, `body`, `head`, `tail`, `legFL`, `legFR`, `legBL`,
  `legBR`; and these clips: `idle`, `walk` (one trot cycle at full pace), `sit`, and the two tricks `jump` and `snap`,
  which play once. The character kit makes them ([docs/character-kit.md](../../docs/character-kit.md), "Pets").
- `lines.trick`: what the pet may say after a trick, plain text of up to 80 characters each.
- The client: the pet waits at the front corner of its person's desk while they work there (a step behind them
  anywhere else), trots after them when they walk, does a trick about every 7.6 seconds while it waits (`jump` and
  `snap` in turn) and then says one of its lines, and sits while its person sleeps.

A pet bought in the shop is an item with `"slot": "pet"`. When the item names a pet of its pack (`pet`), that pet
comes to the office. Otherwise the item's own model follows its person the same way, moving as a whole: a small
hop while it walks and a slow breath while it waits (no skeleton needed). An item with `"stays": true` waits at the
front corner of its person's desk wherever they are, as a bird on its perch would.

## Budgets

| what | warning over | refused over |
|---|---|---|
| one build of a pack (build-pack.mjs) | 64 MB | 256 MB |
| a picture's long side | 2048 px | 4096 px |
| a build the client downloads | | 512 MB |

Each character also has real-time budgets, because an office shows 20 or more people at once
(`packs/tools/character-kit/check.mjs`):

| what, for one character | warning over | refused over |
|---|---|---|
| triangles in all meshes | 30,000 | 50,000 |
| vertices in all meshes | 30,000 | 50,000 |
| mesh primitives (each one is a draw call) | 12 | 16 |
| a picture's long side | 1024 px | 2048 px |
| the face atlas's long side | | 2048 px |
| the GLB file | 4 MB | 8 MB |

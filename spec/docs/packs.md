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
   It needs an `http` or `https` URL, a SHA-256, a size from 1 byte to 512 MB, and a format it can read. It takes
   only a pack whose id is a plain pack id (the schema's `^[a-z0-9][a-z0-9_-]*$`) other than `private` (the folder
   it keeps for packs linked in on a developer's machine, `packs/private/<id>/`, which a pack of that name would
   hold whole), and it finds a pack by that id only: a reference whose pack id is written another way (`hats/`,
   `./hats`, `default/../hats`, `Hats`) names no pack.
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
| `hat` | the middle of the top of the head; the item rests on it | made for a head about 0.5 m wide (the default cast); the client scales it to the wearer's head; `band: true` for a band that goes round the head (a headband): the client fits it to the head at its height |
| `back` | the middle of the back, at the shoulders | the item goes out to -Z (behind) |
| `outfit` | the `body` bone (`attach.offset` moves it from there) | made around one body: `fits` names the cast entries it is made for (only they wear it; on anyone else the try-on stage stands it beside them), and `covers_head: true` for one with its own headwear (a worn hat steps aside) |
| `smack` | the grip of the hand | the handle along +Y, the striking end up; `stats.weight` 1 (light) to 5 (heavy), `stats.length` in metres; `hit` says what a hit does |
| `aura` | no model | `fx` names a built-in effect of the client (`ring`, `sparkles`, `lightning`, `galaxy`) and `colour` its colour |
| `shirt` | the middle of the hem | the model is the shop's picture; the client draws the worn shirt on the body from `shirt` ("Sport gear", below) |
| `feet` | the shoe for the foot at +X: on the floor under the ankle | the toes to +Z; one on each foot (the other mirrored), fitted to the foot |
| `hands` | the glove or band for the hand at +X: the middle of the hand | the forearm to -X; one on each hand (the other mirrored), fitted to the hand; `keeper: true` for a keeper's gloves |
| `neck` | the middle of the body at the scarf's height | made around a body 0.66 m across (the default cast); the client fits it to the wearer's body under the face |
| `celebration` (kind `emote`) | no model | `act` names a built-in celebration of the client (`knee-slide`, `airplane`, `backflip`); the icon is its emblem |
| `racket` | the end of the grip | a padel racket: the head up (+Y), the face to +Z, 0.4 to 0.5 m long; the padel games hold it there |
| desk item (`place: desk`) | the middle of its bottom | it stands on the desk top; up to 0.45 m wide; made with the person at +Z |
| desk item (`place: floor`) | the middle of its bottom | it stands on the floor beside the desk; up to 1.2 m tall; made with the person at +Z |
| desk item (`place: shelf`) | the middle of its bottom | a trophy on the world's trophy shelf ("The trophy shelf", below); up to 0.45 m wide and 0.6 m tall; it faces the room (+Z) |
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

### Themes

A world has a theme: `office`, `soccer` or `padel` ([model](model.md), "Worlds"). An item may name the worlds it is
for in `themes` (in its pack and in the server's catalogue); an item without it is for every world (wear, pets).

- The server's catalogue: an item, an upgrade, a collectible card or a tab may have `themes`. A world's shop sells
  only what is for its theme: the feed's `shop.catalog`, `shop.upgrades` and `collectibles.cards` list only that, and
  `buy`, `wear`, `show` and `donate` answer `not_found` for the rest. The tabs that name the world's theme come
  first, in the catalogue's order, and the others follow in their order (an app hides a tab with nothing in it).
  Each catalogue entry in the feed carries its `themes`.
- `themes` is a list of the known worlds (`office`, `soccer`, `padel`), in the pack schema and in the server's
  catalogue alike: a server whose catalogue has a word alone or an unknown world does not load its config (the
  thing would be sold in every world, or in none).
- Focus rooms are the office's ([model](model.md), "Shop, collectibles, upgrades, rooms"): in a world of another
  theme the feed lists no rooms and `rent_room` answers `not_found`. An app shows the office tab (upgrades and rooms)
  only when it has upgrades or rooms.
- The default catalogue: the office's desk items, furniture, smackers, upgrades and cards are `[office]`; the rackets
  `[office, padel]` (the office has a court); the kit, fan gear, trophies and moves are `[soccer]`, `[padel]` or
  both; wear and pets have none. Coins come only from real activity, the games and the Game Master's challenges:
  nothing is sold for money.
- What a person owns stays theirs when a world's theme changes, and counts in their balance at the price paid.

### Sport gear

- **A shirt** (`slot: shirt`) says how it looks: `"shirt": { "pattern": "stripes", "colours": ["#2e6fd8", "#ffffff",
  "#1d2433"], "number": 10 }`. `pattern` is `plain`, `stripes` (upright), `hoops` (across), `sash` (from the left
  shoulder down) or `halves` (left and right); `colours` the main colour, the second and the number's (the second
  without it); `number` 0 to 99. The client draws the shirt on the wearer's body, made from the body's own shape so
  it fits any character with a `body` bone: from just above the bottom of the body up to the shoulders, lower under
  the face at the front, with short sleeves on the arms, a collar in the second colour, the number big on the back and
  small on the front. The digits are the item kit's block digits (`packs/tools/item-kit/items/_lib/digits.mjs`), so
  the shop's picture and the worn shirt have the same number.
- **Shoes and gloves** (`feet`, `hands`): the item is the one for the side at +X (the default cast's `kneeR` leg and
  `armE` arm); the client wears it on both sides, the other one mirrored, fitted to the character's feet or hands and
  moving with them (the default cast's feet are part of the `kneeR` and `kneeL` bones, its hands of `armE` and
  `cardE`).
- **A celebration** (`"kind": "emote", "slot": "celebration", "act": "knee-slide"`): a person wears one (the `wear`
  action, slot `celebration`) and does it after they score in a soccer match or win a padel match, and on the try-on
  stage. `knee-slide`: a run and a slide on the knees, arms wide. `airplane`: a run in a curve with the arms out,
  banking. `backflip`: a jump and a full turn backwards.

### Worn in a match

In a match ([matches](matches.md)) a player wears their team's shirt and their own sport gear:

- **The shirt is the team's**: `plain` in the side's `colour`, a second colour that stands out on it (white on a dark
  colour, `#1d2433` on a light one) and the player's number. The player in goal (`role: gk`) wears a keeper's
  shirt, and the two keepers wear two different colours from `#e8e337`, `#3fcf6f`, `#f08a2c`, `#1d2433`, `#ff7ac6`
  and `#7bdff2`, each far from both sides' colours: the home side's keeper the first of them that is, the away
  side's keeper the next one (without one far enough, the farthest of those left).
- **The number**: a person keeps their own shirt's number (the shirt they wear in the world) when nobody before them
  in the side's `players` has it (1 only in goal); everyone else, bots too, gets the smallest free number from 2 up, in the order of
  `players`. The keeper has 1 unless their own shirt gives them another free number.
- **Their own gear**: the worn items whose `themes` name the match's sport, in the slots `feet`, `hands` and `hat`
  (soccer: boots, a headband, wristbands; padel: court shoes, sport shades, a headband, wristbands), and in padel the
  racket they play with. A racket is worn in the slot `racket` (`wear`, `unwear`; the first one bought is in the hand at
  once). Its entry in the feed's `shop.catalog` has `play` and no `slot`, because an older app would offer to "use" it.
  Without a choice, and in the app's own padel game, it is the best one that the person owns. Gloves with `keeper: true` are worn in goal only, and
  in goal only they are: a keeper without them (in wristbands, say) gets the client's plain gloves, in the keeper's
  shirt's colours.
- **The rest is off** for the match (other hats, back items, outfits, scarves, auras) and comes back after it.
- Bots wear the team's shirt and no gear of their own.
- After a goal the scorer does their celebration (the plain cheer without one); in padel, the winners do theirs at
  the end.
- In the client, `MatchKit` (`client/app/shop/match_kit.gd`) does all of this: `MatchKit.numbers(players, worn,
  catalog)` gives each player's number (`worn`: each person's worn items, the feed's `shop.inventory.<id>.worn`),
  `MatchKit.dress(character, worn, catalog, kit)` dresses one player (`kit`: `colour` and `against`, the side's and
  the other side's colours, `side`, 0 for home and 1 for away, `number`, `keeper`, `sport`),
  `MatchKit.keeper_colours(home, away)` gives the two keepers' colours (home, away), `MatchKit.undress(character,
  worn, catalog)` puts their own things back, `Celebrate.act_of(worn, catalog)` names the celebration a person
  wears, and `Celebrate.play(character, act)` plays it and returns its length (a knee slide runs and slides about 2.4 m forward and the character stays
  there; the airplane comes back to where it began). A soccer match drives it from its own clock instead
  (`Celebrate.drive`), and moves the scorer along its run (`Celebrate.travel`).

### The trophy shelf

A sport world's layout may have a `trophy_shelf`, where the world's people show their trophies (`place: shelf`):

```json
"trophy_shelf": { "position": [4.2, 0.0, -6.5], "yaw": 3.14159, "spots": [[-0.9, 1.05, 0.0], [-0.45, 1.05, 0.0], [0.0, 1.05, 0.0]] }
```

- `position` (metres) and `yaw` (radians) place the shelf in the layout; `spots` are shelf-local (metres, +Z the
  room's side): each spot holds one trophy, standing on it and facing the room.
- A person shows up to `shop.desk.shelf_spots` trophies (3 by default) with the `show` action and puts them away with
  `hide`. The client fills the spots in order: the people in the feed's order, each person's trophies in the order
  they showed them. When the spots run out, the rest wait for a free spot.
- A layout without a `trophy_shelf` shows no trophies; the shop sells them all the same.
- An app from before the trophy shelf offers "Use it" for a trophy (the feed's `slot` of a thing with a `place` is
  its place, so it sends `wear`): the server does nothing and answers ok.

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

## Athletes

The sport worlds draw their people as athletes: the app's own `athletes` pack's players (held by every app, as the
default pack is), small robots in sport wear. In a soccer or a padel world every person and every bot
is an athlete, in the club and on its pitch or court, and so is everyone the world's screens show (the padel game's
players and pictures, the shop's try-on, the match's watchers). A bot's name keeps its 🤖. The office keeps its own
casts; a pet bought in the shop still follows its person.

- A cast entry is an athlete when its `face.json` has a `looks` block without `school`. The pack has one,
  `player-bot`: a small robot (1.2 m; its antenna reaches 1.34 m) for every build a person can have (slim, mid,
  broad). It keeps the office's rig, so every move, worn item and celebration works on it. The character kit makes it
  ([docs/character-kit.md](../../docs/character-kit.md), "Athletes").
- A person's look comes from their id and stays the same: the build (and, for a pack of people with skin and hair,
  the skin tone, the hair style and the hair colour). A bot's too. A robot's lights (its ear lights and its antenna's
  ball) are in one accent colour per person: their own colour, made bright when it is dark; a bot's from its id.
- `looks`, what the client needs to dress one:
  - `palette`: the body's one material (`material`, `athlete`) samples a small texture of colour cells (`cells`,
    `columns`, `cell_px`, `size_px`), each part one cell at its centre; `colours` are the defaults. The cells: `skin`,
    `collar`, `sleeve_p`, `sleeve_n`, `cuff_p`, `cuff_n` (`_p` the free arm's, `_n` the prop arm's), `shorts`,
    `shorts_trim`, `socks`, `sock_trim`, `ankle`, `boots`, `soles`, `boot_trim`, `hands`, `band`, `studs`, `wrists`;
    a robot's own parts add `screen`, `steel`, `rubber` and `accent`. The client paints one per person: a person's
    skin tone on `skin`, `hands` and `wrists` unless a kit names them.
  - `robot` (true for a robot): `skin`, `hands` and `wrists` keep the bake's colours (a robot has no skin tone) unless
    a kit names them (a keeper's gloves, wristbands); where a padel kit shows bare legs, the robot's own `skin`.
  - `shell`: a robot's own shell material (`material`), its colour kept.
  - `accent`: a robot's lights, coloured per person (their colour and their glow): a palette cell (`cell`), lit by a
    glow picture of that cell alone at `energy`, or a material of their own (`material`).
  - `antenna`: the node of a robot's antenna (an attachment on the body bone): the name tags go over it; any hat
    takes it down and sits on the head.
  - `shirt`: the shirt's own material (`material`) and its measures in metres (`hem`, `top`, `big_y`, `small_y`,
    `back`, `front`, `front_room`), for the picture the client draws on it (the colours, the number and the name). Its
    UVs: u round the body by arc length from the front (0.25 toward the wearer's left), v from 1 at the hem to 0 at
    the top.
  - `hair` (a pack of people): its material, `styles` and their `nodes` (attachments under the body bone;
    `groups.hair`: one shows at a time), and the default `colour`.
  - `skirt`: the node of the padel skirt (palette cells `shorts` and `shorts_trim`), hidden unless a kit has one. The
    club's kits are shorts for everyone; the skirt waits for people to choose their own outfit.
  - `proportions` (a pack of people): what the builds were made with (`legs`, `head`, `taper`).
- What they wear:
  - in the soccer club, a training kit: a shirt in their own colour (a bot's from its id), shorts, socks and boots;
  - in a soccer match, the team's kit (home, away, the two keepers' with gloves; the shop's kit if they wear one),
    with the number and the name on the back and the number on the front;
  - in the padel club and on its courts, a tee with a collar, shorts, white ankle socks and court shoes, and for some
    wristbands and a sweatband or a visor; a racket in the hand while they play.

  The shop's wear goes on over it (boots, gloves, headbands, wristbands, scarves, hats). Under a hat a short hair
  shows (a robot's antenna goes down); a kit's sweatband or visor steps aside for a hat or an outfit and comes back
  after. On a head without hair, a band (the shop's headband, a kit's sweatband or visor) goes close round the head.
- `lines` by sport and place: `soccer_warmup`, `soccer_clubhouse`, `soccer_stands`, `padel_warmup`,
  `padel_clubhouse`, `padel_stands`, and for both `laugh`, `doze`, and `wake` and `leave` (who comes into the world,
  and who goes away). A sport world's people and bots say only these: never an office's or a pet's line.
- Moves: every character's 35 clips and eleven of their own (`jog`, `sprint`, `pass`, `header`, `padel_ready`,
  `padel_jog`, `padel_sprint`, `forehand`, `backhand`, `volley`, `smash`):
  [docs/character-kit.md](../../docs/character-kit.md), "Athlete moves". Their racket moves are right-handed:
  `face.json` `racketHand: "right"` puts the racket in the prop arm's hand (`cards`); a cast without it holds the
  racket in the free hand (`hand`), as the office's bots do.
  A soccer match plays them by name and a padel court starts each stroke so the racket meets the ball at the hit;
  a character without them plays the office's moves.

## The padel club layout (`padel_club`)

The padel world ([worlds](../../docs/worlds.md), contract 6) draws the layout `padel_club` of the open pack `padel`
(`packs/padel`), which the apps hold themselves like `default`. A layout ref names a pack and a layout
(`padel:padel_club`); when the named pack does not have the layout (the server's theme table says
`default:padel_club`), the client takes the pack it holds that has a layout with that id. The layout's entry names
the world that draws it, `"world": "padel"` (see "Which world draws a layout" under the soccer ground, below). The
layout is an office layout like `studio` (floors, seats, rooms, signs, cameras, light, walking routes), with these
parts:

- **One floor**, `club` (`club/club.tscn`, `level_y` 0): two courts, the terrace with the lounge and the bar, the
  clubhouse, the club corner, the fence with its gate, the grounds (an island of grass ringed by trees). Baked light
  for `day` and `evening`, as the office; the lamps' glows (`Glows`) light up in the evening only.
- **Rooms** (`rooms`), by id:

  | id | purpose | what |
  |---|---|---|
  | `court_1` | `other` | the match court: the world's matches ([matches](matches.md)) play here. `match: true`, `net` (`z`, `height`), `screen`: the scoreboard's sign |
  | `court_2` | `court` | the court of the padel game people play themselves (challenges, the lounge game): `spots` for its two players, `screen` its board |
  | `lounge` | `lounge` | the terrace under its string lights, where people who are not playing sit and watch |
  | `bar` | `kitchen` | the bar: `spots` to stand at the counter, `facing` |
  | `shop` | `other` | where the shop opens: a click on it opens the shop; `spots` where shoppers stand |
  | `board` | `other` | where the board opens: a click on it opens the board |
  | `standing` | `standing` | the back of the terrace: people who joined when every seat in `stands` was taken stand here, facing the courts (laid out as the soccer ground's) |

  `bounds` is `[[x0, y0, z0], [x1, y1, z1]]` in metres, as in `studio`. A click on court 2 opens the padel game
  (while the world plays padel: `features.matches`), on the match court it brings the camera there. While the match
  court has no match to show (none is on and none was played), a click there opens the padel game too.
- **Seats** (`seats`) for the people who are not playing: `id`, `floor`, `position` `[x, y, z]`, `facing` (yaw in
  radians, 0 faces +Z), `pose`, and a `group`, as the soccer ground's (a seat without one is in `stands`):

  | group | where | who |
  |---|---|---|
  | `stands` | the terrace's sofas (`sofa_*`), its front row of tables facing the courts (`lounge_front_*`) and armchairs (`armchair_*`), then the benches by the courts (`bench_*`), `sit` | people who are not playing; `fill_order` (from 0) hands them out as the office's desks |
  | `clubhouse` | open spots in the lounge (`lounge_spot_<n>`) and the bar's counter (`counter_<n>`), `stand` | people around |
  | `warmup` | the paving between each court and the fence (`warmup_<e\|w><n>`), facing the court, `stand` | people active now, and the world's bots |

  Only seats in `stands` have a `fill_order`: a place to stand is nobody's home seat.
- **Courts** (`courts`): the play lines a match is drawn on, one entry a court:

  ```json
  { "id": "court_1", "centre": [-6, 0, -13], "length": 17.4, "width": 8.7, "axis": "z",
    "net_height": 0.766, "service": 6.047, "glass_height": 2.61, "back_height": 3.48 }
  ```

  In metres (the courts are 0.87 of a real court, the cast's scale). The length runs along `axis`. The **home**
  side plays the half toward +z (nearer the terrace and the default camera), the away side the far half. Each
  side's `right` player (matches.md, padel `role`) stands on the right of its half as the player faces the net:
  home's at +x, away's at -x.
- **Signs** (`signs`), besides the office's kinds (`logo`, `shop_sign`): `scoreboard` (the match court's score;
  the client draws the teams, sets, games and points on it), `live_screen` (court 2's board: results and
  challenges); both hang inside their court's far wall, facing the terrace and the cameras, `neon_sign` (the bar), `board_sign` (over the board). Each has `position`, `rotation` (a quaternion
  `[x, y, z, w]`), `size` `[w, h]` and `normal`. The world's name shows on three kinds of place, all `logo`: over
  the clubhouse's glass front (`club_logo`), under the gate's beam (`gate_logo`), and printed on the glass at both
  ends of each court (`court_1_print`, `court_1_print_near`, ...), where `"style": "print"` draws the letters alone, without the
  sign's board.
- **Cameras** (`cameras`): `default`, `phone`, `tv`, `tv_tall` as the office, and `room_court_1` (the match view),
  `room_court_2`: the app looks at a room camera's `target` along the default camera's direction from `dist` metres
  (12 without it, as the office's rooms). On an upright screen (taller than wide) the match view looks along the room
  camera's own heading instead, from its `position` to its `target`: along the court from behind the home side, so
  the court runs up the screen and its score board on the far glass faces the screen. The match view comes as close
  as the whole match court (its room's `bounds`) shows in the screen less a small edge, inside its safe area at the
  top and the sides (its near corner may stand over a phone's home bar), a small gap away from every part of the HUD
  that may stand over it: the top row, the band across the top where the connection pill and the new-version banner
  show, the room's pill, the ticker as wide and as tall as its lines may get, Shop and Clap. The court stands in the
  middle of that part of the screen, or slides from it by up to an eighth of the screen where that lets it come closer
  (a court seen across a corner leaves room beside its own corners). The connection pill and the banner come and go
  without moving it: on a phone held sideways the room's pill stands at the top, and the connection pill or the banner
  takes its place while it shows. On a phone held sideways (the phone layout at most 480 points tall) the ticker shows
  one line in the match view, so the court comes closer on the short screen; the overview shows two again. While the
  match view shows, a ticker line keeps to the ticker's width (a long name or text is cut), so a new line never moves
  the court. It never stands further than `dist`; where the court has no such place at `dist`, the part of the screen
  gives up each side where a part of the HUD would stand over the court, and the court keeps to the top of the rest,
  under the top row.
  `camera_rules.follow` as the office.
- **Walking routes** (`club/navigation.json`): a graph (`graph.nodes`: `id`, `position`; `graph.edges`: pairs of
  ids). Node ids the apps use: `seat_<seat id>` (the seat, or the place to stand; `_front` is the step on a lane it
  is reached from), `bar_<n>`, `shop_<n>`, `board_<n>`, and each court's side doors by the net,
  `<court>_door_<l|r>_<in|out>`.

`client/tools/build_padel_club.gd` builds the club, its layout details and routes from code; its CC0 inputs (the
sky, the deck, the paving, the plaster, the roof tiles, the herringbone paths, the turf's and the grass's Grass 005,
painted steel, linen, the trees' leaves and bark, the earth) are pinned in `packs/padel/sources.json`. The sky file,
Grass 005, the steel, the leaves, the bark and the earth are the soccer pack's too. Its lightmaps are stored as Basis
Universal HDR (as the soccer ground's), and its plants and trees are leaf cards lit by the light probes, not baked. The layout says where the sky
file's sun is (`environment.hdri.sun`, see "The sky's sun" under the soccer ground), and the world turns the sky so
that sun stands where the club's sun light comes from.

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

## The soccer ground layout (`soccer_stadium`)

The soccer world ([worlds](../../docs/worlds.md), contract 6) draws the layout `soccer_stadium` of the open pack
`soccer` (`packs/soccer`), which the apps hold themselves like `default`: the ref is `soccer:soccer_stadium`. When a
ref names a pack the app holds but that pack has no such layout (the server's theme table says
`default:soccer_stadium`), the client takes the pack it holds that has a layout with that id: the theme's own pack
first, then the feed's `office.packs`. An office's ref is never changed.

**Which world draws a layout.** A layout entry may name the world that draws it: `"world": "soccer"` (in `pack.json`,
not in the details file, so the client knows it before it reads the details). A layout without `world` is drawn by
the world the feed's theme names (`office.world.theme`, [model](model.md)): the office's layouts need nothing new.
A sport theme draws its own layout or one that names its world: when the ref names a layout the app holds that names
no world or another one, the client draws the theme's own layout, but only when it has that layout (its pack is in
the app); otherwise it keeps the layout it found. The server does the same with the layouts it can read
([model](model.md), "In the feed"), so this is for the others (a pack archive or a download) and for an older
server, which kept `default:studio` when its theme became `soccer`. A ref whose pack the app does not hold yet stays
as it is.

**The sky's sun.** A sport world's layout says where the sun is in its sky file: `environment.hdri.sun`, `[u, v]`,
across from the picture's left edge and down from its top, 0 to 1 (an equirectangular HDRI; its builder finds the
brightest spot, `client/tools/sky_sun.gd`). The client turns the sky so that sun stands where the layout's sun light
(`lights`, id `sun`: `position` toward `target`) comes from, so the light from the sky (reflections, the ambient
light on people) and the shadows agree. Such a layout has no `hdri.rotation_y`: the office's layouts keep theirs.

**The evening as it is drawn.** A layout's `evening` values say what its evening's light bake was made with: the
lights `sun` and `sky`, and `environment.hdri.evening_scale.objects`. Where the evening on the screen is to be another
one (a brighter moon, say), the layout says so next to them, and the client draws these instead, with no new bake:

| where | field | in place of |
|---|---|---|
| a light with id `sun`, `window_fill` or `sky` | `evening_live`, with the fields of `evening` | its `evening` |
| `environment.hdri.evening_scale` | `live` | `objects` |
| a lamp of the floor scene (group `office_lamps`) | the meta `evening_live` | its meta `evening_energy` |

Both clubs do: in the evening the moonlight lets the people away from the lamps, their names and the ground around them
be seen, and the soccer club's floodlights are so much softer that the grass keeps its green
(`client/tests/test_club_evening.gd`).

Axes: metres; +X along the pitch's length (toward goal B), +Z across it toward the near touchline and the main
camera, +Y up; the centre spot is the origin.

- **One floor**, `ground` (`stadium/ground.tscn`, `level_y` 0): the pitch with its lines, goals and nets, and LED
  advertising boards round it; the stand on the far side with the scoreboard on its roof; a small terrace behind
  goal A; two dugouts and the players' tunnel; four floodlights; the clubhouse with its deck, kiosk and notice board;
  a fence, trees, bushes and hedges; outside the ground, a car park, a street with houses, and fields and hills to
  the horizon. Baked light for `day` and `evening`, as the office; the floodlights come on in the evening, and the
  evening's bake has the light of the stand's and the deck's lamps, the path's lamp posts and the lit windows.
- **The club's lamps** (`lights`, besides `sun`, `window_fill` and `sky`), for the evening:

  | `type` | fields | what the client does |
  |---|---|---|
  | `pool` | `position` (the lamp's foot), `range` (m), `evening.intensity` | a warm pool of light on the grass round the pitch, fading to none at `range` (8 at most) |
  | `spot` | `position`, `target`, `range` (m), `angle` (degrees), `colour`, `day.intensity`, `evening.intensity`; optional `attenuation` (the fall with distance, 1 when none), `angle_attenuation` (the fall toward the cone's edge, 1.4 when none) and `layers` (the render layers it lights, 1 to 19, `[1]` when none; layer 20 is the client's own, for the evening's warm-up) | a live spot light on the people and the things with no lightmap, on its `layers` only, no shadow |

  The ground keeps on render layer 3 the parts that reach across it and stand away from those lamps (the fence, the
  trees, the goals, the rails, the boards, the nets, the floodlights' heads), so a lamp's light is not worked out on
  them; the floodlights light every layer but the far land's and the leaves' (2).
- **The match area** (`match_area`): where a match is drawn.

  ```json
  { "sport": "soccer", "centre": [0, 0, 0], "size": [30, 20], "yaw": 0,
    "goal": { "width": 2.4, "height": 1.7, "depth": 1.0 },
    "penalty_area": [5.5, 11], "goal_area": [2, 5], "penalty_spot": 4, "centre_circle": 3,
    "line_width": 0.1, "run_off": 1.5, "camera": "broadcast" }
  ```

  | field | what |
  |---|---|
  | `centre` | the centre spot on the grass, `[x, y, z]` |
  | `size` | `[length, width]` between the lines' outer edges |
  | `yaw` | the pitch's turn about +Y in radians (0: its length along the layout's +X) |
  | `goal` | each goal's inside size; goal A's line is at x = -length / 2, goal B's at +length / 2; the net goes back `depth` beyond the line |
  | `penalty_area`, `goal_area` | `[depth from the goal line, width]` |
  | `penalty_spot` | its distance from the goal line |
  | `run_off` | the grass beyond the lines |
  | `mowing` | optional: `stripes` (the default) or `checks`, the mowing pattern the app draws on the grass |
  | `camera` | the camera of the broadcast view (below) |

  The pitch's own frame: origin `centre`, +X along the length toward goal B, +Z toward the near touchline, turned by
  `yaw`. A point of the soccer timeline ([matches](matches.md): `[x, y]`, 0 to 1 both ways as the broadcast camera
  sees it) is the pitch point `((x - 0.5) * length, 0, (y - 0.5) * width)`: x = 0 is goal A's line (the left one in
  the broadcast view), y = 0 the far touchline. The goal is 0.12 of the pitch's width, so the timeline's goal mouth
  (y 0.44 to 0.56) is between the posts. The client's `SoccerWorld` keeps the pitch as a node (`pitch`) and does the
  sums (`pitch_point(x, y)`, `to_timeline(p)`).
- **Seats** (`seats`): as the office's (`id`, `floor`, `position`, `facing`: yaw in radians, 0 faces +Z; `pose`),
  each with a `group`. A seat without one is in `stands`.

  | group | where | who |
  |---|---|---|
  | `stands` | the stand (`stand_r<row>_s<n>`) and the terrace (`terrace_r<row>_s<n>`), `sit` | people who are not playing; `fill_order` (from 0, the front rows' middle first) hands them out as the office's desks |
  | `bench_home`, `bench_away` | the dugouts (home: the west one, red seats; away: the east one), 5 each, `sit` | a match's substitutes |
  | `warmup` | the grass beside goal B, `stand` | people active now, warming up |
  | `clubhouse` | the deck: the picnic tables (`sit`), the kiosk, the door and the notice board (`stand`) | people around |

- **Rooms** (`rooms`): `bounds` is `[[x0, y0, z0], [x1, y1, z1]]`, as in `studio`.

  | id | purpose | what |
  |---|---|---|
  | `pitch` | `pitch` | the pitch and its run-off |
  | `stand`, `terrace` | `stands` | |
  | `bench_home`, `bench_away` | `bench` | the dugouts |
  | `warmup` | `warmup` | |
  | `clubhouse` | `clubhouse` | the clubhouse and its deck |
  | `shop` | `shop` | the kiosk: a click on it opens the shop |
  | `board` | `board` | the notice board: a click on it opens the board |
  | `standing` | `standing` | the grass behind the near rail: people who joined when every seat in `stands` was taken stand here, facing the pitch |

  In any world, a click on a room whose `purpose` or `id` is `shop` or `board` opens the shop or the board.
  The client lays the `standing` room out as a fixed grid, 0.8 m between two people and between two rows: the first
  row along the room's side nearest the pitch, each row filled from its middle out, every other row one place shorter
  so its people stand between the ones in front; past the room, more rows go on outward. Each person keeps their
  place while they are in the world. People only doze on a seat.
- **Signs** (`signs`): `scoreboard` (on the stand's roof: the client writes the world's name, the teams and the score
  of the match being played, else the last result, else the next match at 0-0) and `club_name` (on the
  clubhouse's roof: the world's name). Each has `position` (the face's middle), `rotation` (a quaternion
  `[x, y, z, w]`), `size` `[w, h]` and `normal`.
- **Cameras** (`cameras`): `default`, `phone`, `tv` and `tv_tall` as the office's. A camera with `view` (a word) and
  `name` (for people) is one of the views a person goes through with the HUD's camera button or C, in layout order:
  `default` (`overview`), `broadcast` (from the near touchline's middle, as on TV: the match's view), `stands`,
  `bench`, `warmup`, `clubhouse`. `<id>_phone` is a view's camera on phones and narrow windows (`broadcast_phone`),
  and `<id>_side` its camera on a phone held sideways when that framing differs (else `<id>_phone`).
  A phone camera's (`phone`, `<id>_phone`) `dist_mul` scales its distance on a phone held sideways (`landscape`) or
  upright (`portrait`), and `portrait_fov` is its lens upright: the soccer club's sees a sideways phone's low screen
  from closer (0.62). The `phone` camera's `start` names the view a phone or a narrow window opens in (a camera's id or
  its `view` word), the overview next in the cycle; without it, the overview. While a match is played, the soccer club
  opens in `broadcast` on every screen; where that picture is too narrow for the whole pitch, the view goes along the
  pitch with the ball.
- **Plants**: a mesh with a material named `leaf_cards`, `leaf_core`, `hedge` or `bark` is a plant's (in such a mesh
  `wall_white` is the birches' trunks). Where a view keeps the camera every plant is whole, however near it stands. When
  the viewer turns, zooms or moves the view, or follows a person, the trees between the camera and what it looks at fade
  away, up to nine tenths of the way, and come back as the camera goes; their shadows stay
  (`client/app/worlds/near_leaves.gd`). So a tree may stand where a turned camera comes to. A mesh less than 4 m tall
  holds pots, beds and hedges: these fade only within 8 m of the camera, so keep them in meshes apart from the trees. The
  padel club's plants have the same names.
- **Walking routes** (`stadium/navigation.json`): a graph (`graph.nodes`: `id`, `position`; `graph.edges`: pairs of
  ids). Each seat is a node with the seat's id. The others: `walk_<x>` (the far walkway), `aisle_<w|e>_r<row>` (the
  stand's aisles), `west_<z>` (the terrace's walkway), `east_<n>`, `deck_<x>` and `deck_steps` (the way to the
  clubhouse and its deck), `gate_<z>` (the path to the gate), `near_<x>` (behind the near rail, to the standing room),
  `<bench group>_end_<w|e>` (the dugouts' ends).

`client/tools/build_stadium.gd` builds the ground, its layout details and routes from code with the place kit
(`client/tools/place_kit.gd`, with `stadium_art.gd`, `stadium_scenery.gd` and `stadium_details.gd`); its CC0 inputs
(grass, concrete, paving, brick, planks, painted metal, corrugated iron, slate, plaster, bark, soil, asphalt, a
tree's leaves and the sky) are pinned in `packs/soccer/sources.json`.

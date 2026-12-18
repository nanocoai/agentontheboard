# Pitch turf

The soccer pitch's grass: one material draws the turf, its mowing stripes, its worn patches and its chalk lines, so
the pitch looks like a well-kept pitch on TV from the club's cameras and from the match's. Close up, on computers,
grass blades stand on it. Round the pitch another material draws rougher grass, with the paths people wear in it
([The grass round the pitch](#the-grass-round-the-pitch)).

- Code: `client/app/soccer/turf/` (Apache-2.0).
- Pictures: `packs/soccer/assets/textures/grass005/` (CC0): ambientCG's Grass 005, pinned with its md5 in
  `packs/soccer/sources.json`, made into the turf's pictures by `client/tools/make_turf.gd`.
- Test: `client/tests/test_pitch_turf.gd`.

| File | What it does |
|---|---|
| `pitch_turf.gd` | `PitchTurf`: puts the turf on the ground's pitch, sets it from the match area, follows the evening, moves the blades |
| `pitch_turf.gdshaderinc` | the turf itself: the grass, the mowing, the wear and the chalk, with every value to tune |
| `pitch_turf.gdshader`, `pitch_turf.tres` | the ground's turf |
| `pitch_turf_blades.gdshader`, `pitch_turf_blades.tres` | the blades near the camera (computers) |
| `rough_grass.gd` | `RoughGrass`: puts the rough grass on the ground round the pitch and draws the people's paths into its wear map |
| `rough_grass.gdshader`, `rough_grass.tres` | the rough grass itself, with every value to tune |

## Where it draws

**The soccer club.** The club ground (`packs/soccer/stadium/ground.tscn`, built by `client/tools/build_stadium.gd`)
keeps its own plain materials: the grass in two mowing stripes (`grass_a`, `grass_b`) and the lines (`line`). A pack
holds data only ([packs/README.md](../packs/README.md): the server refuses a pack with a shader), so the app draws
the turf over those faces at run time and finds them by their materials' names, as it upgrades the office's floors.
The ground, its light bake and any other app stay as they are. The turf draws the lines itself, so the ground's line
faces (12 mm over the grass today) get their own copy of the turf, which lowers them 3 cm (`PitchTurf.LINE_SINK`):
under the grass, whatever their height. The grass is not moved, so it stays level with the ground around it. A ground
without `grass_a`, `grass_b` or `line` faces gets a warning in the log that names them: that grass keeps its own look,
and without the `line` faces the ground's own lines may show through the turf.

**The stand-in ground** (`client/app/soccer/match/soccer_pitch.gd`, a world without the stadium) draws the same turf
on its grass, at the match's sizes.

The markings come from the layout's match area ([spec/docs/packs.md](../spec/docs/packs.md), "The soccer ground
layout"): its size, the penalty and goal areas, the penalty spot, the centre circle, the line width and the run-off.
They have the same shapes and sizes as the ground's line meshes.

## What it draws

- **The grass.** The picture at two scales: 1.3 m, and 3.1 m turned 35°, mixed by a noise and by the grass's height,
  so no repeat lines up. A natural green, a little warm, not a saturated one. Large patches of a different green over
  tens of metres, strong enough to see from the stand, and a few drier, yellower ones.
- **The mowing.** Ten bands across the pitch (fourteen on a pitch 60 m long or more), with a band's edge on the
  halfway line. The grass in each band leans one way, as a mower leaves it. A band that leans away from the camera
  looks lighter and a little glossier, and one that leans toward it looks darker. So the bands change as the camera
  moves, and they fade when the camera looks straight down, as on a real pitch. The tint, the roughness and the
  normal all change from band to band; it is not a flat colour.
  A **check pattern** (bands both ways) is an option: `"mowing": "checks"` in the match area, or the app's
  `--mowing=checks` argument.
- **Wear.** In the goalmouths (the most on the keeper's line), on the penalty spots, on the centre spot and round
  the centre circle where the teams line up, outside the touchlines where the linesmen run and a little inside them.
  It shows from the club's opening view. The noise breaks it up. The grass gets drier first, and the soil shows
  through only in the worst spots.
- **The chalk.** A soft edge as wide as a pixel or more, a grain, and the grass showing through it close up. Under the
  floodlights it is a little brighter.
- **Close views (computers).** A detail normal, and blades: ten thin layers in a 14 m square on the grass in front of
  the camera, with tufts about a centimetre apart and up to 3 cm tall that lean with the mowing. They show only where a
  blade is at least 3 pixels tall on the screen. So they are drawn in the club's close cameras and in the match's
  close shots and replays, and cost nothing in the wide views. In a match the blades follow the match's camera
  (`PitchTurf.follow`).
- **The evening.** The turf follows the club's evening (`EveningCycle`): under the floodlights the grass is a little
  smoother and glossier, with a soft sheen and stronger stripes.
  The floodlights and the moonlight together give the pitch about the day's light, a little more in its middle: in
  more than twice of it the grass is pale, the stripes fade and the shirts look washed out. So the floodlights are drawn
  softer than the light bake has them (their meta `evening_live`: `FLOOD_LIVE` in `client/tools/build_stadium.gd`;
  `test_club_evening` works the light out), and the grass has a little less blue of its own in the evening
  (`evening_tint`): in the blue moonlight it stays as green as by day.

**Phones** (and a phone's or a tablet's browser) get the 1K pictures, one sampling, no detail normal and no blades.
The computer apps get the 2K pictures. **The web** on a computer gets the full turf and the blades with the 1K
pictures: the web build leaves the 2K set out, as the phone builds do (`client/export_presets.cfg`), and the turf
keeps the 1K set when the 2K one is not there. In headless Chrome at the match's two closest shots, at 1x and 2x, the
2K set added no detail but a little at the very bottom of the shot from behind the goal at 2x (hard to see in motion,
and partly under the blades), for 10.5 MB more to download (gzip).
A computer at the low quality (the graphics setting, or where Auto steps down on a slow computer) gets the lighter
turf and no blades too, and the full turf again when it steps up.

## The grass round the pitch

The ground round the pitch and the land beyond the fence have their own grass: longer and rougher than the pitch's,
darker and less even, not mown in bands. A pack holds data only, so the ground keeps its plain material (`grass_rough`)
for the editor and the light bake, and the app draws `rough_grass.gdshader` over those faces at run time
(`RoughGrass.dress`, from `SoccerWorld`), as it draws the turf over the pitch's.

- **The grass.** The same CC0 picture as the turf (Grass 005), at 1.9 m and at 4.3 m turned, over the ground's own
  colour (its vertex colours: the builder's darker and lighter areas), less saturated, a little yellower and a little
  darker than the pitch (in the sun about 100 of 255 on the screen, the pitch about 140).
- **Its edge.** Within about a metre and a quarter of the turf (the run-off's outer edge: the match area's centre,
  size, turn and run-off, from `SoccerWorld.read_area`) the grass turns toward the turf's own green (the same picture
  at the turf's grade, `turf_tint`), so the grass does not change in a step where the two meet.
- **Tussocks, clover and dry patches.** The turf's noise picture places darker, lusher tussocks, lighter and cooler
  clover patches and straw-coloured dry patches, from a metre to a few metres across.
- **Worn paths.** Where people walk and stand, the grass is flattened and paler, and the soil shows where it is worn
  most. The wear comes from the layout: its walking graph and the warm-up's places (the seats in the group `warmup`),
  drawn into a small map (25 cm a pixel, about 50 KB with its mipmaps, made when the world loads). A warm-up area is worn a little all
  over. The noise breaks the edges up, so a path is not a clean line.
- **Close up**, white clover flowers in the clover patches.
- **Phones** get the lighter version (`lite`): one sampling of the picture, no clover flowers and no fine break-up of
  the paths. The ground's other faces keep their own materials.
- **At night** (it follows the club's `EveningCycle`, as the turf does) the grass keeps a little of its own colour,
  greyer and cooler as by moonlight (`night_lift`: as if lit that much), so it reads as dark grass and not black, and
  the club's lamps throw warm pools on it: under the gate path's lanterns, round the terrace and by the deck and the
  bike rack. The pools are the layout's lights of type `pool` (where the lamp stands, its reach and its strength; up
  to 8, `RoughGrass.pools_of`), drawn in the grass's shader with a soft fall-off: no light, no shadow map and no new
  shader variant.
  The club's warm lamps that light the people and the terrace are the layout's lights of type `spot`, which the app
  adds (`ClubLamps`, `client/app/soccer/club_lamps.gd`). There are four: the gate path's north lantern over the
  bunting and the A-board by the deck, one over the green parasol, a key from high over the warm-up side for the deck
  tables, the hatch and the red parasol, and the middle lantern straight down over both benches. Spots, not omni
  lights, because in the evening the floodlights' spots reach every part and person already, so they need no new
  shader variant (the web's and the phones' renderers build one for a mesh's first omni light in the frame it appears
  in: a stall as the evening starts); with the floodlights' four, a mesh is in reach of eight spots at most. They are
  static for the bake (a part with a lightmap has the bake's light) and light render layer 1 only:
  the ground keeps the big parts that reach across it (the fence, the trees, the goals, the rails, the boards, the
  nets, the floodlights' heads) on layer 3, so a lamp costs a light only on the people, the terrace and the props.
  Six more spots light the club's small things that the warm lamps, pointing down from the lanterns and over the
  terrace, do not reach well: the three flags above the lanterns, down to their poles' feet, the bunting's south half
  with the warm-up's poles and hurdles, the clubhouse's white frames, crest and gutter, and the tea hut. These night
  spots light render layers of their own (a spot's `layers`): the builder puts those things in parts of their own on
  those layers (`NIGHT`), so no other part and no person takes a spot more, and with the floodlights no mesh is in
  reach of more than eight. A part split off keeps the bounds of the part it came from (`custom_aabb`): the renderer
  gives a mesh with no lightmap the bake's light at the middle of its bounds, so by day it looks as it did.

Tuning: every value is a uniform in `rough_grass.gdshader` (the sizes `tile_m` and `tile_b`, `grain`, `desaturate`,
`grey_tint`, `gain`, `shade`, `tussocks`, `clover`, `dry`, `wear`, `straw`, `soil`, `normal_depth`, `edge_blend`,
`edge_mix`, `night_lift`, `night_grey`, `night_tint`, `pool_colour`, `pool_grey`), and the paths' widths and strengths
are constants in `rough_grass.gd`; the pools and the warm lamps are in the builder (`POOLS`, `SPOTS` in
`client/tools/build_stadium.gd`). The test (`test_pitch_turf`) checks that the
ground's `grass_rough` faces draw it and nothing else does, that the warm-up's places and the walking lines are worn,
that it has the turf's edge and tint, the layout's pools and follows the evening, and that the warm lamps come on in
the evening only;
`test_soccer_ground` that the evening has no live omni light, no mesh takes more than eight spots (by the renderer's
own rule: a light's box against the mesh's), the night spots light only their parts and no person, and those parts
keep their bounds.

## Cost

- **Download.** The repo has 8.4 MB of pictures. The web build has the 1K set only: 2.8 MB in its package (2.6 MB
  gzip). The 2K set would add 11.2 MB (10.5 MB gzip). The phone builds have the 1K set, and the computer apps both.
- **Frame time.** In the web build in headless Chrome on an Apple M5 Max at 1600 x 900, the turf took about 0.3 ms
  a frame in the match and up to about 1 ms in the club's views (single runs move by about 10 %). Phones held 60 fps.
  The 1K pictures cost the web the same as the 2K ones did.
- **The evening** costs the same as the day. The floodlights cast no shadows, and the Compatibility renderer lights
  a mesh with its lights without shadows in the pass that draws it (it adds a pass only for a light with
  shadows), so the grass is not drawn again for them. At the club's broadcast camera, three pairs of runs with and
  without the turf gave it a median of 0.1 ms a frame by day and 0.1 ms in the evening.
- **The switch from day to evening.** The Compatibility renderer (the web) builds a surface's shader for spot lights
  in the first frame that draws it with one, and the evening turns on the floodlights and the club's lamps, so that
  frame built about two dozen shaders at once (a frame of 250 to 350 ms). The soccer club builds them while it loads
  (`EveningCycle.warm_lamps`, called by `SoccerWorld`): two frames with those lamps on at a strength that changes no
  pixel, before the club shows (the web page's loading screen still covers it). Then the plants wear each of their two
  kinds of materials, the copies that fade and the pack's own, for two more such frames each (`NearLeaves.warm`, in the
  padel club too), so neither that frame nor a turn of the view in the evening builds a plant's shader. The people's
  shaders are built once they have landed, one mesh at a time, each person's with their own materials and lamps
  (`EveningCycle.warm_meshes`, called by `SportWorld`, so in the padel club too: the lamps light that mesh alone
  through a render layer of its own, 20), so no frame on screen builds more than one or two. The other renderers build
  their pipelines ahead already (`PipelineWarmer`), so this runs on the web only.

## Tuning

Every value is a uniform in `pitch_turf.gdshaderinc`, with its default and what it does: the grass picture's sizes
(`tile_m`, `tile_b`), its tint (`grass_tint`, linear; in the evening times `evening_tint`), the colour patches
(`patches`), the mowing (`stripe_view`, `stripe_tone`, `stripe_rough`, `lean_tilt`), the wear (`wear`, `soil`) and the
chalk (`chalk`, `chalk_soft`). The blades' sizes are in `pitch_turf.gd` (`PATCH`, `BLADE_H`, `MIN_PX`).

## Making the pictures again

```sh
node packs/tools/fetch-sources.mjs packs/soccer/sources.json --only grass005
Godot --headless --path client --script res://tools/make_turf.gd
Godot --headless --path client --import
```

The tool writes the colour, the normal and one picture with the ambient occlusion, roughness and height (R, G, B),
each at 2K and 1K, and a small picture of four seamless noises. The same source gives the same files.

# Licence of the soccer pack

The soccer pack contains the original club ground (`soccer_stadium`), Summit Stadium (`summit`) and their materials.

| Part | Licence |
|---|---|
| Code: the place kit and the ground's builder (`client/tools/place_kit.gd`, `client/tools/build_stadium.gd`, `client/tools/stadium_art.gd`, `client/tools/stadium_scenery.gd`, `client/tools/stadium_details.gd`, `client/tools/build_summit.gd`, `client/tools/summit_land.gd`, `client/app/soccer/summit/`) | Apache-2.0 |
| Our art: both grounds in `stadium/` and `summit/` (their parts, materials, generated textures, lighting, layouts and walking graph), `pack.json` | CC-BY-4.0 |
| Third-party inputs: `sources/`, `assets/` and `materials/` (see "CC0 inputs" below) | CC0-1.0 |

`pack.json` says the same in `license` (default `CC-BY-4.0`, with `files` for the CC0 folders).

## Credit

Credit line for the CC-BY-4.0 art: **Agent Office contributors**.

For example: "Club ground from Agent Office (Agent Office contributors), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/".

Licence texts: Apache-2.0 at https://www.apache.org/licenses/LICENSE-2.0, CC-BY-4.0 at https://creativecommons.org/licenses/by/4.0/legalcode, CC0-1.0 at https://creativecommons.org/publicdomain/zero/1.0/legalcode.

## The ground

The pitch, its lines, the goals and their nets, the advertising boards, the stand, the terrace, the dugouts, the
players' tunnel, the floodlights, the clubhouse, the fence, the trees, bushes and hedges, the props, and the land, the
houses and the church round the ground are our own work. The place kit builds them from boxes, cylinders, rings,
spheres, leaf cards and terrain in code (`client/tools/build_stadium.gd`, `stadium_scenery.gd`,
`stadium_details.gd`). They use no third-party meshes or fonts.

The textures the builder draws (`stadium/textures/`, by `client/tools/stadium_art.gd`) are our own work too:

- the grass's grain and the paint's grain: the brightness of the CC0 grass and metal plate textures below (the
  grass round the pitch: of the pitch turf's grass, Grass 005);
- the leaves' atlas (sprays of leaves, a small whole tree for far away, and the golden tree's sprays) and the hedge:
  arranged from the single leaves of the CC0 tree's leaf texture below (the `image` entry in `sources.json`: only the
  builder reads it; it is not shipped). The golden sprays are the same CC0 leaves, recoloured gold by the builder;
- worn plastic, the goal nets, the fence's chain-link, the club's crest and the lit rooms behind the clubhouse's
  windows: drawn by code;
- the advertising boards and the scoreboard's LED dots: drawn by code; their letters use a 5 x 7 dot font defined in
  `stadium_art.gd`. The businesses on the boards are made up (no real brands).

## Summit Stadium

`client/tools/build_summit.gd` builds Summit Stadium around the original lower stand, field, paths and baked lighting.
It keeps the original club's walking graph and seat positions. The upper galleries, flags, canopies, lamps, goal nets,
supporters, player helmet trim and alpine landscape are original procedural meshes. The lettering, crest, displays,
ball, expressions, celebration and mountain sky are drawn by our shaders. They use the existing club's textures and
the athletes pack's player-bot and expression atlas. There are no additional third-party assets.

## CC0 inputs

The ground uses public-domain (CC0 1.0) files from Poly Haven (https://polyhaven.com, licence:
https://polyhaven.com/license). `sources.json` pins each file with its URL, size and checksum and is the full,
current list; `packs/tools/fetch-sources.mjs packs/soccer/sources.json` downloads them. CC0 needs no credit, but we
thank the authors. The list below was taken from `sources.json` when this file was written.

### Textures (14)

- Leafy Grass (leafy_grass): Charlotte Baglioni
- Red Brick 03 (red_brick_03): Rob Tuytel
- Brown Planks 05 (brown_planks_05): Rob Tuytel
- Corrugated Iron (corrugated_iron): Jenelle van Heerden, Dimitrios Savva
- Concrete Layers 02 (concrete_layers_02): Rob Tuytel
- Concrete Floor Worn 001 (concrete_floor_worn_001): Dimitrios Savva, Rico Cilliers
- Large Square Pattern 01 (large_square_pattern_01): Rob Tuytel
- Blue Metal Plate (blue_metal_plate): Rob Tuytel
- Factory Wall (factory_wall): Rob Tuytel
- Roof Slates 03 (roof_slates_03): Rob Tuytel
- Painted Plaster Wall (painted_plaster_wall): Amal Kumar
- Bark Brown 02 (bark_brown_02): Rob Tuytel
- Forest Ground 04 (forest_ground_04): Rob Tuytel, Rico Cilliers
- Asphalt 02 (asphalt_02): Rob Tuytel

### Images read by the builder (1)

- Island Tree 01, its leaves (island_tree_01_leaves): Rob Tuytel, Rico Cilliers

### HDRIs (environment light) (1)

- Kloofendal 48d Partly Cloudy (Pure Sky) (kloofendal_48d_partly_cloudy_puresky): Greg Zaal, Jarod Guest

### From ambientCG (1)

The pitch's turf uses public-domain (CC0 1.0) files from ambientCG (https://ambientcg.com, licence:
https://docs.ambientcg.com/license/), pinned in `sources.json` as well; `client/tools/make_turf.gd` makes the
pictures in `assets/textures/grass005` from them. The ground's builder draws the grass round the pitch from the 1K
ones.

- Grass 005 (grass005): ambientCG

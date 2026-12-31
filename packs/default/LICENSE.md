# Licence of the default pack

The default pack is the open content of Agent Office: the default cast, the default office and the tools that build them.

| Part | Licence |
|---|---|
| Code: `packs/tools/` (the character kit, `index-cast.mjs` and the other pack tools) and any script or shader in this pack | Apache-2.0 |
| Our art: the cast in `cast/` (models, face atlases, `face.json`, previews; the bots and the pets), the offices in `office/` and `skyline/`, the shop's items in `items/` (models and the contact sheet `preview.png`), `icons/` and `cards/` (see "The shop items" below), `pack.json`, `names.json` | CC-BY-4.0 |
| Third-party inputs: `sources/`, `assets/` and `materials/` (see "CC0 inputs" below) | CC0-1.0 |

`pack.json` says the same in `license` (default `CC-BY-4.0`, with `files` for the CC0 folders).

## Credit

Credit line for the CC-BY-4.0 art: **Agent Office contributors**.

For example: "Characters and office from Agent Office (Agent Office contributors), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/".

Licence texts: Apache-2.0 at https://www.apache.org/licenses/LICENSE-2.0 (a copy is in `packs/tools/character-kit/LICENSE`), CC-BY-4.0 at https://creativecommons.org/licenses/by/4.0/legalcode, CC0-1.0 at https://creativecommons.org/publicdomain/zero/1.0/legalcode.

## The cast

Six bots: Boxley (`bot-mint`), Stretch (`bot-blue`), Brewster (`bot-gold`), Yolanda (`bot-violet`), Tempo (`bot-coral`) and Nimbus (`bot-sky`). They are our own work. The character kit (`packs/tools/character-kit`) builds them from three.js primitive shapes, using the bot files in `packs/tools/character-kit/bots/`. Their face atlases and the brushed-metal normal map are drawn by code. The cast uses no third-party meshes, textures, fonts or other files.

Five pets: Sprocket (`robo-pup`), Turbo (`turtle`), Nibbles (`hamster`), Biscuit (`corgi`) and Ember (`dragon`). They are our own work too, built the same way from the pet files in `packs/tools/character-kit/pets/`.

three.js (MIT licence) and glTF-Transform (MIT licence) are build-time tools of the kit. They are not part of the pack files.

## The shop items

The things the shop sells: worn items, desk items, desks and chairs, smackers, office upgrades, the pets' shop icons and the collectible cards. The item kit (`packs/tools/item-kit`, see `docs/item-kit.md`) builds them from the item modules in `packs/tools/item-kit/items/`: the models from three.js primitive shapes, the icons rendered from those models, and the card faces drawn by code (their letters come from the kit's own stroke font). They use no third-party meshes, textures, fonts or other files.

They are CC-BY-4.0 like the rest of our art: any pack, game or office may use, change and sell them, with credit to Agent Office.

## CC0 inputs

The office uses public-domain (CC0 1.0) files from Poly Haven (https://polyhaven.com, licence: https://polyhaven.com/license). `sources.json` pins each file with its URL, size and checksum and is the full, current list; `packs/tools/fetch-sources.mjs` downloads them. CC0 needs no credit, but we thank the authors. The list below was taken from `sources.json` when this file was written.

### Textures (14)

- Brown Leather (brown_leather): Rob Tuytel
- Concrete Floor Worn 001 (concrete_floor_worn_001): Dimitrios Savva, Rico Cilliers
- Dark Wood (dark_wood): Dario Barresi, Dimitrios Savva, Rico Cilliers
- Fabric Pattern 05 (fabric_pattern_05): Rob Tuytel
- Herringbone Parquet (herringbone_parquet): Jenelle van Heerden, Sergej Majboroda
- Oak Veneer 01 (oak_veneer_01): Jenelle van Heerden
- Painted Plaster Wall (painted_plaster_wall): Amal Kumar
- Plywood (plywood): Rob Tuytel
- Red Brick 03 (red_brick_03): Rob Tuytel
- Rough Linen (rough_linen): colormass, Rico Cilliers
- Velour Velvet (velour_velvet): colormass, Rico Cilliers
- Walnut Veneer (walnut_veneer): Jenelle van Heerden
- White Plaster Rough 01 (white_plaster_rough_01): Rob Tuytel
- Wool Boucle (wool_boucle): colormass, Rico Cilliers

### HDRIs (environment light) (3)

- Comfy Café (comfy_cafe): Sergej Majboroda
- Photo Studio Loft Hall (photo_studio_loft_hall): Sergej Majboroda
- Unfinished Office Night (unfinished_office_night): Sergej Majboroda

### Models (28)

- Binder Notebook (binder_notebook): DaDrood
- Book Encyclopedia Set 01 (book_encyclopedia_set_01): John Malcolm
- Brass Vase 01 (brass_vase_01): Rico Cilliers
- Ceramic Vase 01 (ceramic_vase_01): James Ray Cock
- Coffee Table 01 (CoffeeTable_01): Fernando Quinn
- Desk Lamp Arm 01 (desk_lamp_arm_01): Yann Kervran, Kuutti Siitonen
- Hanging Industrial Lamp (hanging_industrial_lamp): Kuutti Siitonen
- Hanging Picture Frame 01 (hanging_picture_frame_01): James Ray Cock
- Hanging Picture Frame 02 (hanging_picture_frame_02): James Ray Cock
- Industrial Coffee Table (industrial_coffee_table): Ulan Cabanilla
- Industrial Wall Lamp (industrial_wall_lamp): Kuutti Siitonen
- Mid Century Lounge Chair (mid_century_lounge_chair): Kuutti Siitonen
- Modern Arm Chair 01 (modern_arm_chair_01): Vibrant Nordic
- Painted Wooden Cabinet (painted_wooden_cabinet): Kirill Sannikov
- Painted Wooden Chair 01 (painted_wooden_chair_01): Kuutti Siitonen
- Planter Pot Clay (planter_pot_clay): Amal Kumar
- Potted Plant 01 (potted_plant_01): Rico Cilliers
- Potted Plant 02 (potted_plant_02): Rico Cilliers
- Potted Plant 04 (potted_plant_04): James Ray Cock
- Side Table Tall 01 (side_table_tall_01): James Ray Cock
- Sofa 02 (sofa_02): Kirill Sannikov
- Standing Picture Frame 01 (standing_picture_frame_01): James Ray Cock
- Steel Frame Shelves 02 (steel_frame_shelves_02): James Ray Cock
- Throw Pillows 01 (throw_pillows_01): Serhii Khromov
- Wall Clock (wall_clock): PierreB3D
- Wicker Basket 01 (wicker_basket_01): Kuutti Siitonen
- Wooden Bookshelf Worn (wooden_bookshelf_worn): Ulan Cabanilla
- Wooden Crate 01 (wooden_crate_01): James Ray Cock

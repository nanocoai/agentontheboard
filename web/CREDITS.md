# Where the files of the pages come from

## The office: the house and the Tower

The code in `web/` is ours, Apache-2.0 ([LICENSE](LICENSE)). This table has everything else in `web/public`: what
others wrote, and every model, picture and texture. CC BY 4.0 asks for a credit; ours is "Agent Office contributors".

| In `web/public/` | Where it comes from | Licence |
|---|---|---|
| `vendor/three` | [three.js](https://threejs.org) r188, the files of its npm package as they are (a packed page has them without their comments, and with the licence) | MIT ([its licence](public/vendor/three/LICENSE)) |
| `vendor/three/build/three.core.js`, a part of it | [earcut](https://github.com/mapbox/earcut) 3.0.2 by Mapbox, which three.js has in it | ISC ([its licence](public/vendor/three/build/LICENSE-earcut.txt)) |
| `vendor/three/examples/jsm/libs/meshopt_decoder.module.js` | [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.3 by Arseny Kapoulkine, as three.js ships it | MIT ([its licence](public/vendor/three/examples/jsm/libs/LICENSE-meshoptimizer.txt)) |
| `vendor/three/examples/jsm/libs/meshopt_simplifier.module.js` | [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.1 by Arseny Kapoulkine, as three.js r188 ships it. It comes only with somebody's own 3D model | MIT (the same) |
| `assets/robots` | the robots, two pets and some things of the shop from `packs/default`, the player from `packs/athletes`, packed small | CC BY 4.0, Agent Office contributors |
| `assets/items` | the things, icons and cards of the shop from `packs/default`, packed small by `tools/pack_items.mjs` | CC BY 4.0, Agent Office contributors |
| `assets/house` | the house: its shapes, made for this page from nothing but numbers (`tools/house`), the light in it, worked out from them, and the pictures on its screens and walls, painted by `tools/house/print.js` | CC BY 4.0, Agent Office contributors |
| `assets/home` | a room of one's own: its walls and its things, made for this page from nothing but numbers (`tools/home`), and small pictures of them, taken from the page itself | CC BY 4.0, Agent Office contributors |
| `assets/light` | the light of the Tower, worked out from the Tower itself by `tools/office-bake.sh` | CC BY 4.0, Agent Office contributors |
| `assets/skin/oak.webp`, `assets/skin/oak-bump.webp` | [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) by Jenelle van Heerden, Poly Haven | CC0 1.0 |
| `assets/skin/plaster.webp`, `assets/skin/plaster-bump.webp` | [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) by Amal Kumar, Poly Haven | CC0 1.0 |
| `assets/skin/linen-bump.webp` | [Rough Linen](https://polyhaven.com/a/rough_linen) by colormass and Rico Cilliers, Poly Haven | CC0 1.0 |
| `assets/skin/boucle-bump.webp` | [Wool Boucle](https://polyhaven.com/a/wool_boucle) by colormass and Rico Cilliers, Poly Haven | CC0 1.0 |
| `assets/skin/soil.webp`, `assets/skin/soil-bump.webp` | [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) by Rob Tuytel and Rico Cilliers, Poly Haven | CC0 1.0 |
| `assets/skin/grass.webp`, `assets/skin/grass-bump.webp` | [Grass 005](https://ambientcg.com/view?id=Grass005), ambientCG | CC0 1.0 |
| `assets/skin/phone` | the same pictures, half as large for phones, made by `tools/skin-phone.mjs` | CC0 1.0, as the pictures themselves |
| `screens/faces` | portraits of the robots, taken by `tools/screens-faces.sh` | CC BY 4.0, Agent Office contributors |
| `screens/coin.svg`, `screens/drop.svg` | drawn for these pages | CC BY 4.0, Agent Office contributors |
| `first-house-day.webp`, `first-house-day-tall.webp`, `first-house-evening.webp`, `first-house-evening-tall.webp` | pictures of the page itself, for the moment before the house opens | CC BY 4.0, Agent Office contributors |
| `first.webp`, `first-tall.webp` | the same for the Tower | CC BY 4.0, Agent Office contributors |
| `screens/look-house.webp`, `screens/look-tower.webp` | small pictures of the two looks for the settings, taken from the page itself | CC BY 4.0, Agent Office contributors |

## The clubs

The code in `web/clubs/` is ours too. Everything else in `web/clubs/public`:

| In `web/clubs/public/` | Where it comes from | Licence |
|---|---|---|
| `assets/light` | the light of the two worlds, worked out from the worlds themselves | CC BY 4.0, Agent Office contributors |
| `assets/skin/bark.webp`, `assets/skin/bark-bump.webp` | [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) by Rob Tuytel, Poly Haven | CC0 1.0 |
| `assets/padel-first.webp`, `assets/padel-first-tall.webp`, `assets/soccer-first.webp`, `assets/soccer-first-tall.webp` | pictures of the pages themselves, for the moment before they open | CC BY 4.0, Agent Office contributors |
| `assets/things` | what the clubs sell, from `packs/default`, packed small by `clubs/tools/things-pack.mjs`, and pictures of it, taken by `clubs/tools/things-pics.mjs` | CC BY 4.0, Agent Office contributors |
| `panels/club.woff2`, `panels/club-OFL.txt` | [Nunito](https://github.com/googlefonts/nunito) by The Nunito Project Authors | SIL Open Font License 1.1 ([its licence](clubs/public/panels/club-OFL.txt)) |
| `assets/padel-whale.bin`, `assets/padel-whale-small.bin` | the whale, made for this page from nothing but numbers | CC BY 4.0, Agent Office contributors |
| `assets/padel-few.bin`, `assets/padel-few.json` | which triangles of the padel club and of its robots a phone draws, worked out from them by `clubs/tools/padel-thin.mjs` | CC BY 4.0, Agent Office contributors |

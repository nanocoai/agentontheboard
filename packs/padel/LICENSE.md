# Licence of the padel pack

The padel pack contains the original padel club (`padel_club`) and Marina Padel (`marina`).

| Part | Licence |
|---|---|
| Code in `client/tools/build_padel_club.gd`, `client/tools/padel_art.gd`, `client/tools/build_marina.gd` and `client/tools/marina_art.gd`, plus any script or shader in this pack | Apache-2.0 |
| Our art in `club/` and `marina/` (scenes, meshes, materials, textures drawn by code, baked light, layouts and navigation) and `pack.json` | CC-BY-4.0 |
| Third-party inputs: `sources/` and `assets/` (see "CC0 inputs" below) | CC0-1.0 |

`pack.json` says the same in `license` (default `CC-BY-4.0`, with `files` for the CC0 folders).

## Credit

Credit line for the CC-BY-4.0 art: **Agent Office contributors**.

For example: "Padel club from Agent Office (Agent Office contributors), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/".

Licence texts: Apache-2.0 at https://www.apache.org/licenses/LICENSE-2.0, CC-BY-4.0 at https://creativecommons.org/licenses/by/4.0/legalcode, CC0-1.0 at https://creativecommons.org/publicdomain/zero/1.0/legalcode.

## The club

Two padel courts (glass at both ends, wire mesh at the sides, blue turf, lines, the net, LED floodlights), the terrace with its lounge under a pergola and string lights, the bar and the clubhouse, the club corner with the shop's kiosk and the club board, benches, the scoreboard, the players' bags by the benches, hedges, plants and trees. They are our own work: `client/tools/build_padel_club.gd` builds every model from code (boxes, cylinders, planes and leaf cards), draws its own textures from the CC0 inputs below (the turf from Grass 005's fibres in the courts' blue, the grass's grain, the courts' glass, the grain of the paints and the fabrics, the leaves' sprays cut from Island Tree 01's, the lit rooms behind the windows) or from nothing (the wire mesh, the net, the lamps' glow), and bakes the day's and the evening's light. The club uses no third-party meshes or fonts. The people in it are the default pack's cast (`packs/default`).

## Marina Padel

Marina Padel uses the original courts, club buildings, navigation and baked lighting. The waterfront, palm trees, striped parasols, yachts, lighthouse, hillside town, match arena, robot fans and wave texture are original work generated with `client/tools/build_marina.gd` and `client/tools/marina_art.gd`. The new layout has no additional third-party inputs.

## CC0 inputs

The club uses public-domain (CC0 1.0) files from Poly Haven (https://polyhaven.com, licence: https://polyhaven.com/license) and one from ambientCG (https://ambientcg.com, licence: https://docs.ambientcg.com/license/). `sources.json` pins each file with its URL, size and checksum and is the full, current list; `packs/tools/fetch-sources.mjs` downloads them into `sources/`, and `assets/` holds the smaller copies the app uses. CC0 needs no credit, but we thank the authors.

| File | What for | Authors |
|---|---|---|
| Kloofendal 48d Partly Cloudy (Pure Sky) | the sky | Greg Zaal, Jarod Guest |
| Brown Planks 09 | the terrace's deck, the benches, the pergola, the bar | Rob Tuytel |
| Concrete Pavement | the paving | Charlotte Baglioni |
| Clay Plaster | the clubhouse's and the kiosk's walls, the gate's pillars | Amal Kumar |
| Clay Roof Tiles 02 | the roofs | Amal Kumar |
| Herringbone Pavement | the paths | Charlotte Baglioni |
| Grass 005 (ambientCG) | the courts' turf and the grass round the club | ambientCG |
| Blue Metal Plate | painted steel: the courts' frames and posts, the poles, the fence, the furniture | Rob Tuytel |
| Rough Linen | the fabrics: the sofas, the cushions, the parasols, the rugs, the bags | colormass, Rico Cilliers |
| Island Tree 01 (leaves) | the leaves of the trees, the hedges and the plants | Rob Tuytel, Rico Cilliers |
| Bark Brown 02 | the trees' trunks and branches | Rob Tuytel |
| Forest Ground 04 | the earth: the island's sides, the soil in the planters | Rob Tuytel, Rico Cilliers |

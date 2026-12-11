# Licence of the athletes pack

The athletes pack is the cast of the sport worlds: the people of the soccer club and the padel club, and the players
in their matches. Every app holds it, as it holds the default pack.

| Part | Licence |
|---|---|
| Our art: the cast in `cast/` (models, face atlases, `face.json`, previews), `pack.json`, `names.json` | CC-BY-4.0 |
| The code that builds them: `packs/tools/character-kit/` (the robot in `packs/tools/character-kit/robots/`, the palette it shares in `packs/tools/character-kit/athletes/`) | Apache-2.0 |

`pack.json` says the same in `license` (default `CC-BY-4.0`).

## Credit

Credit line for the CC-BY-4.0 art: **Agent Office contributors**.

For example: "Athletes from Agent Office (Agent Office contributors), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/".

Licence texts: CC-BY-4.0 at https://creativecommons.org/licenses/by/4.0/legalcode, Apache-2.0 at
https://www.apache.org/licenses/LICENSE-2.0 (a copy is in `packs/tools/character-kit/LICENSE`).

## The cast

One player, `player-bot`: a small robot in sport wear that plays every build. It is our own work. The character kit
(`packs/tools/character-kit`) builds it from three.js shapes (`packs/tools/character-kit/robots/player-bot.mjs` and
`robot-kit.mjs`, with the palette of `packs/tools/character-kit/athletes/body.mjs`): the head with its face screen,
ear lights and antenna, the body in sport wear, the padel skirt and the rig the office's moves play on. Its face atlas
and its colour palette are drawn by code. The pack uses no third-party meshes, textures, fonts or other files.

The app gives each person the colours of what they wear and an accent colour for the robot's lights; `face.json`
(`looks`) lists what can change.

three.js (MIT licence) and glTF-Transform (MIT licence) are build-time tools of the kit. They are not part of the pack
files.

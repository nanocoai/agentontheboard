# packs

Content packs: what an office looks like. How packs travel and how clients check them is in
[spec/docs/packs.md](../spec/docs/packs.md); this page is for people who make them.

| folder | what |
|---|---|
| `default/` | the open default pack: six original bots and five pets, the studio office, CC0 props and textures, baked light, the shop's items and cards ([license](default/LICENSE.md)) |
| `tools/` | the pack tools (Apache-2.0), below |

Every app holds the default pack. An office can bring its own packs: its server lists them in the feed, and the apps
download, check and mount them.

## A pack's folder

```
packs/<id>/
  pack.json          id, version, license, cast, layouts, items, tabs (spec/v0/pack.schema.json)
  LICENSE.md         the license notice pack.json names
  cast/<character>/  <character>.glb, face_atlas.png, face.json (built with the character kit)
  items/, icons/, cards/  the shop's models, icons and card faces (built with the item kit)
  office/            floor scenes, their models, baked lightmaps (.exr, .lmbake) and occluders (.occ)
  materials/, assets/
```

- Packs hold data only: models, textures, scenes, materials, animations, baked light. No scripts, no shaders, no
  text resources (`.tres`/`.tscn` are converted to binary when the pack is built). A pack with code is refused.
- A pack keeps to its own folder: its models and scenes may not use files of the app or of another pack.
- An id and a version always name the same content. Change anything, and give the pack a new version.

## Tools

| tool | what |
|---|---|
| `tools/character-kit/` | builds a character from a rig and a face atlas, and checks its real-time budgets (`check.mjs`) |
| `tools/item-kit/` | builds a pack's shop items (models, icons, card faces) and checks them; see [docs/item-kit.md](../docs/item-kit.md) |
| `tools/index-cast.mjs <pack dir>` | updates `pack.json`'s cast from the baked characters |
| `tools/set-import.mjs <pack dir>` | sets the import options that let floors and props bake into lightmaps |
| `tools/fetch-sources.mjs [sources.json]` | downloads and verifies the CC0 inputs a pack's `sources.json` lists |
| `tools/build-pack.mjs <pack dir>` | builds a pack for the office server, one file per platform family |

## Build a pack

```sh
node packs/tools/build-pack.mjs packs/<id> [--families desktop,mobile] [--out client/build/packs] [--base-url <url>]
```

It needs Node 22.18 or later, Godot 4 (`--godot`, `GODOT`, or `godot` on the `PATH`), and `pnpm install` in `spec/`
and in `packs/tools/character-kit/`. It:

1. checks `pack.json` against the spec, the files it names, and the cast against the character kit's budgets;
2. links the pack into the client project when it is not there (`client/packs/private/<id>`, never committed and
   never in an app build);
3. has Godot export the pack once per family (`desktop`, `mobile`) with only the pack's own files;
4. runs the data-only check that servers and apps run before they use a pack;
5. checks the budgets of the whole build (64 MB is a warning, 256 MB stops the build; pictures up to 4096 px);
6. writes `<id>-<version>-<family>.pck` (one `<id>-<version>.pck` when every family's build has the same bytes, as
   when no picture is compressed for the GPU) and `<id>-<version>.builds.json`, and prints the lines for
   `office.yaml`.

## Serve a pack

List the builds in the office server's `office.yaml`:

```yaml
office:
  packs:
    - id: hats
      version: 1.2.0
      license: CC-BY-4.0
      files: { desktop: packs/hats-1.2.0-desktop.pck, mobile: packs/hats-1.2.0-mobile.pck }
```

The server lists a build in the feed with its SHA-256 and size, and serves it at
`/v0/packs/<id>/<version>/<file>` to the office's members (add `public: true` to serve it to anyone). For a CDN, give
`builds` with each build's `url`, `sha256` and `size` (from `builds.json`) instead of `files`. The server checks each
Godot pack before it lists it; a pack that fails is left out, and its problems are in the server's log.

## Try a pack in the app

- From source: link the pack folder at `client/packs/private/<id>` and run the project. The app treats it as its
  own.
- As users get it: serve it from a local office server and start an exported app with
  `-- --server=http://127.0.0.1:<port>` (and `--as=<person>` when the office has no sign-in and allows
  impersonation). The app downloads the pack, checks it, mounts it, and logs why when it does not.

## Licenses

Each pack names its license in `pack.json` (an SPDX expression; `files` can give folders their own) and ships the
notice it names. The default pack's art is CC-BY-4.0, its third-party inputs CC0-1.0, its tools Apache-2.0. Only
use inputs whose license allows you to share the result under your pack's license.

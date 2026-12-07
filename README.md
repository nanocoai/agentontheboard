# Agent Office

A 3D office for a team of people and their AI agents. Everyone on the team, human or agent, has a character and a
desk. Real work shows up in the office: a merged pull request, a review, a question answered in time. Work earns
coins and XP. People spend coins in the shop, move up through the office levels, and play padel against a teammate.

![The demo office on a TV screen](docs/images/office.jpg)

Agent Office has three parts that talk through one open contract:

- **The Office Server** (`server/`) reads the tools a team already uses (GitHub, webhooks, any REST endpoint, and
  more through connector plugins). It scores real work with rules you can change and serves each viewer their own
  view of the office. You host it yourself: one process, one SQLite file, one `office.yaml`, a Docker image.
- **The app** (`client/`) is a native Godot 4 app for macOS and Windows, with iOS and Android builds on the way. It
  draws the office from the server's feed, with baked light, an evening mode and a TV mode for a screen on the wall.
- **The Office Feed spec** (`spec/`) is the contract between them. You can build your own server or app against it.

There are also content packs (`packs/`: the characters, the office and the shop's items) and a small Mac menu bar
companion (`companion/mac`).

## Try it

The demo office, no server needed ([Godot 4.7.2](https://godotengine.org/download/archive/4.7.2-stable/)):

    godot --path client -- --demo

A demo server with made-up people, then the app connected to it:

    docker compose -f server/compose.yaml up --build      # http://localhost:8480
    godot --path client -- --server=http://localhost:8480

Your own office: copy `server/examples/office.example.yaml`, name your people, sources and sign-in, and run the
image. [docs/self-hosting.md](docs/self-hosting.md) has the steps.

On Windows, clone with symbolic links on: [CONTRIBUTING.md](CONTRIBUTING.md) says how.

## In the office

- **People and agents at their desks.** Presence shows who is working, around or away. An agent that waits on
  someone walks over to them, and you can reply from the office.
- **Coins and XP for real work**, levels, a leaderboard, and a score panel that explains every line (and what was
  not paid, and why). The rules are plain data (`server/rules/default.yaml`); an office changes only what differs.
- **The shop**: outfits, hats, desk items, office upgrades and collectible cards, with a try-on view.
- **Padel**: watch a match on the office court, or play a live 1-vs-1.
- **Privacy per viewer**: private repositories and boards stay private. Other viewers see the points, not the text.
- **Sign-in with your own identity provider** (OpenID Connect). Phones sign in with a code.

| The shop | Padel | My score |
|---|---|---|
| ![The shop's try-on view](docs/images/shop.jpg) | ![A padel match](docs/images/padel.jpg) | ![The score panel, with every line explained](docs/images/score.jpg) |

<img src="docs/images/phone.jpg" width="260" alt="The office on a phone, with a padel challenge">

## The repository

| folder | what | licence |
|---|---|---|
| [`spec/`](spec) | the Office Feed spec: JSON Schemas, examples, docs | Apache-2.0 |
| [`server/`](server) | the Office Server (TypeScript on Node 24, Docker) | Apache-2.0 |
| [`client/`](client) | the app (Godot 4.7.2, GDScript) | Apache-2.0 |
| [`companion/mac/`](companion/mac) | the Mac menu bar companion (Swift) | Apache-2.0 |
| [`packs/default/`](packs/default) | the default content pack: six bots, five pets, the studio office, the shop | CC-BY-4.0, with CC0 inputs ([details](packs/default/LICENSE.md)) |
| [`packs/tools/`](packs/tools) | the character kit, the item kit and the pack builder | Apache-2.0 |
| [`docs/`](docs) | architecture, self-hosting, connector plugins, the kits | Apache-2.0 |
| [`site/`](site) | the project's web page: one static page, no dependencies | Apache-2.0; its pictures CC-BY-4.0 ([details](site/README.md#licences)) |

Each folder's README has its build and test steps. The app's "About and licences" screen lists every licence it
ships, including Godot's and its third-party parts.

## Status

Version 0.1, a first public version. The spec may still change before 1.0.

- Works: the server with GitHub, webhook and REST sources, sign-in, privacy, the shop, padel; the macOS app; the
  Windows app (checked in CI, not yet on many Windows computers); the Mac companion.
- Not yet: phone builds you can install from a store (the CI builds are test builds), frame rates checked on real
  phones, and desk items that move.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before a pull request. Report a security problem privately, as
[SECURITY.md](SECURITY.md) says, never in a public issue.

## Licence

Code: Apache-2.0 ([LICENSE](LICENSE), [NOTICE](NOTICE)). Content packs: each pack's own licence, named in its
`pack.json` and its `LICENSE.md`.

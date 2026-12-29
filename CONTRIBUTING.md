# Contributing to Agent Office

Thank you for helping. Small fixes are welcome as a pull request straight away. For a bigger change (a new
connector, a change to the spec, a new pack), open an issue first, so we can agree on the shape before you build it.

## The parts and their checks

Run the checks of every part you change. CI runs the same ones.

| part | needs | checks |
|---|---|---|
| `spec/` | Node 24, pnpm | `cd spec && pnpm install --frozen-lockfile && pnpm validate` |
| `server/` | Node 24, pnpm | `cd server && pnpm install --frozen-lockfile && pnpm typecheck && pnpm test` |
| `web/` (the office in the browser) | Node 24 | `node web/tools/check.mjs`, then `node --test web/test/*.test.mjs` (one of them, `link.test.mjs`, needs the test office: `web/tools/office.sh`) |
| `site/` | Node 24 | `node --test site/test/build.test.mjs` |
| `client/` | Godot 4.7.2 | `godot --headless --path client --import`, then `GODOT=/path/to/godot client/tests/run.sh` |
| `companion/mac/` | macOS, Swift 6 | `cd companion/mac && swift run CompanionTests` |
| `packs/tools/` | Node 24, pnpm | `node --test packs/tools/test/*.test.mjs`, and `pnpm check:default` in `packs/tools/character-kit` |

Each folder's README has more: how to run it, build it and test it end to end.

On Windows, clone with symbolic links on (`git clone -c core.symlinks=true <url>`, with Developer Mode on or as
an administrator). `client/packs/default` and `client/packs/padel` are links to `packs/default` and `packs/padel`;
without links, Git writes each as a small text file and the app finds neither the default pack nor the padel club.

## Rules for every change

- **Permissive licences only.** New dependencies must use a permissive licence (MIT, BSD, Apache-2.0, ISC, Zlib,
  CC0, or the SIL Open Font License for fonts). Pin exact versions and commit the lock file.
- **No secrets.** No tokens, keys or passwords in any file, test or picture. Configuration names the environment
  variable that holds a secret (`token_env`, `secret_env`).
- **Made-up data in examples and tests.** Use example.com hosts and made-up people (Alice, Bob, Carol).
- **Content carries its licence.** Art, models, sounds and fonts come with their source and licence. A pack is data
  only: no scripts and no shaders (`packs/README.md`).
- **The spec is the contract.** A change that the server or the app needs in the other one goes through `spec/`
  first, with its schema, an example and its docs.
- **Plain words.** Docs and text in the app use short, plain sentences.

## Connectors

A new tool to read from is a connector plugin: a folder under `server/src/connectors/` with an `index.ts` that
registers its type, its tests and its README ([docs/connectors.md](docs/connectors.md)). It needs no change
elsewhere in the server.

## Licence of contributions

By sending a pull request, you agree that your contribution is licensed under the licence of the folder it changes:
Apache-2.0 for code and docs, and the pack's own licence for pack content.

## Security problems

Never in a public issue or pull request. See [SECURITY.md](SECURITY.md).

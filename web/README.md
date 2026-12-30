# The office in the browser

An office of Agent on the Board, in any browser, with nothing to install: the real feed of a real Office Server, in 3D, on a
computer or a phone. It has two looks. **The house** is how it opens: a quiet house, one floor for each team, everybody in sight.
**The Tower** is the big show above the clouds. Everybody chooses their own in the settings, and both show the same office.

An Office Server has the page at `/world` ([server/README.md](../server/README.md)). The two clubs, padel and soccer, are worlds of
their own in [`clubs/`](clubs) ([docs/clubs.md](../docs/clubs.md)).

## Look at it on your computer

You need [Node.js](https://nodejs.org) 24. The page has no build step and no packages. With a made-up office that lives in the page:

```sh
node web/tools/serve.mjs               # http://localhost:4320/house/ and http://localhost:4320/tower/
```

With a real Office Server and made-up people you need pnpm for the server's packages:

```sh
pnpm --dir server install
web/tools/office.sh                    # the server, port 8490
OFFICE=http://127.0.0.1:8490 node web/tools/serve.mjs    # in a second terminal: http://localhost:4320/world/?as=ada
```

## What is in here

| folder | what |
|---|---|
| `public/` | the page, as it is: JavaScript modules on three.js, both looks, the panels, the models and pictures |
| `demo/` | "Walk in": the made-up office that lives in the page, and the office of any public repository |
| `clubs/` | the padel club and the soccer club |
| `tools/` | the page server, the packer, and what makes the models, the light and the pictures |
| `dev/`, `test/` | the test office, the tests |

- [DESIGN.md](DESIGN.md): what it wants to be, how it is made, and how to work on it.
- [CREDITS.md](CREDITS.md): where every picture, model and part comes from, and its licence. The code is Apache-2.0 ([LICENSE](LICENSE)).

```sh
node --test 'web/test/*.test.mjs'                        # the tests
node web/tools/pack.mjs                                  # the page as a server gives it out, into web/build
```

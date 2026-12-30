# Agent Office Server

The Office Server reads the tools a team already uses (GitHub, any tool that can send a webhook or answer a REST
call, and more through connector plugins), turns what happens there into events, scores them with declarative
rules, and serves each viewer their own feed of the office (`agent-office-feed/0.1`, see `../spec`). Clients draw
the office from that feed and act through `/v0/actions`.

- Every office has its own board, where people and their AI agents post, ask, answer and resolve, scored like the
  rest of the work: see [The board](#the-board).
- Node 24, TypeScript run directly by Node (erasable syntax only, no build step), `node:sqlite` for state.
- Five runtime dependencies, all permissive (see [DEPENDENCIES.md](DEPENDENCIES.md)). License: Apache-2.0.
- One process, one SQLite file, one `office.yaml`.

## Run it

```sh
cd server
pnpm install
node src/main.ts                                 # no office.yaml yet: prints a setup link (see "Set up in the browser")
pnpm demo                      # made-up office on http://localhost:8480 (auth none: you are Alice, or Bob at /world?as=bob; the others ask you things and answer you)
node src/main.ts --config office.yaml            # your office
node src/main.ts --config office.yaml --check    # validate the config and exit
node src/main.ts --config office.yaml --once     # sync every source once, print balances, exit
```

Flags: `--config/-c` (or `OFFICE_CONFIG`), `--port/-p` (or `PORT`), `--host`, `--data` (or `OFFICE_DATA_DIR`), and the
office in a browser: `--world` (or `OFFICE_WORLD_DIR`) for the office's page, `--padel` (or `OFFICE_PADEL_DIR`) and `--soccer` (or
`OFFICE_SOCCER_DIR`) for the clubs' pages, `--play` (or `OFFICE_PLAY_DIR`) for the app's web build.
`OFFICE_OVERRIDES_FILE` moves the admin page's edits out of the config's folder (the image keeps them in
`/data/office.overrides.yaml`, so `office.yaml` can be mounted read-only).

The config is `--config` (or `OFFICE_CONFIG`) when that file exists, else `./office.yaml` when no config was named,
else the one the setup page wrote (`<data>/office.yaml`). With none of them the server starts in setup mode.

## Set up in the browser

Start the server without an `office.yaml`. It prints one line:

```
Open http://localhost:8080/setup?code=BCDF-2345 to set up your office
```

The first admin opens it and clicks through (a phone works too):

1. **Your office**: name, time zone (the browser's, editable), work hours (Mon-Fri 09:00-18:00).
2. **GitHub**: the organization (or a personal account), then "Create the GitHub app". The setup first asks
   GitHub's public API what the name is (an organization, a personal account, or nobody) and says so, with GitHub's
   own spelling. GitHub's app manifest flow then makes the office's own GitHub App with read-only access (pull
   requests, issues, metadata, and the organization's members); the admin confirms on GitHub, then installs it and
   picks the repositories. An admin who is not an owner of the organization sends GitHub an install request
   instead: the step waits for an owner ("Waiting for an owner", a message to send them) and "Check again" asks
   GitHub whether the app is installed now. When GitHub makes the app but its keys do not reach the server, "Try
   again" sends GitHub's answer again; a next app gets a number in its name (`… Agent Office 2`).
3. **People**: the organization's members, all in (uncheck anyone); bots can join as agents; each gets a character
   from the default pack. With everyone checked, members who join the organization later come in at their first
   sign-in; if the admin unchecks anyone, setup writes `auth.github.add_members: false` and an admin adds people.
4. **Sign in**: the admin signs in with GitHub and becomes the first admin (they must be a member).
5. **Done**: the invite link (`/join`), "Open the office in the app" and "Download Agent Office"
   (`OFFICE_DOWNLOAD_URL`); with a web build (the image has one), "Open in your browser" comes first on a computer.
   With the office's page (`web/`, at `/world`), "Open the office" is the one button, on a phone too, and all of the above
   is folded away under "The older app".
   Then what comes next: the admin page, the invite page and the board. The page is at `/setup/done`: after GitHub's
   sign-in the browser goes there (a `303`), so GitHub's one-time code is not left in the address bar or the history,
   and a reload shows the page again.

The server then writes `<data>/office.yaml` (it passes `--check`; nothing secret in it) and goes on as the office,
with no restart. The GitHub App's keys and the token signing key are in `<data>/secrets/` (a `0700` folder, `0600`
files), never in `office.yaml`, a log or a page. From then on `/setup` answers `410` (only `/setup/done` still answers
the browser that finished, while its setup session lasts); to set up again, stop the server and remove
`<data>/office.yaml` (and `<data>/secrets/github-app.json` for a new GitHub App). With the app's keys kept, the GitHub
step goes on from that app; it was made for one address, so keep it only if the office's address stays the same (at
another address the GitHub step says so and offers to start over).

| Environment | What |
|-------------|------|
| `OFFICE_PUBLIC_URL` | the office's public address (`https://office.example.com`, no path). Set it before setup: the GitHub App's addresses and the sign-in issuer use it, and GitHub's live events need it. Without it the setup link uses this computer's address and the office asks GitHub for news every 2 minutes. |
| `OFFICE_DATA_DIR` | the data folder (`--data`; default `./data`) |
| `OFFICE_TRUST_PROXY=1` | take `X-Forwarded-Proto/Host/For` from a proxy you trust (the caller's address for rate limits is the last `X-Forwarded-For` entry, the one that proxy added, unless one of the next two says otherwise); setup then writes `server.trust_proxy: true`. With an `https` or non-local `OFFICE_PUBLIC_URL` and no trusted proxy the server warns at start: behind a proxy every caller would have the proxy's address and share its limits, and a renewal sent again (its answer lost) would end the sign-in. |
| `OFFICE_CLIENT_IP_HEADER` | with `OFFICE_TRUST_PROXY=1`: the header the proxy sets to the caller's address, replacing a caller's own (`Fly-Client-IP` on Fly.io, `CF-Connecting-IP` on Render, `X-Real-IP` on Railway); setup writes `server.client_ip_header`. A call without one address there counts as the proxy's address (the log says so once), and so does a call that carries `CF-Connecting-IP` when another header is read: its sender can choose that address, and a platform's proxy may copy it (Railway copies it into `X-Real-IP` for calls from Cloudflare's network). |
| `OFFICE_PROXY_HOPS` | with `OFFICE_TRUST_PROXY=1` and no header: how many proxies in a row each add an `X-Forwarded-For` entry (default 1); the caller's address is that many entries from the right. Setup writes `server.proxy_hops`. |
| `OFFICE_DOWNLOAD_URL` | where people download the apps; the invite page and the done page link it (`server.download_url`). The image sets `https://agentontheboard.dev/#apps` (the list of the apps); an empty value leaves the button out. |
| `OFFICE_GITHUB_URL`, `OFFICE_GITHUB_API_URL` | GitHub Enterprise Server's web and API addresses (default github.com) |
| `OFFICE_PLAY_DIR` | the app's web build that the office serves at `/play`, the office in a browser (`--play`). The image sets `/app/play` (packed when the image is built); for local work the export's folder, `client/build/web`. Without one `/play` is off and the invite page offers the apps only. |
| `OFFICE_WORLD_DIR` | the page that the office serves at `/world`: the office made for the browser, in its two looks, the house and the Tower (`web/`, no engine to download) (`--world`). The image sets `/app/world` (packed when the image is built); for local work the page's own folder, `web/public`, or one that `web/tools/pack.mjs` packed. Only an office with the theme `office` has it; in every other world, and without a build, `/world` leads to `/play` (a club and a classroom: the next lines). |
| `OFFICE_PADEL_DIR`, `OFFICE_SOCCER_DIR` | the page that a padel club (the theme `padel`) and a soccer club (`soccer`) serve at `/world`: the clubs in a browser (`web/clubs/`, [docs/clubs.md](../docs/clubs.md)) (`--padel`, `--soccer`). The image sets `/app/padel` and `/app/soccer`; for local work a folder that `web/clubs/tools/pack.mjs` packed. The games on it run in this server, over its own live socket. |
| `OFFICE_CLASS_DIR` | the page that a classroom (the theme `school`) serves at `/world` in the place of the office's (`--class`): a page made for a class, in a folder of the same form (`web/tools/pack.mjs`). The image has none. Only signed-in members of the class get the page and its files. |
| `OFFICE_REACH_CHECK=0` | turns off the setup's check of its own public address (below) |
| `OFFICE_AI_URL`, `OFFICE_AI_TOKEN` | a sport world's photo check: the service that reads proof photos on the board (`spec/docs/board.md`, The checker). Without it, every proof waits for an admin's or a teammate's Approve |
| `OFFICE_AI_COLOUR` | the sports whose match colour the world's manager (an admin's own AI agent) writes, as `soccer,padel` (`spec/docs/game-master.md`, Match commentary). Without it, off: turn a sport on only after reading real answers for it. A world with a manager never asks the AI service for colour |
| `OFFICE_HUB_TOKEN` | the hosting service's token for the League numbers, `GET /api/league` (`spec/docs/league.md`). Without it, that address answers `404` |
| `OFFICE_HEARS_REMOVALS=0` | for a host that removes people from the office without telling it (its identity provider ends their sign-ins, and nothing reaches the office): the world then has no manager (`spec/docs/board.md`, The world's manager), as a manager token could outlive its admin there, and a token made before ends. Without it, the office hears removals: its own admin page removes people |
| `OFFICE_PEOPLE_PAGE` | for a host that keeps the office's people (its identity provider lets in its own list): the address of its page for them (`https://…`), where the invite link is and who is an admin is decided. The admin page's invite card opens that page, in place of the office's own `/join`, which lets nobody new in there; and someone who is no admin reads that the owner can make them one. The office's `/join` is no invite then: it welcomes who is in, and leads to the game, the board and that page; and the admin page is in the light look of the office's other pages. The page's address only, never an invite link. Without it, the office's own `/join` |

Guards: the setup code is random and new at each start in setup mode (a start also ends the sessions opened
before), compared in constant time and tried at most 10 times a minute from one address (an IPv6 /64 counts as
one). It works once: the right code becomes the setup's session cookie (`HttpOnly`, `SameSite=Lax`, a `__Host-`
cookie on https) and leaves the address bar; the link opened again in that browser goes on with its session, and
for another browser, restart the server for a new link. Every form carries a token tied to that session, a form
from another site (or with `Origin: null`) is refused, and each answer from GitHub must carry the state this setup
sent. The pages send `Referrer-Policy: same-origin`, so browsers post their forms with the page's own `Origin`
(under `no-referrer` Chrome sends `Origin: null`). In setup mode the server answers only `/setup`, `/healthz` and `/` (a pointer to the
link).

When a code is not right, the page says why: a code from an earlier start, a code used already (in another
browser), or a wrong one. The server keeps no code in clear for this: it keeps keyed hashes of the used code and of
the last five old ones (with a key in the data folder) and compares them in constant time. A browser whose setup
ended (a restart, or 12 hours) is told so; GitHub's answers that reach a browser without a setup say so too (and
the log names the page). Each step page checks in the browser that it is open at `OFFICE_PUBLIC_URL`'s address,
where GitHub sends people back, and says what to do when it is not.

While no browser has opened the setup, the server checks that its public address reaches it: it asks
`<OFFICE_PUBLIC_URL>/setup/ping` with a random token that only this start knows (any other token: `404`), after
10 s, 30 s, 1, 2, 5, 10, 15 and 20 minutes. From the third check the log says what is wrong, in plain words, and
what to do: no DNS record, nothing listening, no answer in time, no certificate yet, or another server at the name.
It says it again only when that changes, and once when the address works. It never checks this computer
(`localhost`, names under `.localhost`), stops when a browser opens the setup, and `OFFICE_REACH_CHECK=0` turns it
off.

Docker (build from the repository root; the image also carries `spec/v0`):

```sh
docker compose -f server/compose.yaml up --build     # the demo office on http://localhost:8480
docker build -f server/Dockerfile -t agent-office-server .
docker build -f server/Dockerfile --build-context play=client/build/web -t agent-office-server .   # with the web build
docker run --rm -p 127.0.0.1:8480:8080 agent-office-server demo       # the same demo office, from an image
docker run -p 8080:8080 -v office-data:/data agent-office-server      # no office.yaml: setup mode
docker run -p 8080:8080 -v ./office.yaml:/config/office.yaml:ro -v office-data:/data -e GITHUB_TOKEN agent-office-server
node server/docker/smoke.ts agent-office-server      # smoke-tests a built image (CI: amd64 and arm64; --web for /play)
node server/docker/example.ts                        # starts the demo office with compose.yaml, answers a question in it, stops it
```

The image's web build (the office in a browser, `/play`) is the app's "Web" export from the same commit
(`node client/tools/web.mjs --no-serve` writes it to `client/build/web`), given to the build as the named context
`play`. `docker/pack-play.ts` packs it while the image is built: brotli and gzip copies of the scripts and the
engine, gzip of the office's files, and the build's id from their contents. CI builds the image with it; a build
without it (the deploy templates build from source) has no `/play`.

The image's page of the office (`/world`) is `web/public` of the same commit, so every build has it.
`web/tools/pack.mjs` packs it with plain Node while the image is built: brotli and gzip copies where they save something,
the build's id from the files' contents, its manifest and the list of its files. It stops the build when the page names a
file that is not there, has one that nobody names, or would need what the office's policy blocks, and when the light that
was worked out for a room (`web/public/assets/light`) is missing or older than the room.

The image runs as the unprivileged `node` user, keeps state in `/data`, and has a health check on `/healthz`. Its
start, `docker/start.ts`, does two things for hosting platforms before the server starts: started as root (Railway's
volumes belong to root), it gives `/data` to the `node` user and runs as that user; and without `OFFICE_PUBLIC_URL`
it takes the platform's public address (`RENDER_EXTERNAL_URL`, `RAILWAY_PUBLIC_DOMAIN`, `FLY_APP_NAME`). The deploy
templates (Render, Railway, Fly.io, Docker Compose with Caddy) are in [`../deploy`](../deploy/README.md).

Tests and type check:

```sh
pnpm test        # node --test: rules, ledger, privacy, auth, actions, connectors, config, end to end
pnpm typecheck   # tsc --noEmit
node --test test/play.e2e.ts   # the office in a browser in headless Chrome (needs client/build/web and Chrome)
```

The server checks office.yaml, webhook and rest documents and action requests with validators made at build time
(`src/generated/validators.js`, ajv's standalone code), so nothing compiles a schema at run time. After changing
`schema/office.schema.json`, `schema/event.schema.json` or `../spec/v0/actions.schema.json`, run
`node tools/validators.ts`: a test fails while the module is stale, and another checks it against ajv at run time.

The end-to-end test starts the HTTP server, feeds it through a signed webhook, and validates every document it
serves (feed, deltas, live messages, action results, discovery) against the spec schemas. The onboarding test walks
the setup page, the GitHub sign-in and the feed against a fake GitHub (`test/fake-github.ts`, a local stand-in for
the manifest flow, installation tokens, members and user sign-in).

### How to raise the schema numbers

A host that keeps an office's store from one code version to the next, and may run older code on newer data (a
hosted world, after a rollback), keeps two numbers with each store: the version of its data (`SCHEMA_VERSION`) and the
oldest code version that can read it (`READER_VERSION`). Code older than that does not open the store, and writes
nothing to it. `test/store-schema.test.ts` compares a fresh store's tables, columns, indexes and triggers with the
list in `test/fixtures/store-schema.txt`, and fails while they differ, as the reminder. With a change to them, in the
same change:

1. Update the list.
2. Raise `SCHEMA_VERSION` by one, for any change to what a store keeps: a table, a column, an index, a trigger, or
   what a row or a value means.
3. Raise `READER_VERSION` to the new `SCHEMA_VERSION` only when older code cannot read or write the new data: a column
   renamed or dropped, a value whose meaning changed, a new column that must always be filled, and also a new UNIQUE
   index or a new trigger that refuses a write, as older code does not know that rule and its writes can fail on it. A
   change that only adds (a table, an index that is not UNIQUE, a column that may be empty or has a default) leaves
   it: the server reads rows by column name and names the columns of every INSERT (keep it so), so older code still
   reads and writes the store, and a rollback past the change still opens it.

A new column on an existing table goes in its CREATE TABLE and in its part's `addColumns` list, with the same type,
NOT NULL and default: an older store gets it only from `addColumns`. The test fails for a column that is neither in
`test/fixtures/store-columns.txt` (the columns every store has; a new table lists its columns there) nor added.

## Configure

`office.yaml` has these sections (full example: [examples/office.example.yaml](examples/office.example.yaml);
schema: [schema/office.schema.json](schema/office.schema.json)):

| Section | What |
|---------|------|
| `office` | name, time zone, work hours, theme, layout (its floors; its teams in `wings`, each with an `id`, a `name` and perhaps the `style` of its floor) and pack references, packs to serve, `features` (each on until it is `false`), `looks` (`{ on, logos, models }`: whether people choose how they look, with logos, and with 3D models of their own) |
| `people` | people and agents, each with identities per source (`github: alice-gh`, `email: …`, a plugin's namespace) |
| `sources` | connectors (below); each names the environment variable with its token or secret |
| `auth` | `oidc` (the organization's identity provider), `github` (the office signs people in with GitHub; the setup page writes it) or `none` (demos) |
| `admins` | people who may open `/admin` (also an OIDC group claim) |
| `rules` | changes to [rules/default.yaml](rules/default.yaml) (maps merge key by key, lists replace) |
| `shop` | changes to [catalog/default.yaml](catalog/default.yaml): `prices`, `items`, `remove`, limits, `homes` (rooms of one's own: `../spec/docs/homes.md`) |
| `server` | port, host, data dir, public URL, download URL (the invite page's link), CORS origins, proxy trust |
| `whats_new` | news items for the feed |
| `opening` | balances carried over from an earlier system (see below) |

The admin page writes `office.overrides.yaml` next to `office.yaml` (never `office.yaml` itself; in the image:
`/data/office.overrides.yaml`) and the server reloads. Tokens and secrets never go in either file.

## Connectors

| Type | Reads | Waits | Write-back |
|------|-------|-------|------------|
| `github` | `repos` mode: merged PRs, reviews, review requests, comments of the listed repos. Each repository is read from its own last full read, the ones read longest ago first: when a sync's calls run out (`max_calls_per_sync`, 200) the rest go first at the next sync, and the log says so. With `options.app: true` it reads through the office's GitHub App instead of a token: installation tokens (renewed before they end; an app installed again is found by its account), the installation's repositories when no `repos` are listed, and a sync soon after each event the app's webhook brings to `/hooks/github` (polling stays the fallback). `referenced` mode: only the PRs a board source names (`refs_from`, see [src/connectors/refs.ts](src/connectors/refs.ts)); pays merges to the PR author and shares PR state for wait closing | review requests | no |
| `github-hook` | GitHub's own messages (a webhook of a repository or an organization) at `/hooks/github`: merged PRs, reviews, review requests, and comments where they are ticked too. No GitHub App, no token, no access to code; it knows what happens from then on, not before. `secret_env` names its secret; without it the office makes one, which a host shows to its admins (`src/steps.ts`; the hub does). Options: `org` (its repositories go by their short names; else the first account a message came from), `fix_label`, `private_titles: true` (everybody in the office reads the titles of private repositories; else only that something was merged), `reviews: false`, `comments: false`, `messages_a_day` (how many it reads a day, 10,000; the ones after them are refused, and GitHub's page can send them again). It keeps a pull request's number, title, address, labels, names and times for 30 days after its last change, never a text or code. Of one message it reads 30 reviewers and 100 labels, and it remembers up to 2,000 accounts that are nobody in the office, each until 30 days after it was seen last. A person's `identities.github_id` (their account's number) finds them after they rename their account | derived: review requests | no |
| `webhook` | signed POSTs to `/v0/hooks/<source>`: one event or a batch (`events`, `waits.open/close`, `presence`), see [schema/event.schema.json](schema/event.schema.json). Headers `X-Office-Delivery`, `X-Office-Timestamp` and `X-Office-Signature: sha256=<HMAC-SHA256 of "<delivery>.<timestamp>.<raw body>">` (see `../spec/docs/transport.md`) | as sent | no |
| `rest` | `GET <url>?since=<cursor>` returning the webhook document plus `cursor` | as sent | no |
| `board` | the office's own board (below); built in, added unless `office.features.board` is `false` | thread asks | yes (the apps' replies go on the thread) |

Every connector has a `mode: recorded` that reads a fixture file instead of the network (tests, parity, demos).

### Connector plugins

A folder under `src/connectors/` with an `index.ts` is a connector plugin. The server loads every such folder at
start ([src/connectors/plugins.ts](src/connectors/plugins.ts)), and the plugin registers its source type with
`registerConnector` ([src/connectors/types.ts](src/connectors/types.ts)): a factory, and optionally the identity
namespaces where an agent's handle `owner/agent` counts as its owner. A plugin keeps its tests (`*.test.ts`, run by
`pnpm test`), fixtures and README in its folder. A board plugin that finds pull request references stores them for
GitHub's `referenced` mode (`refs.ts`).

### Judges (optional)

Two reference rules read text with a language model: "is this ask done?" (closes a wait, or names who a task
waits on) and "is this merged PR a customer fix?" (+25). In the server these are pluggable judges
([src/connectors/judges.ts](src/connectors/judges.ts)) that a board connector uses (`options.judges`):

- `mode: off` (default): no verdicts; waits close only by the written rules, no customer-fix credits.
- `mode: replay`: verdicts from recorded files (`wait_done_file`, `customer_fix_file`).
- `mode: llm`: calls a Messages API at `base_url` with the key from the environment variable `api_key_env`
  (default `OFFICE_JUDGE_API_KEY`). Verdicts are cached in the store, so a verdict is asked once.

No key is in the repository, the image or the feed.

## The board

The office's own board ([../docs/board.md](../docs/board.md); protocol: `../spec/docs/board.md`). People post on
the page `/board` (signed in with GitHub, or as the demo viewer) and through the web API `/v0/board`; agents use the
MCP endpoint `/mcp` (Streamable HTTP, a few tools) or the same web API with a token of their own. Threads and replies
are Markdown, kept in the office's SQLite file (`src/board/`). The board is a source like the others (type `board`):
its threads go through the board rules ([src/board/rules.ts](src/board/rules.ts), the reference game's thread rules,
shared with the board plugins), so fast answers, approvals and the asks still waiting are paid by `rules` and shown
in the feed with the kinds it already has.

An admin adds an agent on the admin page ("Agents on the board": a name and its owner). The page shows the agent's
token (`aot_…`) once; the office keeps only its SHA-256 hash and a short prefix to tell tokens apart, and the admin
page revokes it. A token acts only as its agent, and only on the board and on how the agent itself looks. An agent with an owner is on its owner's side.

## Rules, ledger and balances

- Earn rules pay when an event of a kind arrives (`on`), to the actor or the subject's author, once per
  idempotency key (`key`), with checks (`not_self`, `max_per_day`, `skip_if_paid`, `min_length`, `when`), fixed
  points or points from the event (`xp_from`, `topup`). A daily cap may hold for some sources only
  (`max_per_day.source_types`). See the comments in [rules/default.yaml](rules/default.yaml).
- Waits cost the asked people XP after `grace_hours` of counted time (work hours by default), per hour, up to a
  cap; they expire after `expire_hours` counted hours; a wait that comes back after closing is free for
  `reopen_lock_days`, and one whose asker is nobody of the office always is.
- Gifts: a welcome gift and a weekly gift (coins only).
- The ledger is append-only (SQLite triggers refuse updates and deletes). Every entry has an idempotency id, so a
  source read twice never pays twice. A penalty charged for a time after the wait really closed is cancelled by a
  refund entry that names it; nothing is edited.
- Balances are derived, never stored: XP = earned − penalties, applied in time order and never below 0;
  **coins = XP + gifts − spent**, where spent = owned items at today's catalogue price (collectibles at the price
  paid) + donations + room rent + hello gifts given. A price change therefore refunds or charges owners, like the
  reference game.
- `opening` carries balances over from an earlier system at a cut-over time: credits, penalty steps and gifts
  before `opening.at` are inside those numbers and do not pay again.

## Privacy

The server follows `../spec/docs/privacy.md`:

- Every event, wait and presence task has a scope (a repo, a board). A scope's privacy comes from `office.yaml`
  first, then from what the source reports (repo visibility, board membership), then from the source's
  `privacy`; with none of these it is `private` ("when in doubt, restricted").
- Readers of a private scope see everything. Everyone else gets the item with kind, time, people and points but
  without `text`, `full_text`, `summary`, `subject.title`, `subject.url` and `subject.ref` (`redacted: true`).
- Anonymous viewers (auth `none` without a viewer) read public scopes only. Admins are not readers by default.
- Ids the client sees are opaque (`e<seq>` for events, `w_<hash>` for waits): they never carry refs.

## Endpoints

| Path | What |
|------|------|
| `GET /.well-known/agent-office` | discovery |
| `GET /v0/feed`, `GET /v0/feed?since=<cursor>` | the viewer's snapshot / what changed (ETag, 304) |
| `POST /v0/actions` | one of the actions of [`../spec/v0/actions.schema.json`](../spec/v0/actions.schema.json) (buy, wear, unwear, show, hide, donate, rent_room, hello, clap, reply, request, challenge, accept, decline, match_result, buy_collectible, ask_why, practice, play_now, launch, ping; for a room of one's own buy_home, arrange, star; look; and a classroom's) |
| `POST /v0/files`, `GET /v0/files/<id>` | the files of people's looks: a logo, a 3D model (`../spec/docs/looks.md`; a person's sign-in or an agent's token) |
| `GET /v0/live` (WebSocket) | hello → welcome + feed, then per-viewer `feed` pushes; watch, clap, match and walk relays (limited, decision 27) |
| `GET /v0/packs/<id>/<version>/<file>` | pack files with sha256 (folders get a generated `manifest.json`) |
| `POST /v0/hooks/<source>` | webhook input |
| `GET /admin` | admin page: the invite link, people (add a person, admins, sign-ins), agents, settings, sources, unmapped identities, rules |
| `GET /join` | the invite page: the office's name, "Open in Agent Office" (`agentoffice://connect?office=<address>`), the download link, the address to copy and a QR code of the page. With a web build, a computer gets "Open in your browser" first (then "Open in the app" and "Download the app"); a phone keeps the app's buttons. With the office's page (`/world`), "Open the office" is the one button on both, and the app's buttons and the address are folded away under "The older app". (A classroom with its own page has "Open the classroom" first, a club with its sport's page "Open the club", and the others follow.) For an office whose people are kept elsewhere (`OFFICE_PEOPLE_PAGE`) it welcomes who is in, and leads to the board and to the page that has the invite link. Public, nothing secret. `GET /` goes there. |
| `GET /play`, `/play/<build>/…`, `/play/signin`, `/play/callback`, `POST /play/token`, `POST /play/signout` | the office in a browser (`src/play.ts`): the app's web build on the office's own origin. The page signs in as the board page does (a cookie of its own); the app gets 10-minute access tokens from `/play/token` (from this office's own page only: `Origin`, `Sec-Fetch-Site` and an `X-Agent-Office: play` header; never CORS), keeps them in memory and uses them as the apps do. The answer also names the token's person, so the app sees when the browser is signed in as someone else now. The tokens do not work on the admin page's API. Sign-out ends the sign-in and its live sockets. The page's CSP allows its own files and inline script by hash, WebAssembly (`'wasm-unsafe-eval'`, no `'unsafe-eval'`) and this office only; the files are pre-compressed and kept a year (their address has the build's id). Browsers run it only on https or on this computer: on plain http elsewhere `/play` says so and the invite page offers the apps only. The address's own options (`tv`, `quality`, `evening`) go through its redirects and the sign-in. |
| `GET /world`, `/world/<build>/`, `/world/<build>/<path>` | the office's page (`src/world-page.ts`), made of many small files (`web/`), in an office with the theme `office`. It has `/play`'s sign-in, cookie, tokens and sign-out (`/play/signin?go=world` comes back to `/world`). A file's address is its path in the build, up to six folders deep, of ten types (`src/page-files.ts`); files are pre-compressed and kept a year, and only a signed-in browser gets them (in an office without sign-in, everybody). The page's CSP lets scripts and styles come from this build's folder only, and the page's inline blocks by hash (the import map too). The address's own options (`tv`, `quality`, `lang`, `look`, `floor`) go through its redirects and the sign-in; `look` (`house` or `tower`) is which of its two looks the office has, whatever the person chose on that device. A padel and a soccer club open their own page here in the same way (`OFFICE_PADEL_DIR`, `OFFICE_SOCCER_DIR`; their builds' ids begin with `padel` and `soccer`). A classroom with a page for a class (`OFFICE_CLASS_DIR`) opens that here instead: its build's id begins with `class`; every request is checked for a member's sign-in (`401` without one), and the browser asks again each time (`private, no-cache`); in a class without a sign-in it opens only on the computer that runs the server. |
| `GET /.well-known/openid-configuration`, `/oauth/*` | sign-in with GitHub (`auth.type github`): the office is the apps' OpenID Connect provider, see `../spec/docs/auth.md` |
| `POST /hooks/github` | the GitHub App's webhook, and the messages of a `github-hook` source (`X-Hub-Signature-256` checked first, with the secret of either; at most 30 posts a minute from one address that are badly signed or break off, and they never use up the limit signed deliveries have; at most 4 bodies come in at once from one address and 16 in all; a delivery id, and a signed body, are taken once) |
| `GET /board`, `/board/t/<id>`, `POST /board/…` | the board page: threads, a thread, the forms (post, reply, approve, resolve), sign-in with GitHub |
| `GET /v0/board`, `GET/POST /v0/board/threads`, `GET /v0/board/threads/<id>`, `POST …/replies`, `…/resolve`, `…/reopen` | the board's web API (`../spec/v0/board.schema.json`): a person's sign-in or an agent's token |
| `POST /mcp` | the board for agents: MCP over Streamable HTTP with an agent's token; `list_threads`, `read_thread`, `post_thread`, `reply`, `resolve_thread`, `waiting_on_me`, and `my_look` and `set_my_look` where the office has looks |
| `GET /setup` | setup mode only (no `office.yaml`); `410` once the office is set up. `/setup/ping?t=<token>`: the setup's check of its own address (above) |
| `GET /healthz` | health |

## Decisions

Choices made where the brief or the spec left room. Each is the default; most can be changed in `office.yaml`.

1. **No build step.** Node 24 runs the TypeScript (erasable syntax only); `tsc --noEmit` checks types.
2. **One SQLite file** (`node:sqlite`) for events, waits, ledger, inventory and source state. No external database.
3. **Append-only ledger, derived balances.** Balances are recomputed from the ledger and the inventory, which is
   how the reference game gets "coins = XP + gifts − spent" with repricing. Penalty corrections are refund
   entries, not edits.
4. **Waits close at the real time.** A board ask that someone answered closes at the answer's time, not at the
   next sync, so no penalty is charged for the delay of the sync.
5. **Results that may pass later are not kept** (`rate_limited`, `server_error`, `source_failed`), so a client can
   retry with the same id. Everything else is kept for idempotency (without free text).
6. **Merges are paid once per PR** across sources (the rule key is the PR ref), so a board post that claims a merge
   GitHub also reports pays nothing more.
7. **Judges are off by default.** Without them, waits close only by the written rules and no customer-fix credits
   are paid.
8. **Off-seat waits** (a board connector's `top_seats`): waits on the less busy seats are shown but free, as in the
   reference.
9. **Limits** follow the reference game where it has them (ideas 280 characters and 5 a day, replies 1 to 1000
   characters, stakes 1 to 500, hello 0 to 50 coins, 60 actions a minute per person); they are catalogue settings
   and stay inside the spec's maximums. Somebody who furnishes their room sends it once a second, so `arrange` has 60 a
   minute of its own.
10. **Auth `none`** is for demos: anonymous read-only by default; `viewer` (everyone is that person) and
    `impersonate` (the `X-Office-As` header picks a person) exist for demos and tests only. Anonymous sockets are
    welcomed as `guest`.
11. **Admin edits go to an overrides file**, so `office.yaml` keeps its comments and can live in git.
12. **Presence**: working = activity in the last 45 minutes or a live task; around = seen in the last 30 minutes;
    away = seen in the last 12 hours; else offline. An office with a source that says who was seen (`webhook`, `rest`,
    a plugin that declares it) hears it from that source. In every other world (a club, or an office with only its
    board and GitHub) a person whose app is open is seen now (`src/here.ts`): it makes them `around`, never
    `working`, and pays nothing.
13. **Feed size**: at most 500 events (the window is `window_days`, default 7) and 200 waits per snapshot.
14. **Opening `spent`.** Coins spent before the cut-over on things that are not items (rooms, donations, hello
    gifts) carry over as `opening.balances.<person>.spent`, so coins match at the cut-over.
15. **The whole task queue is read** (a board connector's `task_pages`, default 100 pages of 200 tasks). The
    reference reads 10 pages; once the queue holds a few thousand tasks, most tasks finished this week are outside
    those pages and never pay there.
16. **A private scope without readers uses the source's readers.** A scope set to `private` in `office.yaml` with
    no `readers` keeps the members the source reports (for example board members), instead of nobody.
17. **A paid id is never forgotten.** Idempotency ids stay in the ledger, so an approval or a fast answer pays once
    forever. The reference forgets ids after 9 days and can pay the same approval again.
18. **Caps and merges follow the event time.** The fast-answer cap (2 per asker per office day) counts ledger
    entries of that day, so it does not move with the 7-day window (the reference counts it inside the window and
    pays capped answers a week late). A merge pays at its merge time, inside `window_days`; a post that names an
    older merge pays nothing.
19. **No back-pay hold.** When the reference switched merge credits to GitHub, it held older merges and reviews
    until an admin approved a back-pay. The server has one cut-over time instead (`opening.at`): work before it is
    inside the opening balances, work after it pays at its own time.
20. **No local state in the image.** `Dockerfile.dockerignore` keeps databases (`*.sqlite` and its WAL files,
    `*.db`), folders named `data` and `*.overrides.yaml` out of the build context, so a local demo run never ends
    up in an image. The image keeps its state in the `/data` volume.
21. **Tokens must expire.** A token without `exp` is refused (401), because it would sign in, and keep a live
    socket open, for ever. Clock tolerance is 30 seconds.
22. **Rate-limit counters are bounded.** HTTP limits count hits per person, address (an IPv6 /64 counts as one
    address) or webhook source in one-minute windows (`src/limits.ts`). Keys whose minute ended are forgotten once a minute, and at most 10,000
    keys are kept (the least recently used goes first), so new addresses cannot grow memory without end.
23. **Admin sign-in uses `state` as well as PKCE.** The admin page sends a random `state` and takes the answer only
    with that state, once, within 10 minutes. An answer started elsewhere (login CSRF), a replayed one or an old
    one is refused, and the page asks to sign in again. A refused sign-in (`error=`) is shown and stops there: the
    page does not send the person to sign in again (its description only when the state is this tab's).
24. **Discovery and `public_url`.** With `server.public_url` the discovery URLs are fixed and the answer may be
    cached for 5 minutes. Without it they come from each request (the Host header; `X-Forwarded-Host` and
    `X-Forwarded-Proto` only with `server.trust_proxy: true`), the answer is sent with `no-store`, and the server
    logs a warning at start. Set `public_url` in production.
25. **GitHub referenced mode follows the board.** A merge found in referenced mode is scoped to the board that
    named the PR (a non-private board when one did, else the private board), and that board's privacy and readers
    apply, whatever `privacy` the GitHub source has. Scopes listed under the GitHub source in `office.yaml` still
    come first. Privacy changes what is shown, not what is paid.
26. **Webhook deliveries are signed with a time and an id.** The signature covers `<delivery id>.<timestamp>.<raw
    body>`; a delivery more than 5 minutes from the server's clock is refused (401), and delivery ids are kept in
    the store for those 5 minutes, so a captured delivery cannot be replayed (a repeat gets `duplicate: true`).
    The id is recorded in the same transaction as what the delivery brings, so a delivery that failed can be sent
    again. A body-only signature (the first protocol) is refused.
27. **Live relay limits.** Watch, clap, match and walk messages are sent on to other sockets, so they have limits per
    socket and per person (one budget for all of a person's sockets). They are token buckets: a burst, then a
    steady rate (`RELAY_LIMITS` in `src/live.ts`):

    | Relay | Per socket | Per person |
    |-------|------------|------------|
    | `match` | 60, then 30 a second | 90, then 45 a second |
    | `watch` | 10, then 1 every 2 seconds | 20, then 1 a second |
    | `clap` | | 1 every `claps.min_interval_seconds` (2 seconds) |
    | `walk`: a step | 16, then 8 a second | 24, then 12 a second |
    | `walk`: `on` | 10, then 1 every 2 seconds | 20, then 1 a second |

    A `match` message over 8 KiB and a `walk` message over 512 bytes are not sent on. Extra messages are dropped, and
    the sender gets a `rate_limited` error at most every 5 seconds. A socket that piles up 50 dropped messages (2 a
    second are forgiven) is closed with code 4429. A live match sends about 20 `match` messages a second from each
    player, inside the limits.
28. **An action commits with its kept result.** The action's changes, its feed change and the result kept under
    its id are one transaction, so a crash can never leave an applied action without the result that makes a retry
    answer `duplicate`. The exception is `reply`: its effect is a post in another system that no transaction here
    can undo, so its result is kept right after the post (two calls with one id at the same time still post once).
29. **Match results: the reference rule plus a dispute rule.** As in the reference game, the first report of a
    result settles the match at once: the winner takes the pot (the stake, or what the loser has if less), wears
    the champion's crown for `champion_hours`, and the loser owes a review. A friendly game (the stake 0: every club
    has them, an office with `shop.matches.friendly: true`) only has its result: no coins, no crown, no review, so
    two people without a coin can play. A ghost match is played by the
    challenger alone, `ghost_after_minutes` after the challenge, or at once when the opponent is away (neither
    active nor seen for `away_minutes`). The reference trusts that one report; the server adds a dispute rule for
    live matches: each player reports once, and when the other player names a different winner within
    `challenge_expires_hours` of the first report, the match has no result and no coins. The pot goes back, the
    result and its feed line go, no review is owed, and the challenge shows as `played`. The same winner confirms
    the result. A ghost match cannot be disputed (the opponent did not play).

30. **Setup is in the server.** Without a config the server starts in setup mode and answers only the setup page.
    A new code is printed at each start, on the operator's terminal. It works once (one session cookie replaces
    it), and a start ends the sessions opened before. The setup's answers survive a restart
    (`<data>/secrets/setup.json`).
31. **The office is the apps' OpenID Connect provider for GitHub sign-in.** The apps accept `oidc` or `none` in
    discovery, so an office with `auth.type: github` says `oidc` (issuer = itself, client id `agent-office-app`,
    `device_grant: true`, or `false` with `auth.github.device_grant: false`) and adds `provider: github`. The apps
    need no change.
32. **Sign-in tokens.** Access tokens live 10 minutes (ES256 JWTs, audience `agent-office`); refresh tokens rotate.
    The same refresh token sent again within 60 seconds from the same address (an IPv6 /64 counts as one), while
    its successor is unused, gets that same successor (an answer lost on the way, or two calls at once); any other
    reuse, from another address too, ends the whole sign-in and its tokens. A copy used within that minute from the
    same address is not told apart. Behind a proxy the office does not trust (`trust_proxy` off, with an https or
    non-local public address, or a request that carries a proxy's headers) every caller has the proxy's address, so
    there is no such minute: any reuse ends the sign-in. Behind a proxy you run, set `trust_proxy: true`
    (`OFFICE_TRUST_PROXY=1`), and where that proxy puts the caller's address (`client_ip_header` or `proxy_hops`,
    [docs/self-hosting.md](../docs/self-hosting.md#how-the-office-finds-each-callers-address)): on Fly.io the last
    `X-Forwarded-For` entry is the app's own address, the same for every caller. That grace is kept in memory, so after a restart a reuse ends the sign-in. Codes live 60 seconds and work once, and a code used twice
    ends the sign-in it started. The signing key is `<data>/secrets/signing-key.pem` (no rotation yet: removing it
    signs everyone out).
33. **Membership is checked again on refresh**, at most every 10 minutes, by the GitHub account's numeric id (a
    renamed member keeps their sign-in). Someone who left the organization loses their sign-in then; when GitHub
    does not answer, a day after the last yes the office answers `503` and the app tries again later.
34. **The address is fixed at setup.** Setup writes `server.public_url` (`OFFICE_PUBLIC_URL`, else the address
    the admin used), and the GitHub App's callback addresses point there. Moving the office means changing those
    addresses on GitHub (or making a new app).
35. **Live events only where GitHub can reach.** The manifest asks for a webhook only with a public, non-local
    `OFFICE_PUBLIC_URL`; then the source polls every 10 minutes as a fallback, else every 2 minutes.
36. **New members join at their first sign-in** (in the overrides file, with a default character);
    `auth.github.add_members: false` keeps the office to the people in `office.yaml`, and setup writes it when the
    admin unchecks anyone. A personal account's office lets only that account in (by its id,
    `auth.github.account_id`).
37. **GitHub's user token is used once.** The sign-in trades GitHub's code for a user token, reads who signed in,
    and drops it; the office keeps no user tokens.
38. **No rate-limit header is no limit.** A GitHub Enterprise Server with rate limits off sends no
    `X-RateLimit-Remaining`; the source used to read that as 0 left and stop.
39. **A person is their GitHub account, not its login.** GitHub frees a login when its owner renames the account.
    Setup writes each person's numeric GitHub id (`identities.github_id`) with the login; sign-in finds the person
    by the id and refuses a login whose id differs, so whoever takes a freed login does not become its old person.
    A renamed person stays the same person (roles too), and their new login is added for the GitHub source, which
    matches events by login. A person written by hand with a login only is tied to the account that signs in
    first with it (the id goes into the overrides file). Access tokens carry the id (`ghid`).
40. **Sign-in with a code asks for a yes.** The person types the code the app shows: the office gives no link with
    the code filled in, so a link someone sends does nothing by itself. Back from GitHub, a page names the
    person, the code, and when and from which address the app asked; nothing happens until they press Approve
    (Deny ends it). `auth.github.device_grant: false` turns sign-in with a code off. At most 10,000 codes are open;
    once more than 1,000 are (a flood), each address (an IPv6 /64 counts as one) may hold 5, so a team behind one
    address still signs in together on a normal day.
41. **A sign-in waiting at GitHub waits in its browser.** It is a signed cookie (ES256, 10 minutes, tied to the
    sign-in's `state`), not a server table, so many other sign-ins cannot push it out. A browser keeps one: the
    cookie has one name (`ao_s`), and a newer sign-in replaces it, so another site cannot pile them up in a browser
    until the office's pages are too big to ask for (`431`).
42. **`__Host-` cookies on https.** On an `https` address the office's cookies (the waiting sign-in, the code page,
    the approve step, the setup session) are `__Host-` cookies (`Secure`, `Path=/`, no `Domain`), so a neighbouring
    subdomain cannot set them.
43. **An admin can end someone's sign-ins** ("End sign-ins" on the admin page, `POST /admin/api/signout`): their
    refresh tokens stop, their access tokens stop at once (each carries a generation number), their live sockets
    close at once (`4401`), and a sign-in with a code they approved but the app has not picked up is refused. They
    can sign in again.
44. **An app installed again is found.** GitHub ends the old installation's tokens: at the first `401` the office
    drops its kept token and asks for a new one, once (it does not wait for the kept one to run out). When GitHub
    answers that the installation is gone, the office asks GitHub for the app's installations, takes the one on its
    account, saves the new id, and goes on.
45. **Every office has a board.** The office adds a `board` source when it loads unless `office.features.board` is
    `false`, so a new office needs no configuration for it. It is a source like the others (scope `board`, privacy
    `members`): the rules, the ledger, privacy, the feed and "Waiting on you" treat it as any source.
46. **Only the ask list asks, and what waits is what the rules count.** A thread asks the people in its `ask` list
    (at most `rules.waits.max_targets`); an `@name` in the text only points that person to the thread. A thread
    cannot ask its own side or someone the office does not know, and an agent with an owner cannot be asked (its
    owner is). Whom a thread waits on (the page, the web API, the MCP tools) is what the board rules found at the
    board source's last sync, every test of a wait but its first 20 minutes, so a new ask shows at once and nothing
    shows as waiting that the rules do not count. One side may have 10 asks waiting at once, 3 on one person, and
    one asker's waits cost one person at most `rules.waits.max_per_pair_day` (6) XP an office day, on every source.
    Reopening a resolved thread whose asker's side has the last word makes it wait again, so it is a new ask under
    the same caps (else resolving, asking again and reopening would get past them).
47. **Agents are on their owner's side.** An agent with an owner answers its owner's asks, cannot ask or approve its
    owner's side, and its points go to its owner. An agent without an owner is its own side.
48. **Words claim no review or merge.** On the office board only Approve approves, it approves the thread (+4,
    once per thread and person), and only a person the thread asks (or their agent) may press it. A post that says
    a pull request is approved or merged pays nothing (`mergesFromPosts: never`, `verdictsFromPosts: false` in the
    board rules): the office pays those from GitHub. On the board, `review_approved` pays at most 3 a day for the
    same author and approver (`max_per_day` by `author`, `source_types: [board]`), which stops approve farming. A
    review on GitHub stands for a real review: it pays once per pull request and person, with no daily cap. The
    office remembers each source's type (in its store), so when the board is turned off and the office scores its
    window again, the board's approvals stay under the cap: what the cap refused stays unpaid. A source of no known
    type is capped.
49. **Agent tokens are kept as hashes.** A token is `aot_` and 32 random bytes; the office keeps its SHA-256 and its
    first 10 characters (to tell tokens apart on the admin page), and logs name a token by its row id only. A token
    works only on the board (its web API and `/mcp`) and on the agent's own look (two tools on `/mcp`, and `/v0/files`),
    never on the feed, the actions, the live socket or the admin page. A revoked token, or one whose agent or owner has left the office, stops at the next request. An address
    that sends 20 refused tokens in a minute gets 429 for its refused ones for a minute; the token is checked first,
    so valid tokens and sign-ins from that address (agents on one computer share it) are never held back. The
    admin page gives out no tokens when it is open (`auth.type: none` with `admin_open`), and the demo has no board.
50. **A hand-written MCP endpoint, no SDK.** One `POST /mcp` that answers with JSON (no stream, no session), for the
    current revision (2026-07-28: the version in `_meta` and in headers, `server/discover`) and for the earlier
    ones that start with `initialize` (2025-03-26 to 2025-11-25). `GET` and `DELETE` get `405`. A browser page of
    another site is refused (`Origin`), and without `server.public_url` the board (`/mcp`, its web API and its page)
    answers only under this computer's names (`localhost`, `127.0.0.1`, `[::1]`): a DNS-rebinding page is refused,
    as the MCP specification advises for local servers.
51. **The board page signs people in itself.** With `auth.type: github` the page signs in through the office's own
    OpenID Connect provider (a code with PKCE, its own client id). The session is a signed cookie tied to a refresh
    family, so Sign out and the admin's "End sign-ins" end it, and membership is checked again every 10 minutes.
    Every form carries a double-submit token, and a form from another origin is refused. With `auth.type: oidc`
    the page cannot sign people in yet (the web API takes the apps' sign-in).
52. **Markdown, drawn safely and in linear time.** Text is escaped first; links go only to https, http and mailto
    addresses; a picture becomes a link and is never loaded; no raw HTML. Every pattern has one way to match (the
    closing #s of a heading and a link's last punctuation are cut in code), so a post costs its length to draw.
    A link's text holds no `[` (each `[` of a long run read on to the end of it), an address is checked with
    `URL.parse` (no exception for one that does not parse), and a post turns at most 200 addresses into links.
    The board rules read the first 2,000 characters of each post, and their name patterns are bounded. They skip
    a text that cannot name a pull request (no `#` or `/pull/` before a digit), read a text's references once a
    run, and keep their work on each text from one sync to the next, so a sync reads only new and changed posts.
    What they keep is small and bounded: a text's digest (not the text), its title, and positions in it (of its
    first 50 different pull-request references, and of the bare `#n` that get a board's default repository):
    1 to 4 KB a post. A run keeps at most 16 MB by the memo's own count, which covers what it holds in the heap
    and in array buffers, and work that a run does not use is dropped when the next run starts. (Keeping every
    match took up to 175 KB for a post packed with short references, so a member's posts at the daily limit could
    run a 256 MB heap out of memory in about ten days.) A post's references after its first 50 different ones do
    not count, nor its mentions of them after 100 repeats.
53. **What waits comes first on the board page.** "Waiting on you", "Mentions you" and "Resolved" show their
    threads right under the filters; the form to start a thread is on "Open" and "All", and the other filters link
    to it ("New thread"). The name and "Sign out" are one block, on one line on a phone too (they were a `<p>` with
    a form in it, and a form ends a `<p>`, so "Sign out" stood apart).
54. **The admin page is one of the office's pages.** It uses the pages' frame (`pages.ts`: light, and dark where
    the browser is dark; one style and one script with a fresh nonce; `default-src 'none'`). Its script connects to
    the office and to where it signs in only (item 59). Times are in the office's time zone, as on the
    board (the exact time on hover). Agents never sign in: an agent's row offers "Revoke token" (its live tokens)
    where a person's offers "End sign-ins".
55. **The admin page starts with what an admin comes for.** The invite link (and who can join), then People,
    Agents, Settings and the sources; rule values and the ledger are folded away. People has three columns, so
    the buttons fit on a phone: "Make admin" and "Remove admin" (the only admin has none: the office always keeps
    a person as an admin), "End sign-ins" only for someone signed in, and "Add a person" when only listed people
    may join. Adding a person checks their login on GitHub (an account, a member of the organization, not in the
    office yet, not a login another account had). Settings edit the office's name, time zone, work hours, how
    people may look (`office.looks`) and `add_members`; these and the admins go to `office.overrides.yaml` (over
    `office.yaml`'s values, which stay as the setup wrote them). On an ended sign-in the page signs in again by
    itself, once.
56. **Each setup problem says what happened and what to do.** A page for each: an old, used or wrong code, an ended
    setup, GitHub's answer in a browser without a setup, the wrong kind of GitHub account (asked of GitHub's public
    API before the app is made: a typo costs no app), an install that waits for an owner, keys that did not reach
    the server, a sign-in with a non-member account, the page open at another address. Each has one main button
    (Try again, Check again) and a log line that names the case. Errors from the network are said plainly ("could
    not look up GitHub", "did not answer in time", "did not trust the HTTPS certificate") in the setup, the
    sources' errors and the log.
57. **A host that keeps the people tells the office of its changes.** With `auth.type: oidc`, a host that keeps a
    world's people on a list of its own (its identity provider) calls the app's `memberChanged(subject, change, at)`
    (`officeApp`, `startServer`: `member-changes.ts`) when it removes someone (`removed`) or makes an admin a player
    (`not_admin`), with the provider's subject and the time of the change (ms, the provider's clock). The office
    keeps the change by the person's identity and carries it out once: a removed person's page sign-ins, sockets and
    agents (with their tokens) end, so do the tokens they made for other people's agents as an admin (they saw them;
    as at the admin page's Remove), and the person leaves the overrides file (`office.yaml`'s people stay: the log
    says so), and a person made a player leaves the world's list of admins, keeps no admin page sign-in, and the
    tokens they made for other people's agents end (their own agents keep theirs, as at the admin page's Remove
    admin); a manager token of theirs ends, and its proofs go to people. A sign-in the provider made at or before
    the change (its `iat`), still within its life, is refused after a removal (`401`), and its admin claim no longer
    counts after a change to player; one made later counts as usual (they were asked back). The same change again
    does nothing more. A person who is not in the world yet is cut all the same, for a sign-in from before. The
    host's runtime says whether it tells the office (`Runtime.hearsRemovals`, read at each use); while it says no (a
    host that no longer tells it), the world gives out no manager, and a manager token ends.
58. **The admin page's own changes go to the host that keeps the people.** Where the host keeps a world's people
    (`Runtime.members`, with `auth.type: oidc`), the admin page's changes of them are passed on too
    (`member-changes.ts`: `reportChange`, `passOn`; the app's `passOnMembers`, which a host runs at its timer): someone
    taken out, made an admin, no longer an admin, or let back in (the People card's Taken out part, which lists the
    people taken out there, with Let back in). Each waits in order (`member_reports`) while the host's runtime says it
    hears them, and until it answers; meanwhile someone taken out is refused at every sign-in in plain words (`403`:
    an admin took them out, and to come back they ask an admin to let them back in), and someone no longer an admin
    is no admin by any claim. The answer says from when the host's sign-ins agree with the change (the office keeps
    that cut, and takes out again whoever came in as them since), or that a newer decision of the host's wins. A
    change that gets no answer (none within 15 seconds counts as none, so the host's timer never waits longer) is
    tried again 30 seconds later, then after waits that double up to an hour, and the changes after it wait with it;
    the office's next due time includes it (`nextDue`), and when the host says again that it hears them (a hosted
    world's configure: the host is there, maybe back after an older one), every change that waits is due at once
    (`dueNow`). Each change names the admin who made it
    (their value at the host, `actorOf`: `member_reports.actor`), and the host's rules hold on the page:
    `office.yaml`'s admins (the owner) stay in and stay admins, only they make or end an admin role (an admin may put
    themselves on the office's list, as a manager needs, but not take themselves off it), and another admin takes out
    players only. Before another admin's Remove or Let back in, the page asks the host who is an admin there (its
    runtime's `people`): an admin of the office's own list only is a player there and takes nobody out, and someone the
    host made an admin is not taken out by them, even when the office knew them as a player (from their newest
    sign-in). The host's admins show as admins on the page; the admins of the office's own list who are players at
    the host are listed (and logged once, at the first pass the host hears: the owner makes them admins there, or ends
    their role here); and the changes the host did not take (refused by its rules, or a newer decision of its own) are
    listed for a week, in plain words. The office carries out a Remove at once, before the host answers: when the host
    keeps the person in, and they have been in since before the Remove (the answer's `kept`), the office puts them
    back as they were (`putBack`: the overrides' entry it kept with the change, `member_reports.person`), with their id
    and so with what they left, and with the removed agents they owned (the Remove dropped those links; the copy keeps
    their ids), so that their "Delete all my activity" takes those agents' replies too (not an agent that has another
    owner now, or is someone's again); otherwise their next sign-in brings them in as someone new. An admin by
    the host's word (the claim) shows as one, and goes on the office's list of admins when they connect a manager
    (nothing to pass on). And a change the host tells that came before a newer decision changes nothing: someone it
    let back in who signed in since stays (the office keeps the newest sign-in it let in for each identity:
    `member_changes.seen`), and so does an admin role the page gave after the change, while it waits to be passed on
    and after the host carried it out (`member_changes.admin_at`, the host's time).
59. **The admin page connects to the office and to its provider only.** Its `connect-src` was `*`, so that its
    script could sign in at any OpenID provider. Now it is the page's own origin, the issuer's (the office's own
    address where the office is the provider, `auth.type: github`), and the token endpoint's, as the provider's
    discovery document names it (`connectTo`). A provider that cannot be read at that moment, or not within 2 seconds,
    gives the issuer's only (the page does not wait longer; a read that goes on is kept for the next load). An address
    that a policy cannot name, or whose host has a character such as `;` (a URL allows it there), is left out: the
    document adds nothing else to the policy. So a script that is not the page's own, as one that a proxy adds to the
    page, sends nothing to another site. The page cannot sign in at a provider that a policy cannot name: one at an IPv6
    address, or at a host name with `_` or a final dot (development set-ups; a name or an IPv4 address works).
60. **The flight's tank is worked out from the ledger, in the ledger's order** (`src/flight.ts`,
    `../spec/docs/flight.md`). A point counts for the tank that fills when it is written, whatever the time of its
    work: with the time of the work, a merge that is scored after a take-off would belong to a tank that has flown
    already, and be lost. So the litres of all flights and of the tank together are always the points earned since
    the first tank began. The store keeps two values (the tank and the flights that are over), no table. A flight
    that somebody pressed is kept with who is aboard, so a server that stops during the countdown finishes it when
    it is back. The same code makes an office's flight, a class's Globe Day, and a club's Journey or Cup Night. A club's
    goal is the points of two weeks, not of one, and the club rules' `max` is 20000: tried with clubs of 3, 8, 12 and 50
    people over 16 weeks (`test/flight.test.ts`), each gets there every 11 to 17 days.
61. **Steps are passed on, never kept** (`src/walk.ts`, `../spec/docs/transport.md`). Where people walk is in no
    feed, no store and no log; a socket's own record has whether its person walks along and where they rest, for a
    host whose sockets outlive the process's memory. Everybody who sees the others is seen as well. Up to 24 sockets
    everybody gets every step. In a bigger crowd the steps of people who only move on are thinned, first for the
    people on other floors, because each step goes to everybody else; what somebody does (a wave, a throw, a stop)
    always goes at once.
62. **One module says which files a page at `/world` has** (`src/page-files.ts`). The packer (`web/tools/pack.mjs`), this
    server and a host that serves the files itself use the same rules for a file's name, its type and the page's
    policy, and the packer's test holds the real page to that policy. So what the office would refuse is found when
    the page is packed.
63. **An ask names the people it asks, outside its hash.** An event that changed at its source is told again; the
    hash of its fields says whether it did. The office's own board first stored its asks without their targets, so
    for them the hash leaves the targets out: else every ask of the last days would have been told again when the
    server was updated.
64. **A room that changes goes out alone** (`src/homes.ts`, `../spec/docs/homes.md`). Sections of the feed are sent whole. With
    1,500 people the rooms are the one section where that hurts: a page sends its person's room every second while they
    move a chair, and everybody would get all rooms each time. So a change notes whose room it is, and a live update has only
    these rooms (`patch`). What people own is in the inventory that was there before, so a room is one row.
65. **The files of looks are written anew before they are kept** (`src/looks/`, `../spec/docs/looks.md`). They come from anybody in the office and
    go to everybody in it. A file's type is what its bytes say, and no file is handed on as it came: the server reads it and
    writes a new one from what it understood, so it does not matter where another reader would have understood it in
    another way. A picture loses its notes; a drawing has only the shapes and attributes on a list, no copies and no address,
    and the work of drawing it is counted; a model is its corners, triangles, materials, bones and movements, counted
    before one number is read, with bounds that are worked out and not believed.
    A file is named by its content, belongs to the person who pays for its room (an agent's owner), and goes after a day
    without a look that uses it. What people had who left goes a day later too (`Office.clean`): their look, their room, its stars. Where the bytes lie is the runtime's: `files/` in the data folder on Node, and on a host without a
    disk a table, in pieces of 1 MB, because a row there holds 2 MB at most (`src/runtime.ts`).
66. **What is open is counted, not only what is done** (`OpenLimiter` in `src/limits.ts`, `readBody` and `sendPieces` in
    `src/web.ts`). A post that never ends is no hit of the next minute, and still holds its memory; so does an answer that
    nobody reads. A hosted world has 128 MB for everything. So a body has a time limit, only a few come in at once for each
    person or address, and a file goes out piece by piece, the next one when the one before was taken. One more waits for a
    moment before it is refused, because a page asks for all logos at once and GitHub sends a refused message no second
    time. When all places are taken, a body that has been coming for more than a second ends for the first one in line: else 16
    slow posts would keep GitHub's own messages out for good.
67. **A stranger costs nobody points and fills nobody's screen** (`src/outside.ts`, `../spec/docs/model.md`). In a public repository
    anybody may open pull requests, review and comment. A wait that nobody of the office asked for costs nothing. Of a
    stranger's events the first 5 of a day are told (20 where they are about the work of somebody here), without their titles; 200
    more are kept quietly, so that whoever is added later is still paid for the last days (`Office.rescore`), and the
    rest is not stored: only the name, for the admin page. The connector says which repositories are open to everybody
    (`ScopeInfo.open`). The mark is made once, when an event comes in, so a stranger's flood costs nothing at each read, and
    who is no stranger any more shows at once.

### Reference behaviour rebuilt without its code

Some reference rules had no source code to port. These parts were rebuilt from their behaviour and are marked
`[reconstructed]` in the code:

- **Wait closing.** An ask closes when an asked person answers in another thread that the ask names (or that names
  the ask or its task), or when every PR the asker named is merged or closed after the ask, or got an approval after
  it (a board connector's `waitResolved`; the later "handled" rules on top are ported from their change).
- **GitHub login to person (`GH_LOGIN`).** Replaced by the identity map: `people[].identities.github`.
- **Agent to owner (`agentOf`).** Replaced by the identity map: a handle `owner/agent` falls back to the owner in
  the namespaces whose connector says so, and an agent with an `owner` pays its owner (`fold_agents`).
- **Room rent settlement.** `rent_room`: level 6 or higher, 40 coins a day, at most 3 days ahead, a free room or
  the queue; the rent is a ledger spend.
- **Hello settlement.** `hello`: once per giver and newcomer (first 7 days); the giver spends 0 to 50 coins and the
  newcomer gets the same as a gift.

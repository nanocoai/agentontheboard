# Agent Office Server

The Office Server reads the tools a team already uses (GitHub, any tool that can send a webhook or answer a REST
call, and more through connector plugins), turns what happens there into events, scores them with declarative
rules, and serves each viewer their own feed of the office (`agent-office-feed/0.1`, see `../spec`). Clients draw
the office from that feed and act through `/v0/actions`.

- Node 24, TypeScript run directly by Node (erasable syntax only, no build step), `node:sqlite` for state.
- Five runtime dependencies, all permissive (see [DEPENDENCIES.md](DEPENDENCIES.md)). License: Apache-2.0.
- One process, one SQLite file, one `office.yaml`.

## Run it

```sh
cd server
pnpm install
pnpm demo                      # made-up office on http://localhost:8480 (auth none, demo seeder on)
node src/main.ts --config office.yaml            # your office
node src/main.ts --config office.yaml --check    # validate the config and exit
node src/main.ts --config office.yaml --once     # sync every source once, print balances, exit
```

Flags: `--config/-c` (or `OFFICE_CONFIG`), `--port/-p` (or `PORT`), `--host`, `--data` (or `OFFICE_DATA_DIR`).
`OFFICE_OVERRIDES_FILE` moves the admin page's edits out of the config's folder (the image keeps them in
`/data/office.overrides.yaml`, so `office.yaml` can be mounted read-only).

Docker (build from the repository root; the image also carries `spec/v0`):

```sh
docker compose -f server/compose.yaml up --build     # the demo office on http://localhost:8480
docker build -f server/Dockerfile -t agent-office-server .
docker run -p 8080:8080 -v ./office.yaml:/config/office.yaml:ro -v office-data:/data -e GITHUB_TOKEN agent-office-server
```

The image runs as the unprivileged `node` user, keeps state in `/data`, and has a health check on `/healthz`.

Tests and type check:

```sh
pnpm test        # node --test: rules, ledger, privacy, auth, actions, connectors, config, end to end
pnpm typecheck   # tsc --noEmit
```

The end-to-end test starts the HTTP server, feeds it through a signed webhook, and validates every document it
serves (feed, deltas, live messages, action results, discovery) against the spec schemas.

## Configure

`office.yaml` has these sections (full example: [examples/office.example.yaml](examples/office.example.yaml);
schema: [schema/office.schema.json](schema/office.schema.json)):

| Section | What |
|---------|------|
| `office` | name, time zone, work hours, theme, layout and pack references, packs to serve |
| `people` | people and agents, each with identities per source (`github: alice-gh`, `email: …`, a plugin's namespace) |
| `sources` | connectors (below); each names the environment variable with its token or secret |
| `auth` | `oidc` (production) or `none` (demos) |
| `admins` | people who may open `/admin` (also an OIDC group claim) |
| `rules` | changes to [rules/default.yaml](rules/default.yaml) (maps merge key by key, lists replace) |
| `shop` | changes to [catalog/default.yaml](catalog/default.yaml): `prices`, `items`, `remove`, limits |
| `server` | port, host, data dir, public URL, CORS origins, proxy trust |
| `whats_new` | news items for the feed |
| `opening` | balances carried over from an earlier system (see below) |

The admin page writes `office.overrides.yaml` next to `office.yaml` (never `office.yaml` itself; in the image:
`/data/office.overrides.yaml`) and the server reloads. Tokens and secrets never go in either file.

## Connectors

| Type | Reads | Waits | Write-back |
|------|-------|-------|------------|
| `github` | `repos` mode: merged PRs, reviews, review requests, comments of the listed repos. `referenced` mode: only the PRs a board source names (`refs_from`, see [src/connectors/refs.ts](src/connectors/refs.ts)); pays merges to the PR author and shares PR state for wait closing | review requests | no |
| `webhook` | signed POSTs to `/v0/hooks/<source>`: one event or a batch (`events`, `waits.open/close`, `presence`), see [schema/event.schema.json](schema/event.schema.json). Headers `X-Office-Delivery`, `X-Office-Timestamp` and `X-Office-Signature: sha256=<HMAC-SHA256 of "<delivery>.<timestamp>.<raw body>">` (see `../spec/docs/transport.md`) | as sent | no |
| `rest` | `GET <url>?since=<cursor>` returning the webhook document plus `cursor` | as sent | no |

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

## Rules, ledger and balances

- Earn rules pay when an event of a kind arrives (`on`), to the actor or the subject's author, once per
  idempotency key (`key`), with checks (`not_self`, `max_per_day`, `skip_if_paid`, `min_length`, `when`), fixed
  points or points from the event (`xp_from`, `topup`). See the comments in [rules/default.yaml](rules/default.yaml).
- Waits cost the asked people XP after `grace_hours` of counted time (work hours by default), per hour, up to a
  cap; they expire after `expire_hours` counted hours; a wait that comes back after closing is free for
  `reopen_lock_days`.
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
| `POST /v0/actions` | one of the 17 actions (buy, wear, unwear, show, hide, donate, rent_room, hello, clap, reply, request, challenge, accept, decline, match_result, buy_collectible, ask_why) |
| `GET /v0/live` (WebSocket) | hello → welcome + feed, then per-viewer `feed` pushes; watch, clap, match relays (limited, decision 27) |
| `GET /v0/packs/<id>/<version>/<file>` | pack files with sha256 (folders get a generated `manifest.json`) |
| `POST /v0/hooks/<source>` | webhook input |
| `GET /admin` | admin page: sources, unmapped identities, people, rules |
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
   and stay inside the spec's maximums.
10. **Auth `none`** is for demos: anonymous read-only by default; `viewer` (everyone is that person) and
    `impersonate` (the `X-Office-As` header picks a person) exist for demos and tests only. Anonymous sockets are
    welcomed as `guest`.
11. **Admin edits go to an overrides file**, so `office.yaml` keeps its comments and can live in git.
12. **Presence**: working = activity in the last 45 minutes or a live task; around = seen in the last 30 minutes;
    away = seen in the last 12 hours; else offline.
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
22. **Rate-limit counters are bounded.** HTTP limits count hits per person, address or webhook source in
    one-minute windows (`src/limits.ts`). Keys whose minute ended are forgotten once a minute, and at most 10,000
    keys are kept (the least recently used goes first), so new addresses cannot grow memory without end.
23. **Admin sign-in uses `state` as well as PKCE.** The admin page sends a random `state` and takes the answer only
    with that state, once, within 10 minutes. An answer started elsewhere (login CSRF), a replayed one or an old
    one is refused, and the page asks to sign in again.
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
27. **Live relay limits.** Watch, clap and match messages are sent on to every socket, so they have limits per
    socket and per person (one budget for all of a person's sockets). They are token buckets: a burst, then a
    steady rate (`RELAY_LIMITS` in `src/live.ts`):

    | Relay | Per socket | Per person |
    |-------|------------|------------|
    | `match` | 60, then 30 a second | 90, then 45 a second |
    | `watch` | 10, then 1 every 2 seconds | 20, then 1 a second |
    | `clap` | | 1 every `claps.min_interval_seconds` (2 seconds) |

    A `match` message over 8 KiB is not sent on. Extra messages are dropped, and the sender gets a `rate_limited`
    error at most every 5 seconds. A socket that piles up 50 dropped messages (2 a second are forgiven) is closed
    with code 4429. A live match sends about 20 `match` messages a second from each player, inside the limits.
28. **An action commits with its kept result.** The action's changes, its feed change and the result kept under
    its id are one transaction, so a crash can never leave an applied action without the result that makes a retry
    answer `duplicate`. The exception is `reply`: its effect is a post in another system that no transaction here
    can undo, so its result is kept right after the post (two calls with one id at the same time still post once).
29. **Match results: the reference rule plus a dispute rule.** As in the reference game, the first report of a
    result settles the match at once: the winner takes the pot (the stake, or what the loser has if less), wears
    the champion's crown for `champion_hours`, and the loser owes a review. A ghost match is played by the
    challenger alone, `ghost_after_minutes` after the challenge, or at once when the opponent is away (neither
    active nor seen for `away_minutes`). The reference trusts that one report; the server adds a dispute rule for
    live matches: each player reports once, and when the other player names a different winner within
    `challenge_expires_hours` of the first report, the match has no result and no coins. The pot goes back, the
    result and its feed line go, no review is owed, and the challenge shows as `played`. The same winner confirms
    the result. A ghost match cannot be disputed (the opponent did not play).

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

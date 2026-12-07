# Transport

All endpoints are HTTPS (WSS for the socket). JSON bodies are UTF-8. Every authenticated request carries
`Authorization: Bearer <access token>` (see [auth.md](auth.md)).

| method | path | auth | what |
|---|---|---|---|
| GET | `/.well-known/agent-office` | none | discovery: versions, office name, sign-in settings, endpoint URLs ([schema](../v0/discovery.schema.json)) |
| GET | `/v0/feed` | bearer | the viewer's snapshot ([schema](../v0/feed.schema.json)); supports `ETag` / `If-None-Match` |
| GET | `/v0/feed?since=<cursor>` | bearer | what changed since a cursor: a `feed` message as on the socket (`replace` + `events`), or `304` |
| POST | `/v0/actions` | bearer | one action ([schema](../v0/actions.schema.json)); answer `200` with a result, also for refused actions (`ok: false`) |
| GET | `/v0/live` | token in first message | WebSocket ([schema](../v0/live.schema.json)) |
| GET | `/v0/packs/<id>/<version>/<file>` | bearer, or none for a public pack | content pack downloads; immutable, cache forever ([packs](packs.md)) |
| POST | `/v0/hooks/<source id>` | signed delivery (see [Webhooks](#webhooks)) | events from a tool (server input, not for clients) |

## Snapshots and updates

- A client starts with `GET /v0/feed`, draws it, then opens the socket with the snapshot's `cursor`.
- The server pushes `feed` messages: top-level sections that **replace** the client's copy (presence, scores, …)
  and new **events** to append. Sections are replaced whole; there are no partial patches inside a section.
- If the socket drops, the client reconnects with its last cursor. If the server cannot serve a delta from that
  cursor, it sends a `feed` message with `full`.
- Without a socket (restricted networks), clients poll `GET /v0/feed?since=<cursor>` every 10 to 30 seconds.
- The socket's first message is `hello` with the token, the cursor and whether the app's window is in front
  (`watching`); it must come within 10 seconds. Clients send `ping` every 25 seconds (the server answers `pong`)
  and treat a socket that has been silent for 70 seconds as dead.
- A client sends `{t: "shop", on}` when its person opens or closes the shop, and `{t: "shop", on: true, item}` when
  they try an item on. The server tells everyone about each person's first open, last close and items tried
  (`person`, `on`, `item`, `at`), and the feed's `live.shoppers` lists who has the shop open, so a client that
  connects later knows too. Apps walk that person to the shop booth while it is open and say what they try.
- Close codes: `4401` the sign-in ended or is not valid (clients renew the token and reconnect with their cursor),
  `4403` the person may not read this office any more (clients stop and say so), `4408` no `hello` within 10
  seconds (clients reconnect with their backoff and keep their token: a busy device can answer late), `4429` too
  many messages (clients wait their longest backoff). The server ends a socket within 30 seconds after its token
  expires.
- Reconnects back off: 1, 2, 4, 8, 15, then 30 seconds, each with up to a quarter more at random. After two failed
  tries in a row the apps also poll every 15 seconds until the socket is back.
- On a demo office without sign-in (`auth.type: none`), an anonymous socket gets `welcome` with `person: "guest"`;
  its snapshot has no `viewer` and it cannot act.

## Actions

- The client picks a unique `id` per action (a UUID). Retrying the same `id` never applies the action twice; the
  server answers the first result again with `duplicate: true`. Refusals that may pass later (`rate_limited`,
  `server_error`, `source_failed`) are not kept: a retry with the same `id` is tried again.
- A result's `cursor` names a feed state that already contains the action's effect. Clients may show an
  optimistic change until a feed at or after that cursor arrives.
- Refusals use the error codes in the schema with a plain-language `message`. Clients show the message.

## Limits and errors

- `401` when the token is missing or expired (the client refreshes it and retries once), `403` when the person is
  not a member of this office, `429` with `Retry-After` when rate limited.
- Servers send at most 500 events in a snapshot and keep `waits`, `scores.history` and `whats_new` short (see the
  schema). Clients must cope with empty or missing optional sections.

## Webhooks

A tool that already speaks the office's event format posts one event or a batch to `POST /v0/hooks/<source id>`
(the server's `schema/event.schema.json`). The office and the tool share a secret per source. Every delivery
carries three headers:

| header | value |
|---|---|
| `X-Office-Delivery` | a unique id for this delivery: 1 to 128 characters of `A-Z a-z 0-9 . _ : -` |
| `X-Office-Timestamp` | when the delivery was signed, in Unix seconds |
| `X-Office-Signature` | `sha256=` and the hex HMAC-SHA256, keyed with the secret, of `<delivery>.<timestamp>.<raw body>` |

- The server answers `401` when a header is missing, the signature is wrong, or the timestamp is more than
  5 minutes away from the server's clock (keep the tool's clock in sync).
- The server remembers delivery ids for those 5 minutes. The same id again is answered `200` with
  `duplicate: true` and changes nothing, so a captured delivery cannot be replayed.
- A tool that gets no answer retries with the same delivery id (a fresh timestamp needs a fresh signature). Event
  ids stay the idempotency key for the content: the same event sent twice is stored once.

Example (a shell with `openssl`; the secret comes from the environment, never from a file in the repository):

```sh
body='{"id":"build-42","kind":"task_done","at":"2026-12-02T12:00:00Z","actor":"email:alice@example.com","text":"Build 42 passed"}'
id=$(uuidgen); ts=$(date +%s)
sig=$(printf '%s.%s.%s' "$id" "$ts" "$body" | openssl dgst -sha256 -hmac "$CI_WEBHOOK_SECRET" | sed 's/^.* //')
curl -X POST https://office.example.com/v0/hooks/ci -H 'content-type: application/json' \
  -H "x-office-delivery: $id" -H "x-office-timestamp: $ts" -H "x-office-signature: sha256=$sig" --data "$body"
```

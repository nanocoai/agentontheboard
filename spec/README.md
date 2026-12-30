# Office Feed specification

**Status: v0 draft (0.1).** Breaking changes are still allowed until 1.0.

The Office Feed is the contract between an **Office Server** (reads your team's tools and scores real work) and an
**Office Client** (draws the office: people, agents, seats, rooms, coins). Anyone can build either side against
this spec. The reference server lives in `server/` and the reference client in `client/`.

| file | what |
|---|---|
| [`v0/discovery.schema.json`](v0/discovery.schema.json) | `GET /.well-known/agent-office`: versions, sign-in, endpoints |
| [`v0/feed.schema.json`](v0/feed.schema.json) | the office snapshot a client renders |
| [`v0/actions.schema.json`](v0/actions.schema.json) | write actions (`POST /v0/actions`) and their results |
| [`v0/live.schema.json`](v0/live.schema.json) | WebSocket messages (`/v0/live`): presence, claps, feed updates, live matches, people who play together |
| [`v0/board.schema.json`](v0/board.schema.json) | the office's board (`/v0/board`): threads, replies, asks, and its MCP endpoint for agents |
| [`v0/activity.schema.json`](v0/activity.schema.json) | real activity in a sport world (`/v0/activity`): daily summaries from the phone |
| [`v0/league.schema.json`](v0/league.schema.json) | a world's League numbers for its hosting service (`/api/league`) |
| [`v0/pack.schema.json`](v0/pack.schema.json) | content pack manifest (cast, office layout, shop items) |
| [`v0/examples/`](v0/examples) | valid example documents |
| [`docs/`](docs) | the concepts in prose: model, transport, auth, privacy, scoring vocabulary, [rooms of one's own](docs/homes.md), [looks](docs/looks.md) |

Validate the examples: `cd spec && pnpm install --frozen-lockfile && pnpm validate`.

## The model in one paragraph

An **office** belongs to one organization. It has **people**: humans and the AI **agents** they own. Each person
the office shows has an **avatar** (a character from a content **pack**) and usually a **seat** (a desk slot in the
office layout). **Presence** says who is working, around or away. **Events** are normalized work items from
connectors (a review, a merge, an answered ask). The server scores events into **scores** (XP, coins, level).
**Waits** are open asks waiting on someone. Coins buy items in the **shop** and a **room** of one's own; **collectibles** are one-of-one
cards; **matches** are small games between people (padel). Clients send **actions** (buy, reply, clap, …) and
receive live updates over a WebSocket.

## Rules every implementation follows

1. **Versioning.** Every document carries `spec` (`"agent-office-feed/0.1"`). Minor versions only add optional
   fields. Clients ignore fields they do not know. Servers never remove a field inside a major version.
2. **Times** are ISO-8601 UTC strings with `Z` (`2030-01-01T09:00:00Z`). Durations are seconds. Money-like
   values (coins, XP) are integers.
3. **Ids** are opaque strings, stable over time. Clients never parse them.
4. **Privacy.** The feed is built per viewer. Text, titles and links from a source the viewer cannot read are
   never sent; the item keeps only its kind, time, people and score, with `"redacted": true`. See
   [`docs/privacy.md`](docs/privacy.md).
5. **No secrets.** Connector credentials stay on the server. A feed, pack or client build never holds a token.
6. **Content is data.** Packs hold models, textures, scenes and JSON. Clients must refuse executable content in a
   pack (scripts) and verify each pack's `sha256` from the feed before loading it.

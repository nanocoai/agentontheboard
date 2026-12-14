# Connector plugins

A connector reads one tool and turns what happens there into events. The server ships three: `github`, `webhook`
and `rest` ([server/README.md](../server/README.md#connectors)). A tool they do not cover gets a **connector
plugin**: a folder under `server/src/connectors/` with an `index.ts`. The server loads every such folder when it
starts, so a plugin needs no change anywhere else.

Before you write one, check whether the tool can send a webhook: the `webhook` source takes signed events from any
tool, with no code in the server.

## What a connector does

The interface is in [server/src/connectors/types.ts](../server/src/connectors/types.ts):

- `fetchSince(cursor)` reads what changed since the last call and returns the items and a new cursor (the server
  keeps the cursor between restarts).
- `normalize(item)` turns one item into events: `kind` (one of the feed's kinds, such as `merged`, `approved` or
  `doc_posted`), `at`, `actor` and `targets` as identities (`<namespace>:<name>`), a `subject`, a `scope`.
- Optional: `analyze(now)` when the output depends on many items at once (open waits, presence, fast answers),
  and `write(action)` to send a reply from the office back into the tool.

Connectors never score. The rules engine pays events by the rules in `office.yaml` and `server/rules/default.yaml`.
The identity map turns identities into people: a person lists their name in your namespace under `identities`.

## An example: pages on a wiki

This plugin reads published wiki pages and turns each one into a `doc_posted` event (the default rules pay 10 XP for
a doc of 200 characters or more, once per page). Save it as `server/src/connectors/wiki/index.ts`:

```ts
// wiki connector: pages published on a team wiki become doc_posted events (the rules pay docs of 200+ characters).
// The wiki answers GET <base_url>/api/pages?since=<cursor> with { pages: [...], cursor }.
import { registerConnector, type Connector, type ConnectorContext, type FetchResult } from '../types.ts';
import type { NormalizedEvent } from '../../types.ts';

interface Page { id: string; title: string; author: string; published_at: string; space: string; url: string; length: number }

class WikiConnector implements Connector {
  readonly id: string;
  readonly type = 'wiki';
  private ctx: ConnectorContext;

  constructor(ctx: ConnectorContext) {
    if (!ctx.source.base_url) throw new Error(`source ${ctx.source.id}: wiki needs base_url`);
    this.ctx = ctx;
    this.id = ctx.source.id;
  }

  async fetchSince(cursor: string | null): Promise<FetchResult<Page>> {
    const url = new URL('/api/pages', this.ctx.source.base_url);
    if (cursor) url.searchParams.set('since', cursor);
    const token = this.ctx.token();
    const res = await fetch(url, { headers: token ? { authorization: 'Bearer ' + token } : {}, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`GET /api/pages: HTTP ${res.status}`);
    const body = (await res.json()) as { pages: Page[]; cursor: string | null };
    return { items: body.pages, cursor: body.cursor ?? cursor };
  }

  normalize(item: unknown): NormalizedEvent[] {
    const p = item as Page;
    return [{
      id: 'page:' + p.id, kind: 'doc_posted', at: p.published_at, actor: 'wiki:' + p.author, scope: p.space,
      subject: { kind: 'doc', ref: p.id, title: p.title, url: p.url, author: 'wiki:' + p.author },
      data: { length: p.length },
    }];
  }
}

registerConnector('wiki', (ctx) => new WikiConnector(ctx));
```

Use it in `office.yaml`:

```yaml
people:
  - { id: alice, kind: human, name: Alice Example, identities: { email: alice@example.com, wiki: alice } }
sources:
  - id: wiki
    type: wiki
    base_url: https://wiki.example.com
    token_env: WIKI_TOKEN      # the token comes from this environment variable, never from the file
    privacy: members           # who may read the pages' titles (spec/docs/privacy.md)
    poll_seconds: 300
```

## Test it

Put the tests next to the code (`server/src/connectors/wiki/wiki.test.ts`); `pnpm test` in `server/` runs them with
the rest. The test helpers start an office on a temporary `office.yaml` with made-up people:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { testOffice, BASE_CONFIG } from '../../../test/helpers.ts';

test('a published page pays its author once', async () => {
  const wiki = createServer((req, res) => {
    const since = new URL(req.url!, 'http://x').searchParams.get('since');
    const pages = since ? [] : [{ id: 'p1', title: 'How we cut a release', author: 'alice', published_at: '2026-12-02T10:00:00Z', space: 'eng', url: 'https://wiki.example.com/p1', length: 900 }];
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ pages, cursor: '2026-12-02T10:00:00Z' }));
  });
  await new Promise<void>((r) => wiki.listen(0, '127.0.0.1', () => r()));
  try {
    const people = BASE_CONFIG.people.map((p) => (p.id === 'alice' ? { ...p, identities: { ...p.identities, wiki: 'alice' } } : p));
    const { office } = testOffice({
      people,
      sources: [{ id: 'wiki', type: 'wiki', base_url: `http://127.0.0.1:${(wiki.address() as AddressInfo).port}`, privacy: 'members' }],
    });
    await office.syncAll();
    await office.syncAll();
    assert.equal(office.balances().get('alice')!.xp, 10, 'one doc, paid once');
  } finally {
    wiki.close();
  }
});
```

Give the connector a `mode: recorded` that reads a fixture file instead of the network when its output depends on
time (see the `github` connector): tests and demos then replay the same input.

## Rules for a plugin

- **Tokens come from the environment.** Read them with `ctx.token()` (the variable named in `token_env`), never log
  them, and never put them in events.
- **Keep privacy.** Set `scope` on events (a repository, a space, a channel) and report what the tool knows about
  access in `analyze` (`scopes`): the server shows private items' text only to their readers.
- **Stable ids.** An event's `id` must be the same every time the same thing is read, so it is stored and paid once.
- **Agents.** If agents in the tool are named `<owner>/<agent>`, register the namespace as an agent-handle
  namespace: `registerConnector('wiki', factory, { agentHandleNamespaces: ['wiki'] })`. An agent nobody mapped then
  counts as its owner.
- **Who was seen.** If the tool knows when people were last there, report it in `analyze` (`presence`, with
  `lastSeen`) and declare it: `registerConnector('wiki', factory, { saysWhoWasSeen: true })`. An office with such a
  source takes who is awake from it. In an office without one, a person whose app is open is awake.
- **A README** in the folder: what the plugin reads, its options and an example source.

// The admin page signs in in the browser (authorization code with PKCE). It sends a random `state` and takes the
// answer only with that state, once, within 10 minutes: an answer started elsewhere (login CSRF), a replayed answer
// or an old one is refused. The page script runs here with a made-up browser and identity provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { ADMIN_HTML } from '../src/admin.ts';

const SCRIPT = /<script>([\s\S]*)<\/script>/.exec(ADMIN_HTML)![1];
const ISSUER = 'https://id.example.com';
const T0 = Date.parse('2026-12-02T12:00:00Z');
const tick = () => new Promise((r) => setTimeout(r, 30));

class FakeNode {}
class FakeEl extends FakeNode {
  textContent = '';
  kids: unknown[] = [];
  setAttribute(): void {}
  addEventListener(): void {}
  append(...k: unknown[]): void { this.kids.push(...k); }
  replaceChildren(...k: unknown[]): void { this.kids = k; }
}

/** Opens /admin<search> with the tab's sessionStorage (a Map) at time `now`. */
async function open(search: string, store: Map<string, string>, now: number) {
  const calls: string[] = [];
  const els = new Map<string, FakeEl>();
  const document = {
    getElementById: (id: string) => { if (!els.has(id)) els.set(id, new FakeEl()); return els.get(id)!; },
    createElement: () => new FakeEl(),
    createTextNode: (t: string) => ({ t }),
  };
  const location = { search, origin: 'https://office.example.com', href: 'https://office.example.com/admin' + search };
  const history = { replaceState: (_s: unknown, _t: string, url: string) => { location.search = ''; location.href = location.origin + url; } };
  const sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
  };
  const answer = (v: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => v });
  const fetch = (url: string) => {
    calls.push(String(url));
    if (url === '/.well-known/agent-office') return answer({ auth: { type: 'oidc', issuer: ISSUER, client_id: 'office-admin', scopes: ['openid', 'email'] } });
    if (url === ISSUER + '/.well-known/openid-configuration') return answer({ authorization_endpoint: ISSUER + '/authorize', token_endpoint: ISSUER + '/token' });
    if (url === ISSUER + '/token') return answer({ access_token: 'made-up-access-token' });
    if (url === '/admin/api/state') return answer({ server: { office: 'Test', version: '0', config: 'office.yaml', overrides: 'office.overrides.yaml' }, sources: [], unmapped: [], people: [], rules: {}, ledger: [] });
    return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
  };
  const FakeDate = class extends Date { static now(): number { return now; } };
  new Function('document', 'location', 'history', 'sessionStorage', 'fetch', 'Node', 'crypto', 'Date', SCRIPT)(
    document, location, history, sessionStorage, fetch, FakeNode, webcrypto, FakeDate);
  await tick();
  const shown = els.get('msg')?.kids[0] as FakeEl | undefined;
  return { calls, location, message: shown ? String((shown.kids[0] as { t?: string })?.t ?? '') : '' };
}

test('admin sign-in sends a state and takes the answer only with that state, once', async () => {
  const tab = new Map<string, string>();
  const first = await open('', tab, T0);
  const to = new URL(first.location.href);
  assert.equal(to.origin + to.pathname, ISSUER + '/authorize');
  const state = to.searchParams.get('state') || '';
  assert.ok(state.length >= 20, 'a random state goes with the sign-in');
  assert.equal(to.searchParams.get('code_challenge_method'), 'S256');

  const back = await open(`?code=c1&state=${state}`, tab, T0 + 60_000);
  assert.equal(back.calls.filter((u) => u === ISSUER + '/token').length, 1, 'the matching answer is exchanged for a token');
  assert.equal(tab.get('office-admin-token'), 'made-up-access-token');
  assert.equal(back.location.search, '', 'the code leaves the address bar');
  assert.ok(back.calls.includes('/admin/api/state'));

  // the same answer again (a replay): the state was used
  tab.delete('office-admin-token');
  const again = await open(`?code=c1&state=${state}`, tab, T0 + 61_000);
  assert.equal(again.calls.filter((u) => u === ISSUER + '/token').length, 0, 'a used state is not taken twice');
  assert.match(again.message, /sign in again/i);
  assert.equal(tab.get('office-admin-token'), undefined);
});

test('admin sign-in refuses an answer with another state, without a state, or older than 10 minutes', async () => {
  for (const [what, search, wait] of [
    ['another state (an answer started elsewhere)', '?code=c2&state=not-the-one', 60_000],
    ['no state', '?code=c2', 60_000],
    ['an old answer', 'SAME', 11 * 60_000],
  ] as const) {
    const tab = new Map<string, string>();
    const first = await open('', tab, T0);
    const state = new URL(first.location.href).searchParams.get('state') || '';
    const back = await open(search === 'SAME' ? `?code=c2&state=${state}` : search, tab, T0 + wait);
    assert.equal(back.calls.filter((u) => u === ISSUER + '/token').length, 0, `${what}: no token exchange`);
    assert.equal(tab.get('office-admin-token'), undefined, what);
    assert.match(back.message, /sign in again/i, what);
    assert.equal(back.location.search, '', `${what}: the code leaves the address bar`);
  }
});

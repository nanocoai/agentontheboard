// Discovery URLs. With server.public_url they are fixed and the answer may be cached for 5 minutes. Without it they
// come from each request (Host, or X-Forwarded-Host when trust_proxy is on), so no cache may keep them: a cached
// answer built from someone's forged header would send everyone's live socket, and its token, elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testOffice } from './helpers.ts';
import { startServer } from '../src/http.ts';
import { log } from '../src/log.ts';

async function serve(server: Record<string, unknown>) {
  const t = testOffice({ server: { port: 0, ...server } });
  const lines: string[] = [];
  log.setSink((l) => lines.push(l));
  log.setLevel('warn');
  const srv = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  log.setSink(null);
  log.setLevel('error');
  const get = async (headers: Record<string, string> = {}) => {
    const res = await fetch(srv.url + '/.well-known/agent-office', { headers });
    return { cache: res.headers.get('cache-control'), live: ((await res.json()) as { endpoints: { live: string } }).endpoints.live };
  };
  const warned = lines.some((l) => { const x = JSON.parse(l); return x.level === 'warn' && /public_url/.test(x.msg); });
  return { srv, get, warned, close: async () => { await srv.close(); t.office.close(); } };
}
const forged = { 'x-forwarded-host': 'elsewhere.example.net', 'x-forwarded-proto': 'https' };

test('discovery without public_url: URLs from the Host header, never cached, and a warning at start', async () => {
  const s = await serve({});
  try {
    const d = await s.get(forged);
    assert.equal(d.live, s.srv.url.replace(/^http/, 'ws') + '/v0/live', 'X-Forwarded-Host is not trusted without trust_proxy');
    assert.equal(d.cache, 'no-store');
    assert.equal(s.warned, true, 'the server warns at start that public_url is missing');
  } finally { await s.close(); }
});

test('discovery behind a trusted proxy without public_url: URLs from X-Forwarded-Host, never cached', async () => {
  const s = await serve({ trust_proxy: true });
  try {
    const d = await s.get(forged);
    assert.equal(d.live, 'wss://elsewhere.example.net/v0/live');
    assert.equal(d.cache, 'no-store');
    assert.equal(s.warned, true);
  } finally { await s.close(); }
});

test('discovery with public_url: fixed URLs whatever the headers say, cached for 5 minutes, no warning', async () => {
  const s = await serve({ public_url: 'https://office.example.com/', trust_proxy: true });
  try {
    const d = await s.get(forged);
    assert.equal(d.live, 'wss://office.example.com/v0/live');
    assert.equal(d.cache, 'public, max-age=300');
    assert.equal(s.warned, false);
  } finally { await s.close(); }
});

test('discovery: auth.device_grant (sign-in with a code on phones) only when office.yaml sets it, and valid by the spec', async () => {
  const { discovery } = await import('../src/http.ts');
  const { specErrors } = await import('./helpers.ts');
  const auth = { type: 'oidc', issuer: 'https://login.example.com', client_id: 'office-app' };
  for (const [set, want] of [[undefined, undefined], [true, true], [false, false]] as const) {
    const t = testOffice({ auth: set === undefined ? auth : { ...auth, device_grant: set } });
    try {
      const d = discovery(t.office, 'https://office.example.com') as { auth: Record<string, unknown> };
      assert.equal(d.auth.device_grant, want, `device_grant ${set}`);
      assert.deepEqual(specErrors('discovery', d), []);
    } finally { t.office.close(); }
  }
});

test('discovery: auth.app_redirect (the Android app\'s own return address) only when office.yaml sets it true', async () => {
  const { discovery } = await import('../src/http.ts');
  const { specErrors } = await import('./helpers.ts');
  const auth = { type: 'oidc', issuer: 'https://login.example.com', client_id: 'office-app' };
  for (const [set, want] of [[undefined, undefined], [true, true], [false, undefined]] as const) {
    const t = testOffice({ auth: set === undefined ? auth : { ...auth, app_redirect: set } });
    try {
      const d = discovery(t.office, 'https://office.example.com') as { auth: Record<string, unknown> };
      assert.equal(d.auth.app_redirect, want, `app_redirect ${set}`);
      assert.deepEqual(specErrors('discovery', d), []);
    } finally { t.office.close(); }
  }
});

test('discovery: hub, the first page of the service that hosts the office, and invite, the office\'s own page there at its invite link, only where that service has its people and signs them in', async () => {
  const { discovery } = await import('../src/http.ts');
  const { specErrors } = await import('./helpers.ts');
  const hosted = { type: 'oidc', issuer: 'https://hub.example.com', client_id: 'office-app' };
  const page = 'https://hub.example.com/w/lima';
  for (const [what, auth, people, want] of [
    ['a hosted office', hosted, page, 'https://hub.example.com/'],
    ['no page of its people (a server of its own)', hosted, undefined, undefined],
    ['the page is not known yet', hosted, null, undefined],
    ['its people sign in somewhere else', { ...hosted, issuer: 'https://login.example.com' }, page, undefined],
    ['nobody signs in', { type: 'none' }, page, undefined],
    ['no address', hosted, 'the hub', undefined],
  ] as const) {
    const t = testOffice({ auth });
    try {
      if (people !== undefined) t.office.runtime.peoplePage = () => people;
      const d = discovery(t.office, 'https://office.example.com');
      assert.equal(d.hub, want, what);
      assert.equal(d.invite, want && `${page}#invite`, what);
      assert.deepEqual(specErrors('discovery', d), [], what);
    } finally { t.office.close(); }
  }
});

test('discovery: office.world.theme, the world\'s theme as the feed has it, for an invite\'s card before a sign-in', async () => {
  const { discovery } = await import('../src/http.ts');
  const { specErrors } = await import('./helpers.ts');
  for (const [theme, want] of [
    [undefined, 'office'],
    ['padel', 'padel'],
    ['soccer', 'soccer'],
    [{ kind: 'soccer', accent: '#2e6fd8' }, 'soccer'],
    [{ place: 'lab', seat: 'bench' }, 'office'],
  ] as const) {
    const t = testOffice(theme === undefined ? {} : { office: { theme } });
    try {
      const d = discovery(t.office, 'https://office.example.com') as { office: Record<string, unknown> };
      assert.deepEqual(d.office.world, { theme: want }, JSON.stringify(theme));
      assert.deepEqual(Object.keys(d.office).sort(), ['name', 'world'], 'nothing else of the world or its look');
      assert.deepEqual(specErrors('discovery', d), [], JSON.stringify(theme));
    } finally { t.office.close(); }
  }
});

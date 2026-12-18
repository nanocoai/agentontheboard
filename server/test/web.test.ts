// Small HTTP helpers (web.ts): constant-time compares, cookies (__Host- on https), the caller's address behind a
// proxy and who it counts as for limits (an IPv6 /64), the pages' security headers, forms only; and the data folder
// kept out of git.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { safeEqual, cookies, clientIp, rateKey, hostCookie, pageCsp, connectTo, esc, isLoopbackHost, originOf, readForm, HttpError, sendHtml, redirect, proxiedWithoutTrust, callersApart, deadline, type ProxyTrust } from '../src/web.ts';
import { Readable } from 'node:stream';
import { ROOT } from './helpers.ts';
import { log } from '../src/log.ts';

const req = (headers: Record<string, string>, remote = '10.0.0.9'): IncomingMessage => Object.assign(Readable.from([]), { headers, socket: { remoteAddress: remote } }) as unknown as IncomingMessage;

test('safeEqual: equal or not, whatever the lengths', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual('', ''), true);
  assert.equal(safeEqual('', 'x'), false);
});

test('cookies: the first of a name wins; odd parts are skipped', () => {
  assert.deepEqual(cookies(req({ cookie: 'a=1; b=2=3; a=4; =5; c' })), { a: '1', b: '2=3' });
  assert.deepEqual(cookies(req({})), {});
});

test('the caller\'s address: the socket, or the last hop a trusted proxy added', () => {
  assert.equal(clientIp(req({ 'x-forwarded-for': '1.2.3.4' })), '10.0.0.9', 'not trusted: the socket');
  assert.equal(clientIp(req({ 'x-forwarded-for': '6.6.6.6, 1.2.3.4' }), true), '1.2.3.4', 'a client cannot choose');
  assert.equal(clientIp(req({ 'x-forwarded-for': ' , ' }), true), '10.0.0.9');
  assert.equal(clientIp(req({}), true), '10.0.0.9');
  assert.equal(clientIp(req({ 'x-forwarded-for': '6.6.6.6, not-an-address' }), true), '10.0.0.9', 'an entry that is no address');
});

test('behind each template\'s proxy: a forged X-Forwarded-For never wins, and two callers behind one proxy are two addresses', () => {
  // what each proxy sends the office for a caller at `ip` who wrote X-Forwarded-For entries of its own
  const forged = '6.6.6.6, 7.7.7.7';
  const proxies: Array<[string, ProxyTrust, (ip: string) => Record<string, string>, string]> = [
    // Fly.io: the caller's entries, the caller, then the app's own Fly address last; Fly-Client-IP is the caller
    ['Fly.io', { trust_proxy: true, client_ip_header: 'Fly-Client-IP' }, (ip) => ({ 'x-forwarded-for': `${forged}, ${ip}, 66.241.124.10`, 'fly-client-ip': ip }), '172.16.3.2'],
    // Render: Cloudflare in front sets CF-Connecting-IP and adds the caller; Render's proxy adds Cloudflare's edge
    ['Render', { trust_proxy: true, client_ip_header: 'CF-Connecting-IP' }, (ip) => ({ 'x-forwarded-for': `${forged}, ${ip}, 104.22.17.40`, 'cf-connecting-ip': ip }), '10.21.157.68'],
    // Railway: its edge sets X-Real-IP to the caller
    ['Railway', { trust_proxy: true, client_ip_header: 'X-Real-IP' }, (ip) => ({ 'x-forwarded-for': `${forged}, ${ip}`, 'x-real-ip': ip }), '100.64.0.2'],
    // Caddy (deploy/compose): a caller's own X-Forwarded-For is dropped, the caller's address is the one entry
    ['Caddy', { trust_proxy: true }, (ip) => ({ 'x-forwarded-for': ip }), '172.18.0.3'],
    // a proxy that keeps the caller's entries and adds the caller last (nginx with $proxy_add_x_forwarded_for)
    ['nginx', { trust_proxy: true }, (ip) => ({ 'x-forwarded-for': `${forged}, ${ip}` }), '127.0.0.1'],
    // two proxies of your own (a CDN, then nginx), each adding one entry: the caller is the second from the right
    ['two proxies', { trust_proxy: true, proxy_hops: 2 }, (ip) => ({ 'x-forwarded-for': `${forged}, ${ip}, 198.51.100.20` }), '127.0.0.1'],
  ];
  for (const [name, p, sent, proxy] of proxies) {
    const a = clientIp(req(sent('203.0.113.5'), proxy), p), b = clientIp(req(sent('2001:db8:1::7'), proxy), p);
    assert.deepEqual([a, b], ['203.0.113.5', '2001:db8:1::7'], name);
    assert.notEqual(rateKey(a), rateKey(b), `${name}: two callers, two limits`);
  }
  // the last entry on Fly.io is the app's own address: that reading made every caller one
  assert.equal(clientIp(req({ 'x-forwarded-for': '203.0.113.5, 66.241.124.10' }), true), '66.241.124.10');
  // a header that is missing, or holds a list or no address: the connection's address, never what a caller may write
  const fly: ProxyTrust = { trust_proxy: true, client_ip_header: 'Fly-Client-IP' };
  assert.equal(clientIp(req({ 'x-forwarded-for': '203.0.113.5' }), fly), '10.0.0.9');
  assert.equal(clientIp(req({ 'fly-client-ip': '6.6.6.6, 203.0.113.5' }), fly), '10.0.0.9');
  assert.equal(clientIp(req({ 'fly-client-ip': 'unknown' }), fly), '10.0.0.9');
  assert.equal(clientIp(req({ 'fly-client-ip': ' [2001:db8::1] ' }), fly), '2001:db8::1');
  // without trust_proxy no header counts
  assert.equal(clientIp(req({ 'fly-client-ip': '203.0.113.5' }), { client_ip_header: 'Fly-Client-IP' }), '10.0.0.9');
  // fewer entries than proxy_hops (the caller wrote none, and the call came through fewer proxies): the first
  assert.equal(clientIp(req({ 'x-forwarded-for': '203.0.113.5' }), { trust_proxy: true, proxy_hops: 2 }), '203.0.113.5');
});

test('a call that carries CF-Connecting-IP counts as the proxy\'s address where another header is read (Railway copies it into X-Real-IP, and a Cloudflare Worker can choose it)', () => {
  const railway: ProxyTrust = { trust_proxy: true, client_ip_header: 'X-Real-IP' };
  const said: string[] = [];
  log.setSink((l) => said.push(l));
  try {
    // a Worker calls the app with an address of its choosing in CF-Connecting-IP; Railway's edge copies it into X-Real-IP
    const worker = (chosen: string): IncomingMessage => req({ 'cf-connecting-ip': chosen, 'x-real-ip': chosen, 'x-forwarded-for': chosen }, '100.64.0.2');
    const seen = ['203.0.113.5', '198.51.100.7', '2001:db8:1::7'].map((a) => clientIp(worker(a), railway));
    assert.deepEqual(seen, ['100.64.0.2', '100.64.0.2', '100.64.0.2'], 'never the chosen address: the edge\'s connection');
    assert.equal(new Set(seen.map(rateKey)).size, 1, 'one caller: no new caller on each call, and no one else\'s limit used up');
    assert.equal(said.filter((l) => l.includes('CF-Connecting-IP, which its sender can choose')).length, 1, 'said once');
    // an ordinary call on Railway (no CF-Connecting-IP): the caller's own address
    assert.equal(clientIp(req({ 'x-real-ip': '203.0.113.5', 'x-forwarded-for': '203.0.113.5' }, '100.64.0.2'), railway), '203.0.113.5');
    // on Fly.io too, in case its proxy copies the header
    assert.equal(clientIp(req({ 'cf-connecting-ip': '203.0.113.5', 'fly-client-ip': '203.0.113.5' }, '172.16.3.2'), { trust_proxy: true, client_ip_header: 'Fly-Client-IP' }), '172.16.3.2');
    // where CF-Connecting-IP is the header that is read (Render: Cloudflare is in front of every service, and a Worker
    // that calls another Cloudflare site gets one fixed address there), it is the caller's address
    assert.equal(clientIp(req({ 'cf-connecting-ip': '203.0.113.5' }, '10.21.157.68'), { trust_proxy: true, client_ip_header: 'cf-connecting-ip' }), '203.0.113.5');
    // the X-Forwarded-For way (Caddy) never reads it
    assert.equal(clientIp(req({ 'cf-connecting-ip': '6.6.6.6', 'x-forwarded-for': '203.0.113.5' }, '172.18.0.3'), { trust_proxy: true }), '203.0.113.5');
  } finally { log.setSink(null); }
});

test('the pages\' policy: nothing from elsewhere, scripts and styles by nonce, forms to here (and GitHub)', () => {
  const csp = pageCsp('N', { formAction: ['https://github.com'], img: ['https:'] });
  assert.equal(csp, "default-src 'none'; style-src 'nonce-N'; script-src 'nonce-N'; img-src 'self' data: https:; form-action 'self' https://github.com; frame-ancestors 'none'; base-uri 'none'");
  assert.equal(pageCsp('N'), "default-src 'none'; style-src 'nonce-N'; script-src 'nonce-N'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
});

test('a page\'s connect-src: its own origin, then each origin once; none that a policy cannot name or that would add to it', () => {
  assert.deepEqual(connectTo([]), ["'self'"]);
  assert.deepEqual(connectTo(['https://id.example.test/', 'https://ID.example.test/oauth/token', undefined, null, '', 'https://tokens.example.test:8443/token']),
    ["'self'", 'https://id.example.test', 'https://tokens.example.test:8443']);
  // a URL's host may hold ; and , (a policy reads them as its own): an address from a provider's discovery document must
  // not add a directive; and other schemes, an IPv6 address (a policy has no way to name it) and no address at all
  for (const u of ['https://a;b.example.test', 'https://a,b.example.test', 'https://a.example.test; script-src *', 'javascript:alert(1)',
    'data:text/plain,x', 'ftp://files.example.test', 'http://[::1]:5556/token', 'not a url']) assert.deepEqual(connectTo([u]), ["'self'"], u);
  assert.match(pageCsp('N', { connect: connectTo(['https://id.example.test']) }), /; connect-src 'self' https:\/\/id\.example\.test; form-action/);
});

test('pages and redirects ask for Referrer-Policy: same-origin (with no-referrer Chrome posts the pages\' forms with Origin: null)', () => {
  const sent: Array<Record<string, string>> = [];
  const res = { writeHead: (_status: number, h: Record<string, string>) => { sent.push(h); }, end: () => {} } as unknown as ServerResponse;
  sendHtml(res, 200, '<p>x</p>', pageCsp('N'));
  redirect(res, '/setup');
  assert.deepEqual(sent.map((h) => h['referrer-policy']), ['same-origin', 'same-origin']);
});

test('escaping, addresses on this computer, origins', () => {
  assert.equal(esc(`<a href="x" title='y'>&</a>`), '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  assert.equal(esc(null), '');
  for (const h of ['localhost', '127.0.0.1', '127.8.9.1', '::1', '[::1]', 'LOCALHOST']) assert.equal(isLoopbackHost(h), true, h);
  for (const h of ['office.example.test', '10.0.0.1', '127.0.0.1.example.test', '::2', '']) assert.equal(isLoopbackHost(h), false, h);
  // the names under localhost are this computer too (RFC 6761), as a hosting service's worlds are in development
  for (const h of ['alpha.localhost', 'app.hub.localhost', 'Beta.Localhost', 'alpha.localhost.']) assert.equal(isLoopbackHost(h), true, h);
  for (const h of ['localhost.example.test', 'evil-localhost', 'alpha.localhost.example.test', '.localhost', 'a..localhost', 'a_b.localhost']) assert.equal(isLoopbackHost(h), false, h);
  assert.equal(originOf('https://office.example.test/x?y'), 'https://office.example.test');
  assert.equal(originOf('not a url'), '');
});

test('forms only, and not too big', async () => {
  const form = (type: string, body: string): IncomingMessage => Object.assign(Readable.from([Buffer.from(body)]), { headers: { 'content-type': type }, socket: {} }) as unknown as IncomingMessage;
  assert.equal((await readForm(form('application/x-www-form-urlencoded; charset=utf-8', 'a=1&b=2'))).get('b'), '2');
  await assert.rejects(readForm(form('application/json', '{"a":1}')), (e: unknown) => e instanceof HttpError && e.status === 415);
  await assert.rejects(readForm(form('multipart/form-data; boundary=x', '')), (e: unknown) => e instanceof HttpError && e.status === 415);
  await assert.rejects(readForm(form('application/x-www-form-urlencoded', 'a='.padEnd(5000, 'x')), 4096), (e: unknown) => e instanceof HttpError && e.status === 413);
});

test('who a caller counts as: an IPv4 address, or an IPv6 address by its /64', () => {
  assert.equal(rateKey('203.0.113.9'), '203.0.113.9');
  assert.equal(rateKey('::ffff:203.0.113.9'), '203.0.113.9', 'IPv4 written as IPv6');
  for (const a of ['2001:db8:1:2::1', '2001:db8:1:2::ffff', '2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd', '2001:DB8:1:2:0:0:0:9', '[2001:db8:1:2::7]', '2001:db8:1:2::7%en0']) {
    assert.equal(rateKey(a), '2001:db8:1:2::/64', a);
  }
  assert.notEqual(rateKey('2001:db8:1:3::1'), rateKey('2001:db8:1:2::1'), 'the next /64 is another caller');
  assert.equal(rateKey('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(rateKey('::1'), '0:0:0:0::/64');
  assert.equal(rateKey('unknown'), 'unknown');
});

test('cookies over https get the __Host- prefix (Secure, Path=/), so a sibling subdomain cannot set them', () => {
  assert.deepEqual(hostCookie('https://office.example.test', 'ao_csrf', '/oauth/device'), { name: '__Host-ao_csrf', path: '/', secure: true });
  assert.deepEqual(hostCookie('http://localhost:8080', 'ao_csrf', '/oauth/device'), { name: 'ao_csrf', path: '/oauth/device', secure: false });
});

test('the server\'s data folder (its keys) is kept out of git', () => {
  const ignore = readFileSync(join(ROOT, '..', '.gitignore'), 'utf8').split('\n').map((l) => l.trim());
  // this repository's line, or the public mirror's wider one (server/**/data/ covers server/data/ too)
  assert.ok(ignore.includes('server/data/') || ignore.includes('server/**/data/'));
});

test('a public address that is https or not on this computer, without trust_proxy, is warned about', () => {
  assert.equal(proxiedWithoutTrust('https://office.example.test', false), true);
  assert.equal(proxiedWithoutTrust('http://office.example.test', false), true);
  assert.equal(proxiedWithoutTrust('http://localhost:8080', false), false);
  assert.equal(proxiedWithoutTrust('http://127.0.0.1:8080', false), false);
  assert.equal(proxiedWithoutTrust('https://office.example.test', true), false);
});

test('callers can be told apart by address unless the office is behind a proxy it does not trust', () => {
  const local = 'http://127.0.0.1:8080';
  assert.equal(callersApart(req({}), local, false), true, 'straight to the office');
  for (const h of ['x-forwarded-for', 'forwarded', 'x-forwarded-proto', 'x-real-ip', 'via']) assert.equal(callersApart(req({ [h]: 'x' }), local, false), false, h);
  assert.equal(callersApart(req({}), 'https://office.example.test', false), false, 'https: TLS ends at a proxy, which may add no headers');
  assert.equal(callersApart(req({}), undefined, false), true, 'no public address, no proxy headers');
  assert.equal(callersApart(req({ 'x-forwarded-for': '198.51.100.7' }), 'https://office.example.test', true), true, 'trust_proxy: the forwarded address');
});

test('deadline: the signal aborts with a TimeoutError once the time is up; done() before that clears its timer, and it never aborts', async () => {
  const late = deadline(20);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(late.signal.aborted, true);
  assert.equal((late.signal.reason as Error).name, 'TimeoutError');
  late.done();
  const early = deadline(20);
  early.done();
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(early.signal.aborted, false);
});

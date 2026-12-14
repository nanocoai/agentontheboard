// The server's own pages (pages.ts): the invite page, the sign-in-with-a-code page and messages. Escaped, nothing
// loaded from elsewhere, scripts only with the response's nonce, the app's deep link and the QR code of /join.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { joinPage, devicePage, deviceDonePage, messagePage, appLink, shell } from '../src/pages.ts';
import { qrSvg } from '../src/qr.ts';
import { pageCsp } from '../src/web.ts';

/** No resource from another place: no external src/href for scripts, styles, fonts or frames (the tab's icon is inside
 *  the page); inline code only with the nonce. */
function selfContained(html: string, nonce: string): void {
  // the same referrer policy as the header: no-referrer would make Chrome post the page's forms with Origin: null
  assert.ok(html.includes('<meta name="referrer" content="same-origin">'), 'referrer policy');
  assert.doesNotMatch(html, /<link\b(?! rel="icon" href="data:)|@import|<iframe|<object|<embed|url\(/i);
  assert.doesNotMatch(html, /<(script|img|audio|video|source)\b[^>]*\ssrc="(https?:)?\/\//i);
  for (const m of html.matchAll(/<(script|style)\b([^>]*)>/g)) assert.ok(m[2].includes(`nonce="${nonce}"`), `${m[1]} without the nonce`);
  assert.doesNotMatch(html, /\son[a-z]+="/i, 'no inline event handlers');
}

test('the invite page: name, the app\'s link, the address to copy, the QR code of /join', () => {
  const base = 'https://office.example.test';
  const html = joinPage({ nonce: 'n1', office: 'Northwind Studio', base, download: 'https://downloads.example.com/agent-office' });
  selfContained(html, 'n1');
  assert.match(html, /<h1><bdi>Northwind Studio<\/bdi><\/h1>/);
  assert.ok(html.includes(`href="agentoffice://connect?office=${encodeURIComponent(base)}"`));
  assert.equal(appLink(base), 'agentoffice://connect?office=https%3A%2F%2Foffice.example.test');
  assert.ok(html.includes('href="https://downloads.example.com/agent-office"'));
  assert.ok(html.includes(`value="${base}"`), 'the address to copy');
  assert.ok(html.includes(qrSvg(`${base}/join`, `QR code of ${base}/join`)!), 'the QR code of /join');
  assert.doesNotMatch(html, /secret|token|code=/i);
  // no download link: no button
  const bare = joinPage({ nonce: 'n1', office: 'Northwind Studio', base });
  assert.doesNotMatch(bare, /Download/);
  assert.doesNotMatch(joinPage({ nonce: 'n1', office: 'x', base, download: '' }), /Download/);
});

test('the invite page escapes what it shows', () => {
  const html = joinPage({ nonce: 'n2', office: '<img src=x onerror=alert(1)>"\'&', base: 'https://office.example.test/"><script>alert(1)</script>', download: 'javascript:alert(1)"' });
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;'));
  // the deep link carries the address percent-encoded
  assert.ok(html.includes(`agentoffice://connect?office=${encodeURIComponent('https://office.example.test/"><script>alert(1)</script>')}`));
  // only http(s) download links are shown
  assert.doesNotMatch(html, /href="javascript:/i);
  selfContained(html, 'n2');
});

test('the page at a hosted world\'s own address: a welcome and where to go, no invitation; its page at the hub has the invite link', () => {
  const base = 'https://padel-pals.example.test', home = 'https://app.example.test/w/padel-pals';
  const club = joinPage({ nonce: 'n7', office: 'Padel Pals', base, theme: 'padel', play: '/play/signin', home });
  selfContained(club, 'n7');
  assert.match(club, /<title>\u2068Padel Pals\u2069<\/title>/);
  assert.match(club, /<p class="eyebrow">Welcome to<\/p>\n<h1><bdi>Padel Pals<\/bdi><\/h1>\n<p class="lead">Your padel club: /);
  assert.doesNotMatch(club, /invited to|Join |Office address|Your team/, 'an invitation, or an office\'s words');
  // where to go: the game, the board, and the people's page
  assert.match(club, /href="\/play\/signin">Open in your browser<\/a>/);
  assert.match(club, /<a class="button" href="\/board">Open the board<\/a>\n<a class="button" href="https:\/\/app\.example\.test\/w\/padel-pals">People and the invite link<\/a>/);
  assert.match(club, /Not in it yet\? Ask someone in it for the invite link\./);
  assert.match(club, /<label for="addr">Club address<span class="hint">For the app: paste it into the app's first screen and press Connect\.<\/span>/);
  // a full one says so to who is not in it, and nothing is wrong for who is
  const full = joinPage({ nonce: 'n7', office: 'Padel Pals', base, theme: 'padel', home, full: 'This world is full: 12 of 12 players. Ask an admin to make room.' });
  assert.match(full, /<p class="muted">Not in it yet\? This world is full: 12 of 12 players\. Ask an admin to make room\.<\/p>/);
  assert.doesNotMatch(full, /class="note bad"|Ask someone in it/);
  // a hosted office: the product's name above, an office's words
  const office = joinPage({ nonce: 'n7', office: 'Northwind Studio', base, theme: 'office', home });
  assert.match(office, /<p class="brand">Agent Office<\/p>\n<p class="eyebrow">Welcome to<\/p>/);
  assert.match(office, /Your team(&#39;|')s office: a fast answer on its board, and an approval you are asked for, earn points\./);
  assert.match(office, /Office address/);
  // an office that keeps its own people: its invite, as it was
  for (const none of [undefined, null, '', 'javascript:alert(1)']) {
    const invite = joinPage({ nonce: 'n7', office: 'Northwind Studio', base, home: none });
    assert.match(invite, /<title>Join \u2068Northwind Studio\u2069<\/title>/);
    assert.match(invite, /<p class="eyebrow">You are invited to<\/p>/);
    assert.doesNotMatch(invite, /Welcome to|Not in it yet|href="\/board"|javascript:/);
  }
});

test('the code page, the done page and messages', () => {
  const d = devicePage({ nonce: 'n3', office: 'Harbor <Lab>', code: 'BCDF-GHJK', csrf: 'c"sr<f', error: 'Bad <code>' });
  selfContained(d, 'n3');
  assert.ok(d.includes('Harbor &lt;Lab&gt;'));
  assert.ok(d.includes('value="BCDF-GHJK"'));
  assert.ok(d.includes('value="c&quot;sr&lt;f"'));
  assert.ok(d.includes('Bad &lt;code&gt;'));
  assert.match(d, /<form method="post" action="\/oauth\/device"/);
  const ok = deviceDonePage({ nonce: 'n4', ok: true, text: 'Go back <now>' });
  selfContained(ok, 'n4');
  assert.ok(ok.includes('Go back &lt;now&gt;'));
  const m = messagePage({ nonce: 'n5', title: 'T <1>', text: 'x', links: [['Invite page', '/join'], ['Bad', 'javascript:alert(1)']] });
  selfContained(m, 'n5');
  assert.ok(m.includes('href="/join"'));
  assert.doesNotMatch(m, /href="javascript:/i);
  const s = shell({ title: 'A', nonce: 'n6', body: '<p>x</p>', script: 'void 0' });
  assert.match(s, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(s, /<script nonce="n6">void 0<\/script>/);
  // the tab's icon is the app's, inside the page (the page's policy lets pictures in that are)
  const icon = decodeURIComponent(s.match(/<link rel="icon" href="data:image\/svg\+xml,([^"]+)" type="image\/svg\+xml">/)![1]);
  const shapes = (svg: string): string[] => svg.match(/<(?:rect|path|circle)[^>]*>/g) || [];
  assert.deepEqual(shapes(icon), shapes(readFileSync(new URL('../../client/app/icon.svg', import.meta.url), 'utf8')));
  assert.match(pageCsp('n6'), /img-src 'self' data:/);
});

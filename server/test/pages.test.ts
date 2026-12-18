// The server's own pages (pages.ts): the invite page, the sign-in-with-a-code page and messages. Escaped, nothing
// loaded from elsewhere, scripts only with the response's nonce, the app's deep link and the QR code of /join.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { joinPage, devicePage, deviceDonePage, messagePage, appLink, shell, IOS_SCRIPT } from '../src/pages.ts';
import { asksHomeIcon, homeIcon, HOME_ICON_PATH } from '../src/brand.ts';
import { qrSvg } from '../src/qr.ts';
import { pageCsp } from '../src/web.ts';

/** No resource from another place: no external src/href for scripts, styles, fonts or frames (the tab's icon is inside
 *  the page, the home screen's comes from the page's own address); inline code only with the nonce. */
function selfContained(html: string, nonce: string): void {
  // the same referrer policy as the header: no-referrer would make Chrome post the page's forms with Origin: null
  assert.ok(html.includes('<meta name="referrer" content="same-origin">'), 'referrer policy');
  assert.doesNotMatch(html, /<link\b(?! rel="icon" href="data:)(?! rel="apple-touch-icon" href="\/apple-touch-icon\.png">)|@import|<iframe|<object|<embed|url\(/i);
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
  // on a phone's home screen: the app's icon, and the office's name under it (not the title's "Join …")
  assert.ok(html.includes('<link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="apple-mobile-web-app-title" content="Northwind Studio">'));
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
  // an iPhone or an iPad, which has no app (the page's own script marks it, as a cache keeps one page for all): the
  // board first, how to keep it at hand, and none of the apps' buttons, the address or its QR code
  assert.ok(club.includes(`<div class="ios-only"><div class="stack"><a class="button primary big" href="/board">Open the board</a>
<a class="button" href="${home}">People and the invite link</a></div>
<p class="muted">There is no iPhone or iPad app yet: your club is on its board page. To keep the board at hand: open it, then choose Add to Home Screen in Safari's Share menu.</p></div>
<div class="no-ios"><div class="stack on-computer">`), club);
  assert.match(club, /<div class="card no-ios">\n<label for="addr">/);
  assert.match(club, /<figure class="qr no-ios">/);
  assert.ok(club.includes(`<script nonce="n7">${IOS_SCRIPT}\n`));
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
    assert.doesNotMatch(invite, /Welcome to|Not in it yet|href="\/board"|javascript:|class="[^"]*\b(ios-only|no-ios)\b/);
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
  // a phone's home screen: the app's icon from the page's own address; the name under it only when the page gives one
  assert.ok(s.includes('<link rel="apple-touch-icon" href="/apple-touch-icon.png"><style'));
  const named = shell({ title: 'Lake Rovers · Board', nonce: 'n6', body: '', home: 'Lake <Rovers>\u202e\n"' });
  assert.ok(named.includes('<meta name="apple-mobile-web-app-title" content="Lake &lt;Rovers&gt; &quot;">'), named.slice(0, 900));
});

test('the home screen\'s icon: the app\'s, as the 180x180 picture an iPhone takes, the same file as the site\'s', () => {
  const png = homeIcon();
  assert.ok(png.equals(readFileSync(new URL('../../site/src/apple-touch-icon.png', import.meta.url))), 'site/src/apple-touch-icon.png');
  // its colours where client/app/icon.svg has them (128 there, 180 here): the ground, the face, an eye
  const { width, height, at } = rgbPng(png);
  assert.deepEqual([width, height], [180, 180]);
  const svg = readFileSync(new URL('../../client/app/icon.svg', import.meta.url), 'utf8');
  const fill = (shape: RegExp): string => svg.match(shape)![1].toLowerCase();
  const k = 180 / 128;
  assert.equal(at(2, 2), fill(/<rect[^>]*fill="(#[0-9a-fA-F]{6})"/));
  assert.equal(at(64 * k, 64 * k), fill(/<path d="M64 14[^>]*fill="(#[0-9a-fA-F]{6})"/));
  assert.equal(at(50 * k, 62 * k), fill(/<circle cx="50" cy="62"[^>]*fill="(#[0-9a-fA-F]{6})"/));
  // asked for at its address, or at the older name a phone tries when a page names none; only to be read
  assert.equal(HOME_ICON_PATH, '/apple-touch-icon.png');
  for (const [path, method, yes] of [['/apple-touch-icon.png', 'GET', true], ['/apple-touch-icon.png', 'HEAD', true], ['/apple-touch-icon-precomposed.png', 'GET', true],
    ['/apple-touch-icon.png', 'POST', false], ['/apple-touch-icon-120x120.png', 'GET', false], ['/board/apple-touch-icon.png', 'GET', false]] as const) assert.equal(asksHomeIcon(path, method), yes, `${method} ${path}`);
});

/** An 8-bit RGB PNG's size and its colour at a place ("#rrggbb"), read with its filters undone. */
function rgbPng(png: Buffer): { width: number; height: number; at(x: number, y: number): string } {
  const chunks: Buffer[] = [];
  let width = 0, height = 0;
  for (let i = 8; i < png.length;) {
    const n = png.readUInt32BE(i), type = png.toString('latin1', i + 4, i + 8), data = png.subarray(i + 8, i + 8 + n);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); assert.deepEqual([data[8], data[9], data[12]], [8, 2, 0], '8-bit RGB, not interlaced'); }
    if (type === 'IDAT') chunks.push(data);
    i += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * 3, rows: Buffer[] = [];
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= 3 ? row[x - 3] : 0, b = prev[x], c = x >= 3 ? prev[x - 3] : 0, p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      row[x] = (row[x] + [0, a, b, (a + b) >> 1, paeth][filter]) & 255;
    }
    rows.push(row);
    prev = row;
  }
  return { width, height, at: (x, y) => `#${rows[Math.round(y)].subarray(Math.round(x) * 3, Math.round(x) * 3 + 3).toString('hex')}` };
}

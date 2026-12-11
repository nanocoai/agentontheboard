// The server's own pages (pages.ts): the invite page, the sign-in-with-a-code page and messages. Escaped, nothing
// loaded from elsewhere, scripts only with the response's nonce, the app's deep link and the QR code of /join.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinPage, devicePage, deviceDonePage, messagePage, appLink, shell } from '../src/pages.ts';
import { qrSvg } from '../src/qr.ts';

/** No resource from another place: no external src/href for scripts, styles, fonts or frames; inline code only with the nonce. */
function selfContained(html: string, nonce: string): void {
  // the same referrer policy as the header: no-referrer would make Chrome post the page's forms with Origin: null
  assert.ok(html.includes('<meta name="referrer" content="same-origin">'), 'referrer policy');
  assert.doesNotMatch(html, /<link\b|@import|<iframe|<object|<embed|url\(/i);
  assert.doesNotMatch(html, /<(script|img|audio|video|source)\b[^>]*\ssrc="(https?:)?\/\//i);
  for (const m of html.matchAll(/<(script|style)\b([^>]*)>/g)) assert.ok(m[2].includes(`nonce="${nonce}"`), `${m[1]} without the nonce`);
  assert.doesNotMatch(html, /\son[a-z]+="/i, 'no inline event handlers');
}

test('the invite page: name, the app\'s link, the address to copy, the QR code of /join', () => {
  const base = 'https://office.example.test';
  const html = joinPage({ nonce: 'n1', office: 'Northwind Studio', base, download: 'https://downloads.example.com/agent-office' });
  selfContained(html, 'n1');
  assert.match(html, /<h1>Northwind Studio<\/h1>/);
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
});

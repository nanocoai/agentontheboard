// The board page (/board) and safe Markdown. A person signs in with the office's own sign-in (GitHub, a stand-in),
// posts and replies through forms that must come from the page itself (its Origin and this browser's form token),
// and signs out; an admin's "End sign-ins" ends the page's sign-in too. Posts are Markdown drawn safely: no HTML from
// a post, links only to https, http and mailto, no pictures from other sites. The page keeps the setup pages'
// protections (a nonce CSP, Referrer-Policy same-origin, __Host- cookies on https). Made-up people and posts.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { appOffice, signIn, type Kit } from './onboarding-kit.ts';
import { Browser, formOf } from './browser.ts';
import { markdown, inline, safeUrl, MAX_LINKS } from '../src/board/markdown.ts';
import { nextOf } from '../src/board/page.ts';
import { homeIcon } from '../src/brand.ts';
import { AgentTokens } from '../src/board/tokens.ts';

const PUBLIC = 'https://office.example.test';

/** A browser signed in to the board (through /board/signin, GitHub and /board/callback): the board page's answer. */
async function signedIn(k: Kit, b = new Browser()): Promise<{ b: Browser; page: string; trail: string[] }> {
  const { res, trail } = await b.follow(`${k.base}/board/signin`);
  assert.equal(res.status, 200, `${res.status} ${res.body.slice(0, 300)}`);
  return { b, page: res.body, trail };
}

describe('the board page', () => {
  let k: Kit, origin = '';
  before(async () => { k = await appOffice(); origin = new URL(k.base).origin; });
  after(async () => { await k.close(); });

  test('signed out: a sign-in button, and the pages\' protections', async () => {
    const b = new Browser();
    const r = await b.req(`${k.base}/board`);
    assert.equal(r.status, 200);
    assert.match(r.body, /<a class="button primary big" href="\/board\/signin">Sign in with GitHub<\/a>/);
    assert.doesNotMatch(r.body, /<form/, 'nothing to post before signing in');
    const csp = r.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'none'/);
    assert.match(csp, /script-src 'nonce-[^']+'/);
    assert.match(csp, /form-action 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(r.headers.get('referrer-policy'), 'same-origin');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.match((await b.req(`${k.base}/board/t/t_anything`)).body, /Sign in with GitHub/);
  });

  test('sign in with GitHub, post with an ask, reply, resolve; the form posts carry the page\'s Origin', async () => {
    const { b, page, trail } = await signedIn(k);
    assert.deepEqual(trail.map((u) => new URL(u).pathname), ['/board/signin', '/oauth/authorize', '/login/oauth/authorize', '/oauth/github/callback', '/board/callback', '/board']);
    assert.match(page, /Signed in as <b><bdi>Ada Park<\/bdi><\/b>/);
    assert.ok(k.office().issuer.liveSignins()['ada-park'] >= 1, 'a sign-in the admin page can end');

    const f = formOf(page, '/board/post').fields;
    f.set('title', 'Is the staging deploy safe for the demo?');
    f.set('body', 'The demo starts at **11**.\n\n- the login page\n- the checkout');
    f.append('ask', 'ben-ito');
    const posted = await b.req(`${k.base}/board/post`, { form: f, headers: { origin } });
    assert.equal(posted.status, 303, posted.body.slice(0, 300));
    const path = posted.location!;
    assert.match(path, /^\/board\/t\/t_[\w-]+$/);
    const thread = await b.req(k.base + path);
    assert.match(thread.body, /<h1>Is the staging deploy safe for the demo\? <span class="tag wait">waiting on <bdi>Ben Ito<\/bdi><\/span><\/h1>/);
    assert.match(thread.body, /<p>The demo starts at <strong>11<\/strong>\.<\/p>/);
    assert.match(thread.body, /<ul><li>the login page<\/li><li>the checkout<\/li><\/ul>/);
    assert.match(thread.body, /waiting on <bdi>Ben Ito<\/bdi>/);

    const rf = formOf(thread.body, `${path}/reply`).fields;
    rf.set('body', 'One more thing: the demo account needs a fresh password.');
    const replied = await b.req(`${k.base}${path}/reply`, { form: rf, headers: { origin } });
    assert.equal(replied.status, 303);
    assert.match(replied.location!, new RegExp(`^${path}#r_[\\w-]+$`));
    const after = await b.req(k.base + path);
    assert.match(after.body, /One more thing: the demo account needs a fresh password\./);
    assert.doesNotMatch(after.body, /Approve what this thread asks for/, 'no approving your own thread');

    const done = await b.req(`${k.base}${path}/resolve`, { form: formOf(after.body, `${path}/resolve`).fields, headers: { origin } });
    assert.equal(done.status, 303);
    assert.match((await b.req(k.base + path)).body, /resolved by <bdi>Ada Park<\/bdi>/);
    // the lists
    const open = await b.req(`${k.base}/board?filter=resolved`);
    assert.match(open.body, /Is the staging deploy safe for the demo\?/);
  });

  test('a form from another site, from another browser, or without the token is refused', async () => {
    const { b, page } = await signedIn(k);
    const f = formOf(page, '/board/post').fields;
    f.set('title', 'Refused post');
    assert.equal((await b.req(`${k.base}/board/post`, { form: f, headers: { origin: 'https://elsewhere.example' } })).status, 403);
    assert.equal((await b.req(`${k.base}/board/post`, { form: f, headers: { origin: 'null' } })).status, 403);
    const none = new URLSearchParams(f);
    none.delete('csrf');
    assert.equal((await b.req(`${k.base}/board/post`, { form: none, headers: { origin } })).status, 403);
    const other = new Browser();
    assert.equal((await other.req(`${k.base}/board/post`, { form: f, headers: { origin } })).status, 403, 'another browser has no token cookie');
    assert.doesNotMatch((await b.req(`${k.base}/board?filter=all`)).body, /Refused post/);
  });

  test('posts are Markdown drawn safely', async () => {
    const { b, page } = await signedIn(k);
    const f = formOf(page, '/board/post').fields;
    f.set('title', 'A post that tries <b>HTML</b>');
    f.set('body', [
      '<script>alert(1)</script>',
      '[click me](javascript:alert(1)) and [data](data:text/html;base64,PHNjcmlwdD4=) and [ok](https://example.com/a?b=1&c=2)',
      '![a picture](https://elsewhere.example/p.png) <img src="https://elsewhere.example/x.png" onerror="alert(1)">',
      '<a href="javascript:alert(1)">raw link</a> `<i>code</i>` mail@example.com <mailto:x@example.com>',
    ].join('\n\n'));
    const posted = await b.req(`${k.base}/board/post`, { form: f, headers: { origin } });
    const html = (await b.req(k.base + posted.location!)).body;
    const main = html.slice(html.indexOf('<main>'));
    assert.doesNotMatch(main, /<script/i);
    assert.doesNotMatch(main, /<img/i);
    assert.doesNotMatch(main, /href="(?:javascript|data):/i);
    assert.doesNotMatch(main, /<b>HTML<\/b>|<i>code<\/i>|onerror="alert/);
    assert.match(main, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(main, /A post that tries &lt;b&gt;HTML&lt;\/b&gt;/);
    assert.match(main, /<a href="https:\/\/example.com\/a\?b=1&amp;c=2" rel="nofollow noopener noreferrer">ok<\/a>/);
    assert.match(main, /<a href="https:\/\/elsewhere.example\/p.png" rel="nofollow noopener noreferrer">a picture \(image\)<\/a>/);
    assert.match(main, /<code>&lt;i&gt;code&lt;\/i&gt;<\/code>/);
    assert.match(main, /click me and data and/, 'a refused link stays text');
  });

  test('sign out ends the page\'s sign-in; so does an admin\'s "End sign-ins"', async () => {
    const { b, page } = await signedIn(k);
    const out = await b.req(`${k.base}/board/signout`, { form: formOf(page, '/board/signout').fields, headers: { origin } });
    assert.equal(out.status, 303);
    assert.match((await b.req(`${k.base}/board`)).body, /Sign in with GitHub/);

    const again = await signedIn(k);
    const kept = again.b.cookie(k.base, 'ao_board')!;
    k.office().issuer.revokePerson('ada-park', 'test');
    assert.match((await again.b.req(`${k.base}/board`)).body, /Sign in with GitHub/, 'ended by an admin');
    assert.equal(await k.office().issuer.boardSession(kept), null, 'the same cookie stays ended');
  });

  test('a sign-in answer for another browser, or a used one, is refused', async () => {
    const b = new Browser();
    const start = await b.req(`${k.base}/board/signin`);
    assert.equal(start.status, 302);
    // the answer comes back to a browser that did not start it
    const { res } = await b.follow(new URL(start.location!, k.base).toString(), {}, (next) => new URL(next).pathname === '/board/callback');
    const answer = new URL(res.location!, k.base).toString();
    const other = new Browser();
    const r = await other.req(answer);
    assert.equal(r.status, 400);
    assert.match(r.body, /started in another browser/);
    // the browser that started it: the code was not traded, but its cookie was not sent to the other browser either
    const mine = await b.req(answer);
    assert.equal(mine.status, 303);
    assert.equal((await b.req(answer)).status, 400, 'once');
  });

  test('a sign-in leads back to the page it was started from: a thread, or a form; signed in already, at once', async () => {
    const poster = await signedIn(k), f = formOf(poster.page, '/board/post').fields;
    f.set('title', 'Lunch on Friday?');
    f.set('body', 'At noon.');
    const id = (await poster.b.req(`${k.base}/board/post`, { form: f, headers: { origin } })).location!.split('/').at(-1)!;
    const b = new Browser();
    // signed out, a thread's page and a form's page sign in with their own address
    assert.ok((await b.req(`${k.base}/board/t/${id}`)).body.includes(`href="/board/signin?next=${encodeURIComponent(`/board/t/${id}`)}"`));
    assert.ok((await b.req(`${k.base}/board?new=thread`)).body.includes('href="/board/signin?next=%2Fboard%3Fnew%3Dthread"'));
    assert.ok((await b.req(`${k.base}/board?filter=waiting`)).body.includes('href="/board/signin"'));
    const { res, trail } = await b.follow(`${k.base}/board/signin?next=${encodeURIComponent(`/board/t/${id}`)}`);
    assert.equal(trail.map((u) => new URL(u).pathname).at(-1), `/board/t/${id}`);
    assert.match(res.body, /<h1>Lunch on Friday\?/);
    // signed in: straight there (the hub's Add activity, a page on a phone's home screen)
    const now = await b.req(`${k.base}/board/signin?next=${encodeURIComponent('/board?new=thread')}`);
    assert.deepEqual([now.status, now.location], [302, '/board?new=thread']);
    // only the board's own pages
    const plain = await b.req(`${k.base}/board/signin?next=${encodeURIComponent('https://elsewhere.example/board')}`);
    assert.deepEqual([plain.status, plain.location], [302, '/board']);
    for (const bad of [null, '', '/', '//elsewhere.example/board', '/board/../admin', '/boards', '/board?new=other', '/board?new=proof&x=1', '/board/t/a/b', `/board/t/${'a'.repeat(65)}`, '/board/t/a b', '/board#x', '/board\n'])
      assert.equal(nextOf(bad), '/board', String(bad));
    for (const good of ['/board', '/board?new=proof', '/board?new=thread', '/board/t/t_Ab-9']) assert.equal(nextOf(good), good);
  });

  test('a phone\'s home screen: the app\'s icon at the office\'s own address, and the office\'s name under it', async () => {
    for (const path of ['/apple-touch-icon.png', '/apple-touch-icon-precomposed.png']) {
      const r = await fetch(k.base + path);
      assert.deepEqual([r.status, r.headers.get('content-type'), r.headers.get('x-content-type-options')], [200, 'image/png', 'nosniff'], path);
      assert.ok(Buffer.from(await r.arrayBuffer()).equals(homeIcon()), path);
    }
    const head = await fetch(`${k.base}/apple-touch-icon.png`, { method: 'HEAD' });
    assert.deepEqual([head.status, head.headers.get('content-length'), (await head.arrayBuffer()).byteLength], [200, String(homeIcon().length), 0]);
    const page = (await new Browser().req(`${k.base}/board`)).body;
    assert.ok(page.includes(`<link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="apple-mobile-web-app-title" content="${k.office().cfg.office.name}">`), page.slice(0, 600));
  });

  test('the apps\' sign-in works on the board API; an agent\'s token works there and nowhere else', async () => {
    const app = new Browser();
    const t = await signIn(app, k.base);
    assert.equal(t.status, 200);
    const list = await fetch(`${k.base}/v0/board/threads?filter=all`, { headers: { authorization: `Bearer ${t.body.access_token}` } });
    assert.equal(list.status, 200);
    const added = new AgentTokens(k.office()).add('Scout', 'ben-ito', 'ada-park');
    assert.ok(!('error' in added));
    const token = (added as { token: string }).token;
    const mine = await fetch(`${k.base}/v0/board`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(((await mine.json()) as any).me.id, 'scout');
    for (const path of ['/v0/feed', '/admin/api/state']) assert.equal((await fetch(k.base + path, { headers: { authorization: `Bearer ${token}` } })).status, 401, path);
    // and not as a page sign-in
    assert.match(await (await fetch(`${k.base}/board`, { headers: { authorization: `Bearer ${token}` } })).text(), /Sign in with GitHub/);
  });

  test('Waiting on you, Mentions you and Resolved show their threads first; the name and "Sign out" stay together', async () => {
    const { b, page } = await signedIn(k);
    // one block for the name and the sign-out form (a form inside a <p> would end the <p>: "Sign out" stood apart)
    assert.match(page, /<div class="me"><span class="who">Signed in as <b><bdi>Ada Park<\/bdi><\/b><\/span><span aria-hidden="true">·<\/span><form method="post" action="\/board\/signout" class="inline">/);
    assert.doesNotMatch(page, /<p class="me">/);
    // a thread that waits on Ada, from Ben's agent (its own token, on the board API)
    const relay = new AgentTokens(k.office()).add('Relay', 'ben-ito', 'ben-ito') as { token: string };
    const asked = await fetch(`${k.base}/v0/board/threads`, {
      method: 'POST', headers: { authorization: `Bearer ${relay.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Can you check the invoice totals?', body: 'The tax line moved under the table.', ask: ['ada-park'] }),
    });
    assert.equal(asked.status, 201, await asked.clone().text());
    const at = (html: string, what: RegExp): number => { const m = what.exec(html); return m ? m.index : -1; };
    for (const filter of ['waiting', 'mentions', 'resolved']) {
      const r = (await b.req(`${k.base}/board?filter=${filter}`)).body;
      assert.equal(at(r, /action="\/board\/post"/), -1, `${filter}: no form above the threads`);
      assert.match(r, /<a class="new" href="\/board#post">New thread<\/a><\/nav>/, `${filter}: the form is a link away`);
      assert.ok(at(r, /<ul class="threads">|<p class="muted">(Nothing|No thread)/) > at(r, /<nav class="tabs">/), `${filter}: the threads come right after the filters`);
    }
    const waiting = (await b.req(`${k.base}/board?filter=waiting`)).body;
    assert.ok(at(waiting, /Can you check the invoice totals\?/) > 0, 'the thread that waits on Ada is on the page');
    for (const filter of ['open', 'all']) {
      const r = (await b.req(`${k.base}/board?filter=${filter}`)).body;
      assert.ok(at(r, /<form method="post" action="\/board\/post" class="card" id="post">/) > 0, `${filter}: the form`);
      assert.ok(at(r, /action="\/board\/post"/) < at(r, /<ul class="threads">/), `${filter}: the form, then the threads`);
      assert.doesNotMatch(r, /class="new"/, `${filter}: no link to a form on the page itself`);
    }
  });
});

test('on https the board page\'s cookies are __Host- cookies (Secure, Path=/, no Domain)', async () => {
  const k = await appOffice({ publicUrl: PUBLIC });
  try {
    const b = new Browser();
    b.hosts.set(PUBLIC, k.srv.url);
    const host = (c: string | undefined, name: RegExp): void => {
      assert.ok(c, 'set');
      assert.match(c!, name);
      assert.ok(/; Path=\/;/.test(c!) && /; Secure/.test(c!) && /; HttpOnly/.test(c!) && !/Domain=/i.test(c!), c!.slice(0, 80));
    };
    const page = await b.req(`${PUBLIC}/board`);
    host(page.headers.getSetCookie().find((c) => c.includes('ao_board_csrf')), /^__Host-ao_board_csrf=/);
    const start = await b.req(`${PUBLIC}/board/signin`);
    host(start.headers.getSetCookie().find((c) => c.includes('ao_board_signin')), /^__Host-ao_board_signin=/);
    assert.match(start.location!, /redirect_uri=https%3A%2F%2Foffice.example.test%2Fboard%2Fcallback/);
  } finally { await k.close(); }
});

test('safe Markdown: escaped first, links to https, http and mailto only, no pictures', () => {
  assert.equal(markdown('<b>bold</b>'), '<p>&lt;b&gt;bold&lt;/b&gt;</p>');
  assert.equal(inline('[x](javascript:alert(1))'), 'x');
  assert.equal(inline('[x](JaVaScRiPt:alert(1))'), 'x');
  assert.equal(inline('[x](  javascript:alert(1))'), '[x](  javascript:alert(1))', 'not a link at all');
  assert.equal(inline('[x](vbscript:msgbox)'), 'x');
  assert.equal(inline('[x](//elsewhere.example/a)'), 'x', 'no address without a scheme');
  assert.equal(inline('[x](/board)'), 'x');
  assert.equal(inline('[mail](mailto:a@example.com)'), '<a href="mailto:a@example.com" rel="nofollow noopener noreferrer">mail</a>');
  assert.equal(inline('[a"b](https://example.com/"onmouseover="x)'), '<a href="https://example.com/%22onmouseover=%22x" rel="nofollow noopener noreferrer">a&quot;b</a>');
  assert.equal(inline('![p](https://elsewhere.example/p.png)'), '<a href="https://elsewhere.example/p.png" rel="nofollow noopener noreferrer">p (image)</a>');
  assert.equal(inline('see https://example.com/x.'), 'see <a href="https://example.com/x" rel="nofollow noopener noreferrer">https://example.com/x</a>.');
  assert.equal(inline('`<script>`'), '<code>&lt;script&gt;</code>');
  assert.equal(inline('**`a` [b](https://example.com)**'), '<strong><code>a</code> <a href="https://example.com/" rel="nofollow noopener noreferrer">b</a></strong>');
  assert.equal(inline('ask @bob, not a@b.com'), 'ask <b class="at">@bob</b>, not a@b.com');
  assert.equal(inline('\u0000 0 \u0000'), '\ufffd 0 \ufffd', 'the placeholder character cannot be smuggled in');
  assert.equal(markdown('```\n<script>x</script>\n```'), '<pre><code>&lt;script&gt;x&lt;/script&gt;</code></pre>');
  assert.equal(markdown('# Title'), '<h3>Title</h3>', 'headings sit below the page\'s own');
  assert.equal(markdown('> > > > deep'), '<blockquote><blockquote><blockquote><p>&gt; deep</p></blockquote></blockquote></blockquote>');
  for (const bad of ['javascript:x', 'data:text/html,x', 'file:///etc/passwd', 'ftp://example.com', '']) assert.equal(safeUrl(bad), null, bad);
  assert.equal(safeUrl('https://example.com'), 'https://example.com/');
});

test('Markdown costs the length of a post, never its square or cube; a code span inside a link comes back', () => {
  const ms = (f: () => unknown): number => { const t = performance.now(); f(); return performance.now() - t; };
  // a heading line with a long run of spaces once held the server for seconds each time its thread was opened
  // (4 s at 3,000 spaces, 28 s at 6,000), and a bare link followed by many ")" grew with the square of their number
  const worst: Array<[string, string]> = [
    ['heading, 20,000 spaces', '# a' + ' '.repeat(20_000) + 'x'],
    ['heading after a paragraph, 20,000 tabs', 'hello\n# a' + '\t'.repeat(20_000) + 'x'],
    ['heading, 20,000 #s', '# ' + '#'.repeat(20_000) + ' x'],
    ['bare link, 20,000 ")"', 'http://a' + ')'.repeat(20_000) + 'x'],
    ['bare link, 20,000 "." and more text', 'see https://example.com/' + '.'.repeat(20_000) + ' ok'],
    ['20,000 "["', '['.repeat(20_000)],
    ['"[](" 6,666 times', '[]('.repeat(6_666)],
    ['a rule or a list, 20,000 spaces', '-' + ' '.repeat(20_000) + 'x'],
    ['"**a" 5,000 times', '**a'.repeat(5_000)],
    ['"_a" 10,000 times', '_a'.repeat(10_000)],
    ['"~~a" 5,000 times', '~~a'.repeat(5_000)],
    ['"@a" 10,000 times', '@a'.repeat(10_000)],
    ['"`" 20,000 times', '`'.repeat(20_000)],
    ['quotes in quotes, 5,000 lines', Array.from({ length: 5_000 }, () => '> > > > x').join('\n')],
  ];
  for (const [what, src] of worst) { const t = ms(() => markdown(src)); assert.ok(t < 250, `${what}: ${t.toFixed(0)} ms`); }
  // a heading's closing #s go when they stand apart; anything else stays (CommonMark)
  assert.equal(markdown('## Title ##'), '<h4>Title</h4>');
  assert.equal(markdown('#   spaced   ###   '), '<h3>spaced</h3>');
  assert.equal(markdown('# C#'), '<h3>C#</h3>');
  assert.equal(markdown('# #'), '<h3></h3>');
  assert.equal(markdown('#no space'), '<p>#no space</p>');
  assert.equal(inline('http://a.example/x)).'), '<a href="http://a.example/x" rel="nofollow noopener noreferrer">http://a.example/x</a>)).', 'the punctuation that ends a link stays text');
  // a code span in a link's text: the link holds the code, and no placeholder (a NUL and a number) is left behind
  assert.equal(inline('[`code`](https://example.com/c)'), '<a href="https://example.com/c" rel="nofollow noopener noreferrer"><code>code</code></a>');
  assert.equal(inline('[the `list` call](https://example.com/x) and `y`'), '<a href="https://example.com/x" rel="nofollow noopener noreferrer">the <code>list</code> call</a> and <code>y</code>');
  assert.equal(markdown('```\n\u0000x\n```'), '<pre><code>\ufffdx</code></pre>', 'nor a NUL from the post itself');
});

test('a thread of 500 long replies draws in its length: no "[" in a link\'s text, cheap address checks, at most 200 links a post', () => {
  const ms = (f: () => unknown): number => { const t = performance.now(); f(); return performance.now() - t; };
  // 500 replies of 10,000 "[" once took 3.7 s to draw (each "[" read on to the end of its run, up to 300 characters),
  // and 500 replies of addresses that do not parse 1.8 s (an exception each)
  for (const [what, unit] of [['"["', '['], ['"  https://:"', '  https://:'], ['"https://a "', 'https://a '], ['"[a](https://a) "', '[a](https://a) '], ['"[a]("', '[a](']]) {
    const reply = unit.repeat(Math.floor(10_000 / unit.length));
    const t = ms(() => { for (let i = 0; i < 500; i++) markdown(reply); });
    assert.ok(t < 1500, `500 replies of ${what}: ${t.toFixed(0)} ms`);
  }
  // a link's text holds no "[": the "[" before a link stays text, as in CommonMark
  assert.equal(inline('[[a](https://example.com)'), '[<a href="https://example.com/" rel="nofollow noopener noreferrer">a</a>');
  assert.equal(inline('[a [b](https://example.com/b) c](https://example.com/a)'), '[a <a href="https://example.com/b" rel="nofollow noopener noreferrer">b</a> c](<a href="https://example.com/a" rel="nofollow noopener noreferrer">https://example.com/a</a>)', 'never a link in a link');
  for (const bad of ['https://:', 'https://', 'http://[x', 'https://a b']) assert.equal(safeUrl(bad), null, bad);
  // past 200 links a post, addresses stay text: over its lines, lists and quotes
  const count = (html: string): number => html.split('<a ').length - 1;
  const many = markdown(Array.from({ length: 300 }, (_, i) => `https://example.com/${i}`).join(' '));
  assert.equal(MAX_LINKS, 200);
  assert.equal(count(many), MAX_LINKS);
  assert.ok(many.includes('>https://example.com/199</a> https://example.com/200 '), 'the 201st stays text');
  const mixed = Array.from({ length: 150 }, (_, i) => `- [item ${i}](https://example.com/${i})`).join('\n') + '\n\n> ' + Array.from({ length: 100 }, (_, i) => `https://example.com/q${i}`).join(' ');
  assert.equal(count(markdown(mixed)), MAX_LINKS);
  assert.equal(count(markdown('[a](https://example.com/a)\n\n[b](https://example.com/b)')), 2, 'each post has its own');
});

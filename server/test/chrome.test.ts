// The office's own pages in a real browser: headless Chrome (test/chrome.ts, no packages) walks the whole setup, then a
// sign-in with a code (the code page, GitHub (a stand-in), the approve step), then the board page (sign in, one post,
// one reply). Unlike the tests' fetch browser, Chrome
// puts an Origin header on form posts (Origin: null under some referrer policies, which the office refuses), keeps
// cookies by its own rules and holds the pages to their policies. Skipped where Chrome is missing (CHROME_PATH names
// it); on GitHub's runners, which have Chrome, it must run.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import dc from 'node:diagnostics_channel';
import type { IncomingMessage } from 'node:http';
import { findChrome, launch, type Chrome } from './chrome.ts';
import { setupKit, appOffice, token, feed, CLIENT, DEVICE_GRANT } from './onboarding-kit.ts';
import { Browser } from './browser.ts';
import { AgentTokens } from '../src/board/tokens.ts';

const program = findChrome();
const skip = program || process.env.GITHUB_ACTIONS === 'true' ? false : 'Chrome is not installed here (set CHROME_PATH to its program to run these)';

/** The form posts the servers of this test file get: where, and their Origin header. */
const posts: Array<{ port: number; path: string; origin: string | undefined }> = [];
const onRequest = (m: unknown): void => {
  const q = (m as { request: IncomingMessage }).request;
  if (q.method === 'POST') posts.push({ port: Number(q.socket.localPort), path: String(q.url).split('?')[0], origin: q.headers.origin });
};

describe('the office in Chrome', { skip }, () => {
  let chrome: Chrome;
  before(async () => {
    assert.ok(program, 'Chrome is missing on this runner (set CHROME_PATH)');
    chrome = await launch(program);
    dc.subscribe('http.server.request.start', onRequest);
  });
  after(async () => {
    dc.unsubscribe('http.server.request.start', onRequest);
    await chrome?.close();
  });

  test('setup, from the printed link to "Your office is ready"', async () => {
    const k = await setupKit();
    try {
      const t = await chrome.tab();
      await t.goto(`${k.base}/setup?code=${k.setup!.code}`);
      await t.until(`document.querySelector('form[action="/setup/office"]')`, 'the office step');
      await t.fill('form[action="/setup/office"] input[name=name]', 'Northwind Studio');
      await t.fill('form[action="/setup/office"] input[name=timezone]', 'Europe/Lisbon');
      await t.click('form[action="/setup/office"] button.primary');
      await t.until(`document.querySelector('form[action="/setup/github"]')`, 'the GitHub step');
      await t.fill('form[action="/setup/github"] input[name=account]', k.fake.org);
      await t.click('form[action="/setup/github"] button.primary');
      // GitHub (a stand-in) makes the app from the manifest and installs it; the browser comes back to the people step
      const install = `document.querySelector('a.button.primary[href*="/installations/new"]')`;
      await t.until(`document.querySelector('form[action="/setup/people"]') || ${install}`, 'the people step');
      if (await t.eval(`!!${install}`)) {
        await t.click('a.button.primary[href*="/installations/new"]');
        await t.until(`document.querySelector('form[action="/setup/people"]')`, 'the people step');
      }
      await t.click('form[action="/setup/people"] button.primary');
      await t.until(`document.querySelector('form[action="/setup/signin"]')`, 'the sign-in step');
      await t.click('form[action="/setup/signin"] button');
      await t.until(`/Your office is ready/.test(document.body.innerText)`, 'the done page');
      assert.equal(k.setup!.done, true);
      // a clean address (GitHub's one-time code and state are not in the address bar), and a reload shows it again
      assert.equal(await t.eval<string>('location.pathname + location.search'), '/setup/done');
      await t.goto(`${k.base}/setup/done`);
      await t.until(`/Your office is ready/.test(document.body.innerText)`, 'the done page, reloaded');
      const office = posts.filter((p) => p.port === Number(new URL(k.base).port));
      assert.deepEqual(office.map((p) => [p.path, p.origin]), ['/setup/office', '/setup/github', '/setup/people', '/setup/signin'].map((p) => [p, new URL(k.base).origin]),
        'Chrome sends each form with the page\'s own Origin');
      assert.deepEqual(t.problems, []);
    } finally { await k.close(); }
  });

  test('a sign-in with a code: the code page, GitHub, then Approve', async () => {
    const k = await appOffice();
    try {
      const app = new Browser();
      const d = JSON.parse((await app.req(`${k.base}/oauth/device_authorization`, { form: { client_id: CLIENT, scope: 'openid profile offline_access' } })).body);
      const t = await chrome.tab();
      await t.goto(d.verification_uri);
      await t.fill('form[action="/oauth/device"] input[name=user_code]', d.user_code);
      await t.click('form[action="/oauth/device"] button');
      // to GitHub (a stand-in, where ada-park is signed in) and back: the approve page names the person and the code
      await t.until(`document.querySelector('button[name=action][value=approve]')`, 'the approve page');
      assert.ok((await t.eval<string>('document.body.innerText')).includes(`code ${d.user_code} as @ada-park`));
      await t.click('button[name=action][value=approve]');
      await t.until(`/Go back to Agent Office/.test(document.body.innerText)`, 'the done page');
      const r = await token(app, k.base, { grant_type: DEVICE_GRANT, device_code: d.device_code });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(JSON.parse((await feed(app, k.base, r.body.access_token)).body).viewer.person, 'ada-park');
      const office = posts.filter((p) => p.port === Number(new URL(k.base).port) && ['/oauth/device', '/oauth/device/confirm'].includes(p.path));
      assert.deepEqual(office.map((p) => [p.path, p.origin]), [['/oauth/device', new URL(k.base).origin], ['/oauth/device/confirm', new URL(k.base).origin]]);
      assert.deepEqual(t.problems, []);
    } finally { await k.close(); }
  });

  test('the board: sign in with GitHub, one post with an ask, one reply', async () => {
    const k = await appOffice();
    try {
      const t = await chrome.tab();
      await t.goto(`${k.base}/board`);
      await t.until(`document.querySelector('a[href="/board/signin"]')`, 'the sign-in button');
      // to GitHub (a stand-in, where ada-park is signed in) and back to the board
      await t.click('a[href="/board/signin"]');
      await t.until(`document.querySelector('form[action="/board/post"]')`, 'the board, signed in');
      assert.match(await t.eval<string>('document.querySelector(".me").innerText'), /Signed in as Ada Park/);
      await t.fill('form[action="/board/post"] input[name=title]', 'Is the staging deploy safe for the demo?');
      await t.fill('form[action="/board/post"] textarea[name=body]', 'The demo starts at **11**.');
      await t.click('form[action="/board/post"] input[name=ask][value="ben-ito"]');
      await t.click('form[action="/board/post"] button.primary');
      await t.until(`document.querySelector('form[action$="/reply"]')`, 'the thread');
      assert.match(await t.eval<string>('document.querySelector("article.post").innerText'), /waiting on Ben Ito/);
      assert.equal(await t.eval<string>('document.querySelector("article.post .md strong").textContent'), '11');
      await t.fill('form[action$="/reply"] textarea[name=body]', 'One more thing: the demo account needs a fresh password.');
      await t.click('form[action$="/reply"] button.primary');
      await t.until(`/fresh password/.test(document.querySelector('ol.replies')?.innerText || '')`, 'the reply');
      const office = posts.filter((p) => p.port === Number(new URL(k.base).port) && p.path.startsWith('/board/'));
      assert.deepEqual(office.map((p) => [p.path.replace(/t_[\w-]+/, '<id>'), p.origin]), [['/board/post', new URL(k.base).origin], ['/board/t/<id>/reply', new URL(k.base).origin]],
        'Chrome sends each form with the page\'s own Origin, and the office takes it');
      assert.deepEqual(t.problems, []);
    } finally { await k.close(); }
  });

  test('the board on a phone: the name and "Sign out" on one line; Waiting on you shows its threads on the first screen', async () => {
    const k = await appOffice();
    try {
      // a thread that waits on Ada, from Ben's agent
      const relay = new AgentTokens(k.office()).add('Relay', 'ben-ito', 'ben-ito') as { token: string };
      const asked = await fetch(`${k.base}/v0/board/threads`, {
        method: 'POST', headers: { authorization: `Bearer ${relay.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Can you check the invoice totals?', body: 'The tax line moved under the table.', ask: ['ada-park'] }),
      });
      assert.equal(asked.status, 201);
      const t = await chrome.tab();
      await t.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await t.goto(`${k.base}/board`);
      await t.until(`document.querySelector('a[href="/board/signin"]')`, 'the sign-in button');
      await t.click('a[href="/board/signin"]');
      await t.until(`document.querySelector('.me button')`, 'the board, signed in');
      const box = await t.eval<{ who: number[]; out: number[]; width: number; page: number }>(`(() => {
        const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.top, b.bottom, b.right]; };
        return { who: r('.me .who'), out: r('.me button'), width: innerWidth, page: document.documentElement.scrollWidth };
      })()`);
      assert.ok(box.out[0] < box.who[1] && box.who[0] < box.out[1], `the name and "Sign out" on one line: ${JSON.stringify(box)}`);
      assert.ok(box.out[2] <= box.width && box.page <= box.width, `nothing wider than the phone: ${JSON.stringify(box)}`);
      await t.click('a[href="/board?filter=waiting"]');
      await t.until(`document.querySelector('ul.threads a.t')`, 'the waiting threads');
      const top = await t.eval<number>(`document.querySelector('ul.threads a.t').getBoundingClientRect().top`);
      assert.ok(top > 0 && top < 844 / 2, `the thread that waits on Ada is near the top of the first screen (${top} px)`);
      assert.equal(await t.eval<string>(`document.querySelector('ul.threads a.t').textContent`), 'Can you check the invoice totals?');
      assert.deepEqual(t.problems, []);
    } finally { await k.close(); }
  });

  test('the admin page on a phone and on a computer: what a button far down the page answers is in view there; before any answer nothing lies over the page', async () => {
    const k = await appOffice();
    try {
      for (const [width, height] of [[360, 740], [1280, 800]]) {
        const t = await chrome.tab(), at = `${width} px`;
        await t.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 900 });
        // the page signs in by itself (GitHub is a stand-in, where ada-park is signed in)
        await t.goto(`${k.base}/admin`);
        const save = `[...document.querySelectorAll('#settings button')].find((b) => b.textContent === 'Save settings')`;
        await t.until(save, 'the admin page, signed in');
        await t.eval(`${save}.scrollIntoView({ block: 'center' })`);
        // where the answer's line is, and whether the top of the window shows it or the page under it
        const line = () => t.eval<{ top: number; bottom: number; scrolled: number; covers: boolean; wide: number }>(`(() => {
          const b = document.getElementById('msg').getBoundingClientRect();
          return { top: b.top, bottom: b.bottom, scrolled: scrollY, covers: !!document.elementFromPoint(innerWidth / 2, 8)?.closest('#msg'), wide: document.documentElement.scrollWidth - innerWidth };
        })()`);
        const before = await line();
        assert.ok(before.scrolled > height / 2 && before.bottom <= 0 && !before.covers, `${at}, no answer yet: ${JSON.stringify(before)}`);
        await t.eval(`${save}.click()`);
        await t.until(`document.getElementById('msg').textContent === 'Settings saved'`, 'the answer');
        const after = await line();
        assert.ok(after.scrolled > height / 2 && after.top >= 0 && after.bottom <= height / 6 && after.covers, `${at}, the answer: ${JSON.stringify(after)}`);
        assert.ok(after.wide <= 0, `${at}: nothing wider than the window`);
        assert.deepEqual(t.problems, []);
      }
    } finally { await k.close(); }
  });
});

// The browser tests' own helper (chrome.ts): goto waits for the page it asked for, not for another one's load, and leave
// takes a page away without waiting for its answer. What the office shows in Chrome is in chrome.test.ts. Skipped where
// Chrome is missing (CHROME_PATH names it); on GitHub's runners it must run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { findChrome, launch } from './chrome.ts';

const program = findChrome();
const skip = program || process.env.GITHUB_ACTIONS === 'true' ? false : 'Chrome is not installed here (set CHROME_PATH to its program to run these)';
const page = (title: string, body = ''): string => `<!DOCTYPE html><title>${title}</title><link rel="icon" href="data:,">${body}`;

test('goto: the page before that finishes loading only now does not count; a page that sends the browser on does', { skip }, async () => {
  assert.ok(program, 'Chrome is missing on this runner (set CHROME_PATH)');
  // the first page's picture waits until the next page is asked for; that one comes later, and in two parts
  let picture: ServerResponse | null = null;
  const server = createServer((req, res) => {
    if (req.url === '/picture') { picture = res; return; }
    res.setHeader('content-type', 'text/html');
    if (req.url === '/first') return void res.end(page('first', '<img src="/picture">'));
    if (req.url === '/on') return void res.end(page('on', '<script>location.replace("/next")</script>'));
    picture?.writeHead(404).end();
    picture = null;
    setTimeout(() => { res.write(page('next')); }, 300);
    setTimeout(() => { res.end('<p id="here">here</p>'); }, 600);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, chrome = await launch(program);
  try {
    const tab = await chrome.tab();
    const here = (): Promise<string> => tab.eval('`${document.title} ${document.getElementById("here")?.textContent}`');
    await tab.leave(`(location.href = ${JSON.stringify(`${base}/first`)}, 0)`);
    await tab.until('document.title === "first"', 'the first page');
    await tab.goto(`${base}/next`);
    assert.equal(await here(), 'next here');
    await tab.goto(`${base}/next#here`);
    assert.equal(await tab.eval('location.hash'), '#here', 'another part of the same page: nothing loads');
    await tab.goto(`${base}/on`);
    await tab.until('document.title === "next"', 'the page it sends on to');
    assert.equal(await here(), 'next here');
  } finally { await chrome.close(); server.closeAllConnections(); server.close(); }
});

test('leave: a page that goes away before it answers is no error; a script that fails is one', { skip }, async () => {
  assert.ok(program, 'Chrome is missing on this runner (set CHROME_PATH)');
  const server = createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end(page(req.url!.slice(1))); });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, chrome = await launch(program);
  try {
    const tab = await chrome.tab();
    // a script with no answer of its own: only the page's end ends it
    const to = (where: string): string => `new Promise(() => { location.href = ${JSON.stringify(`${base}/${where}`)}; })`;
    await tab.goto(`${base}/one`);
    await assert.rejects(tab.eval(to('two')), /navigated or closed|destroyed/);
    await tab.until('document.title === "two"', 'the second page');
    await tab.leave(to('three'));
    await tab.until('document.title === "three"', 'the third page');
    await assert.rejects(tab.leave('nothing.here()'), /nothing is not defined/);
    await assert.rejects(tab.click('#no-button'), /nothing matches #no-button/);
  } finally { await chrome.close(); server.closeAllConnections(); server.close(); }
});

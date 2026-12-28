// Live relays are sent on to other sockets (watch and clap to everyone, a match message to the other player), so one
// fast sender would cost the server and the people who receive it. Token buckets limit each socket and each person; extra messages are dropped (with a rate_limited error at
// most every 5 seconds), and a socket that keeps flooding is closed with 4429. The office clock stands still here,
// so buckets do not refill during a test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { testOffice } from './helpers.ts';
import { Auth } from '../src/auth.ts';
import { LiveHub, RELAY_LIMITS } from '../src/live.ts';

async function hub(config: Record<string, unknown> = {}) {
  const t = testOffice(config, '2026-12-02T12:00:00Z');
  t.office.store.run("INSERT INTO challenges (id, from_p, to_p, stake, at, state) VALUES ('m_live', 'alice', 'bob', 10, ?, 'accepted')", '2026-12-02T11:50:00Z');
  const live = new LiveHub(t.office, new Auth(t.office));
  const server = createServer();
  server.on('upgrade', (req, socket, head) => live.upgrade(req, socket, head, 'http://localhost'));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/v0/live`;
  const close = () => { live.close(); server.closeAllConnections(); server.close(); t.office.close(); };
  return { ...t, live, url, close };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function join(url: string, person: string) {
  const ws = new WebSocket(url);
  const msgs: any[] = [];
  let code = 0;
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  ws.on('close', (c) => { code = c; });
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ t: 'hello', token: person }));
  const end = Date.now() + 3000;
  while (!msgs.some((m) => m.t === 'feed') && Date.now() < end) await sleep(10);
  return { ws, msgs, code: () => code, count: (t: string) => msgs.filter((m) => m.t === t).length };
}
/** Waits until nothing new arrived for a moment. */
async function settle(...socks: Array<{ msgs: unknown[] }>) {
  let last = -1;
  for (let i = 0; i < 100; i++) {
    const n = socks.reduce((a, s) => a + s.msgs.length, 0);
    if (n === last) return;
    last = n;
    await sleep(60);
  }
}
const move = (seq: number) => JSON.stringify({ t: 'match', match: 'm_live', seq, state: { ball: [seq, 2, 3] } });

test('a kickoff flood ends only the sender, promotes the next player and never reaches a club spectator', async () => {
  const h = await hub({ office: { theme: 'soccer' } });
  try {
    const alice = await join(h.url, 'alice'), bob = await join(h.url, 'bob'), carol = await join(h.url, 'carol');
    const enter = JSON.stringify({ t: 'kickoff', op: 'join', team: -1 });
    alice.ws.send(enter);
    await settle(alice);
    bob.ws.send(enter);
    await settle(alice, bob);
    const { room, rev, host } = bob.msgs.find((m) => m.op === 'roster');
    assert.deepEqual([rev, host], [2, 0]);
    for (let seq = 1; seq <= 250; seq++) alice.ws.send(JSON.stringify({ t: 'kickoff', op: 'frame', room, rev, seq, state: [1, 0] }));
    await settle(alice, bob, carol);
    assert.equal(bob.msgs.filter((m) => m.op === 'frame').length, RELAY_LIMITS.kickoff.socket.burst);
    assert.equal(alice.code(), 4429);
    assert.ok(bob.msgs.some((m) => m.op === 'roster' && m.rev === 3 && m.host === 4 && m.slots[0] === ''));
    assert.equal(carol.count('kickoff'), 0);
    assert.deepEqual([bob.code(), carol.code()], [0, 0]);
  } finally { h.close(); }
});

test('a socket that floods match messages: the burst is relayed, the rest dropped, and the socket is closed', async () => {
  const h = await hub();
  try {
    const alice = await join(h.url, 'alice'), bob = await join(h.url, 'bob'), carol = await join(h.url, 'carol');
    for (let i = 0; i < 500; i++) alice.ws.send(move(i));
    await settle(alice, bob, carol);
    assert.equal(bob.count('match'), RELAY_LIMITS.match.socket.burst, 'the other player gets the burst, not the flood');
    assert.equal(carol.count('match'), 0, 'someone who does not play hears nothing');
    assert.ok(alice.msgs.some((m) => m.t === 'error' && m.code === 'rate_limited'), 'the sender is told');
    assert.equal(alice.code(), 4429, 'a socket that keeps flooding is closed');
    assert.ok(bob.ws.readyState === WebSocket.OPEN);
  } finally { h.close(); }
});

test('a person with two sockets shares one budget; a big match message is not relayed', async () => {
  const h = await hub();
  try {
    const a1 = await join(h.url, 'alice'), a2 = await join(h.url, 'alice'), bob = await join(h.url, 'bob');
    a1.ws.send(JSON.stringify({ t: 'match', match: 'm_live', seq: 0, state: { pad: 'x'.repeat(RELAY_LIMITS.matchBytes) } }));
    for (let i = 1; i <= 50; i++) { a1.ws.send(move(i)); a2.ws.send(move(100 + i)); }
    await settle(a1, a2, bob);
    assert.equal(bob.count('match'), RELAY_LIMITS.match.person.burst, 'two sockets of one person do not double the budget');
    assert.ok(!bob.msgs.some((m) => m.t === 'match' && m.seq === 0), 'the big message is dropped');
    assert.equal(a2.count('match'), 0, "the sender's other socket does not hear its own moves");
    const conns = new Set(bob.msgs.filter((m) => m.t === 'match').map((m) => m.conn));
    assert.equal(conns.size, 2, 'each socket of the sender has its own conn');
    assert.equal(a1.code(), 0, 'a little over the limit only drops messages');
    assert.equal(a2.code(), 0);
  } finally { h.close(); }
});

test('watch toggles and claps are limited per socket and per person', async () => {
  const h = await hub();
  try {
    const bob = await join(h.url, 'bob'), carol = await join(h.url, 'carol');
    const aboutBob = () => carol.msgs.filter((m) => m.t === 'watch' && m.person === 'bob').length;
    for (let i = 0; i < 200; i++) bob.ws.send(JSON.stringify({ t: 'watch', watching: i % 2 === 1 }));
    await settle(bob, carol);
    // the burst of toggles, plus the notice that bob stopped watching when his socket was closed
    assert.equal(aboutBob(), RELAY_LIMITS.watch.socket.burst + 1, `${aboutBob()} watch messages about bob`);
    assert.equal(bob.code(), 4429);

    // claps: one per person per interval, whichever socket they come from
    const a1 = await join(h.url, 'alice'), a2 = await join(h.url, 'alice');
    a1.ws.send(JSON.stringify({ t: 'clap' }));
    a2.ws.send(JSON.stringify({ t: 'clap' }));
    a1.ws.send(JSON.stringify({ t: 'clap' }));
    await settle(a1, a2, carol);
    assert.equal(carol.msgs.filter((m) => m.t === 'clap' && m.person === 'alice').length, 1);
  } finally { h.close(); }
});

test('match messages: only the other player hears them; a refused one is answered once; the last snapshots pass after the result', async () => {
  const h = await hub();
  try {
    h.office.store.run("INSERT INTO challenges (id, from_p, to_p, stake, at, state) VALUES ('m_open', 'alice', 'carol', 10, ?, 'open')", '2026-12-02T11:55:00Z');
    const alice = await join(h.url, 'alice'), bob = await join(h.url, 'bob'), carol = await join(h.url, 'carol');
    const errors = (s: { msgs: any[] }, match: string) => s.msgs.filter((m) => m.t === 'error' && m.code === 'forbidden' && m.match === match);
    for (let i = 0; i < 3; i++) carol.ws.send(move(i));
    alice.ws.send(JSON.stringify({ t: 'match', match: 'm_open', seq: 1, state: { k: 'hi', role: 'h' } }));
    alice.ws.send(move(7));
    await settle(alice, bob, carol);
    assert.equal(errors(carol, 'm_live').length, 1, 'someone who does not play is told once');
    assert.equal(errors(carol, 'm_live')[0].message, 'You do not play this match.');
    assert.equal(errors(alice, 'm_open')[0]?.message, 'The challenge is not accepted yet.');
    const got = bob.msgs.filter((m) => m.t === 'match');
    assert.equal(got.length, 1, 'bob hears alice only');
    assert.equal(got[0].person, 'alice');
    assert.equal(got[0].seq, 7);
    assert.match(got[0].conn, /^[0-9a-f]{12}$/);
    assert.equal(carol.msgs.filter((m) => m.t === 'match').length, 0);
    // the match is reported: its last snapshots still reach bob for a short while, then the relay closes
    h.office.store.run("UPDATE challenges SET state = 'played' WHERE id = 'm_live'");
    h.office.store.run("INSERT INTO match_results (id, challenge, at, winner, loser, score, ghost, live, pot) VALUES ('r_m_live', 'm_live', ?, 'alice', 'bob', '7–3', 0, 1, 10)", '2026-12-02T12:00:00Z');
    alice.ws.send(move(8));
    await settle(alice, bob);
    assert.equal(bob.msgs.filter((m) => m.t === 'match').length, 2, 'within the grace');
    h.clock.add(RELAY_LIMITS.matchGraceMs + 1000);
    alice.ws.send(move(9));
    alice.ws.send(move(10));
    await settle(alice, bob);
    assert.equal(bob.msgs.filter((m) => m.t === 'match').length, 2, 'after the grace nothing passes');
    assert.equal(errors(alice, 'm_live').length, 1);
    assert.equal(errors(alice, 'm_live')[0].message, 'This match is over.');
  } finally { h.close(); }
});

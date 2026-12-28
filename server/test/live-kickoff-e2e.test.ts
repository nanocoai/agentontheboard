// Eight real /v0/live sockets on loopback. The app's normal sign-in, with access tokens from a local issuer.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { startServer } from '../src/http.ts';
import { FakeOidc } from './fake-oidc.ts';
import { testOffice } from './helpers.ts';

interface Roster { room: string; rev: number; host: number; slots: string[] }
interface Update { op: 'frame' | 'input'; room: string; rev: number; seq: number; slot: number; state: number[] }

async function until(done: () => boolean, what: string): Promise<void> {
  const end = performance.now() + 5000;
  while (!done()) {
    if (performance.now() > end) throw new Error('Timed out waiting for ' + what);
    await delay(5);
  }
}

/** Match KickoffSession and KickoffSim's wire sizes. One round, eight acknowledgements, a ball and eight moving
 *  players. These are sample positions, independent of the client's simulation. */
function state(seq: number): number[] {
  const tick = seq * 3;
  const positions = [1, 1, ...Array(8).fill(seq - 1), 1, tick, 1, 10800 - tick, 0, 0, 0, -1, -1,
    Math.sin(tick), Math.cos(tick), 4.2, -3.1, 0, 0, 42, tick, 1, -1, 0, 1, 1, 0, 2, 6];
  for (let i = 0; i < 8; i++) {
    const angle = i * 0.8 + tick * 0.01, x = Math.cos(angle), z = Math.sin(angle);
    positions.push(x * 12, z * 9, -z * 4, x * 4, -z, x, 0, 0, 0, 0, 0, 0, -1);
  }
  return positions;
}

test('eight signed-in soccer players at 20 Hz on live WebSockets, a guest reconnect and a new host', { timeout: 30_000 }, async (t) => {
  const audience = 'soccer-club', client = 'soccer-app';
  const issuer = await new FakeOidc({ audience }).start();
  t.after(() => issuer.stop());
  const ids = ['alice', 'bob', 'carol', 'dani', 'eli', 'fern', 'gus', 'hana'];
  const { office, clock } = testOffice({
    office: { theme: 'soccer', layout: { ref: 'soccer:summit' } },
    people: ids.map((id) => ({ id, kind: 'human', name: id, identities: { oidc: 'account-' + id } })),
    auth: { type: 'oidc', issuer: issuer.url, audience, client_id: client, person_claim: 'sub', match: 'oidc', impersonate: false },
  }, new Date().toISOString());
  clock.now = Date.now; // relay limits use the actual elapsed time here
  const server = await startServer(office, { host: '127.0.0.1', port: 0 });
  t.after(async () => { await server.close(); office.close(); });
  const ticks = 64, sent: number[] = [], delays: number[] = [];
  let upstream = 0, downstream = 0, frames = 0;
  const errors: string[] = [];
  const connect = async (id: string, team: number) => {
    const token = await issuer.accessToken({ sub: 'account-' + id }, client);
    const ws = new WebSocket(server.url.replace(/^http/, 'ws') + '/v0/live');
    let welcome = '', roster: Roster;
    const received: Update[] = [];
    ws.on('message', (d) => {
      const text = String(d), m = JSON.parse(text);
      if (m.t === 'welcome') welcome = m.person;
      if (m.t === 'error' || m.op === 'error') errors.push(m.code);
      if (m.t !== 'kickoff') return;
      if (m.op === 'roster') { roster = m; return; }
      if (m.op === 'frame' || m.op === 'input') {
        received.push(m);
        if (m.rev === 8) {
          delays.push(performance.now() - sent[m.seq]);
          downstream += Buffer.byteLength(text);
        }
      }
    });
    await once(ws, 'open');
    ws.send(JSON.stringify({ t: 'hello', token, watching: false }));
    await until(() => !!welcome, id + ' welcome');
    assert.equal(welcome, id);
    const join = () => ws.send(JSON.stringify({ t: 'kickoff', op: 'join', team }));
    join();
    await until(() => !!roster, id + ' roster');
    const play = (op: 'input' | 'frame', seq: number, state: number[]) => {
      const text = JSON.stringify({ t: 'kickoff', op, room: roster.room, rev: roster.rev, seq, state });
      upstream += Buffer.byteLength(text);
      if (op === 'frame') frames += Buffer.byteLength(text);
      ws.send(text);
    };
    return { ws, received, join, play, get roster() { return roster; } };
  };

  const preferences = [1, 1, -1, -1, 0, 1, -1, -1];
  const peers: Array<Awaited<ReturnType<typeof connect>>> = [];
  for (const [i, id] of ids.entries()) peers.push(await connect(id, preferences[i]));
  const [host, ...guests] = peers;
  const synced = (rev: number) => until(() => peers.every((p) => p.roster.rev === rev), 'revision ' + rev);
  await synced(8);
  const { room, slots } = host.roster;
  assert.deepEqual(slots, ['carol', 'dani', 'eli', 'gus', 'alice', 'bob', 'fern', 'hana']);
  assert.equal(host.roster.host, 4);
  const start = performance.now();
  for (let seq = 1; seq <= ticks; seq++) {
    await delay(Math.max(1, start + seq * 50 - performance.now()));
    sent[seq] = performance.now();
    if (seq === 44) for (const p of peers) p.join();
    host.play('frame', seq, state(seq));
    for (const [i, p] of guests.entries()) p.play('input', seq, [1, 1, i * 100, -500, seq, seq % 3]);
  }
  await until(() => delays.length >= ticks * 14, 'all live inputs and frames');
  const seconds = (performance.now() - start) / 1000;
  assert.equal(delays.length, ticks * 14);
  assert.ok(frames / ticks > 1000 && frames / ticks < 1400);
  delays.sort((a, b) => a - b);
  t.diagnostic(`${ticks} frames in ${seconds.toFixed(2)} s, ${Math.round(frames / ticks)} bytes/frame, ` +
    `${Math.round(upstream / seconds)} bytes/s in, ${Math.round(downstream / seconds)} bytes/s out, ` +
    `p95 loopback delivery ${delays[Math.floor(delays.length * 0.95)].toFixed(1)} ms`);
  assert.deepEqual(errors, []);
  assert.equal(host.received.length, ticks * 7);
  const numbers = Array.from({ length: ticks }, (_, i) => i + 1);
  for (const [i, p] of guests.entries()) {
    assert.deepEqual(p.received.map((m) => m.seq), numbers);
    assert.ok(p.received.every((m) => m.op === 'frame' && m.slot === 4 && m.room === room && m.rev === 8));
    assert.deepEqual(p.received.at(-1)!.state, state(ticks));
    const inputs = host.received.filter((m) => m.slot === slots.indexOf(ids[i + 1]));
    assert.deepEqual(inputs.map((m) => m.seq), numbers);
    assert.ok(inputs.every((m) => m.op === 'input' && m.state[2] === i * 100));
  }

  // A fresh device for a returning person can start from sequence 1. Nobody else's position changes.
  peers[3].ws.close();
  await until(() => host.roster.rev === 9, 'the vacant guest slot');
  assert.equal(host.roster.slots[1], '');
  peers[3] = await connect('dani', 0);
  await synced(10);
  assert.deepEqual(host.roster.slots, slots);
  peers[3].play('input', 1, [1, 1, 0, 0, 0, 0]);
  await until(() => host.received.at(-1)?.rev === 10, 'the returning guest input');
  assert.equal(host.received.at(-1)!.slot, 1);

  host.ws.terminate();
  const promoted = peers[1];
  await until(() => promoted.roster.rev === 11, 'host promotion');
  assert.equal(promoted.roster.host, 5);
  peers[0] = await connect('alice', 1);
  await synced(12);
  assert.deepEqual(promoted.roster, { t: 'kickoff', op: 'roster', room, rev: 12, host: 5, slots });
  promoted.play('frame', ticks + 1, promoted.received.at(-1)!.state);
  await until(() => peers.every((p) => p === promoted || p.received.at(-1)?.rev === 12), 'the new host snapshot');
  assert.deepEqual(peers[0].received[0].state, state(ticks));
  assert.equal(peers[0].received[0].slot, 5);
  assert.deepEqual(errors, []);
});

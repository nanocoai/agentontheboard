// Rate limits: HTTP counts hits per key (a person or an address) in one-minute windows. Idle keys are forgotten
// and the number of keys has a cap, so a stream of new addresses cannot grow the server's memory without end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WindowLimiter } from '../src/limits.ts';

test('rate-limit buckets: idle ones are forgotten, their number has a cap, and the limit still holds', () => {
  const L = new WindowLimiter(60_000, 100);
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) assert.equal(L.limited('a', 5, t0), false);
  assert.equal(L.limited('a', 5, t0), true, 'the sixth hit in a minute is over the limit');
  L.limited('b', 5, t0 + 30_000);
  assert.equal(L.size, 2);
  L.limited('c', 5, t0 + 61_000);
  assert.equal(L.size, 2, "the minute of 'a' ended: 'a' is forgotten, 'b' is still counted");
  assert.equal(L.limited('a', 5, t0 + 61_000), false, 'a new minute for a');
  // a flood of new addresses never holds more keys than the cap, and a busy key keeps its count
  for (let i = 0; i < 5; i++) L.limited('busy', 5, t0 + 62_000);
  for (let i = 0; i < 1000; i++) {
    L.limited(`2001:db8::${i.toString(16)}`, 5, t0 + 62_000);
    if (i % 50 === 0) L.limited('busy', 5, t0 + 62_000);
  }
  assert.ok(L.size <= 100, `${L.size} keys`);
  assert.equal(L.limited('busy', 5, t0 + 62_000), true, 'the busy key is still over its limit');
  // after a quiet minute every key is gone
  L.limited('d', 5, t0 + 200_000);
  assert.equal(L.size, 1);
});

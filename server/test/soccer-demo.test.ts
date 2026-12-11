// The app's soccer club demo (client/demo/soccer.json) shows what a real server sends: its matches are the engine's,
// played for the demo's own world (node tools/soccer-demo.ts), and the feed is valid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { soccerDemo, demoText, DEMO } from '../tools/soccer-demo.ts';
import { specErrors } from './helpers.ts';

test('the soccer demo\'s matches are the engine\'s (node tools/soccer-demo.ts)', () => {
  const text = readFileSync(DEMO, 'utf8');
  const doc = soccerDemo(JSON.parse(text));
  assert.equal(text, demoText(doc), 'client/demo/soccer.json is out of date: run node tools/soccer-demo.ts');
  assert.deepEqual(specErrors('feed', doc), []);
  const w = doc.matches.world;
  const played = w.played as Array<Record<string, any>>;
  assert.ok(played.length >= 1 && played.every((m) => m.state === 'done' && Array.isArray(m.timeline) && m.timeline.length > 50),
    'played matches with their timelines');
  // the demo's teams stay as they are, with the world's bots in the free places
  assert.deepEqual(w.teams.map((t: Record<string, any>) => t.people.length), [4, 4]);
  assert.ok(w.bots.length === 2 && w.next.state === 'scheduled');
});

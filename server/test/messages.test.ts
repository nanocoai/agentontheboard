// Messages between people (action `message`): the apps have a message box on a person's card, and no server offers it
// yet. Two things hold before one does (spec/docs/transport.md, "Messages"): the `messages` feature is off unless
// office.yaml turns it on (the other features are on unless it turns them off), and the spec names every duty a server
// takes on first, so a server builder reads them where the action is described.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { testOffice, specErrors, ROOT } from './helpers.ts';
import { Actions } from '../src/actions.ts';
import { featureOn, snapshot } from '../src/feed.ts';

const ALICE = { person: 'alice', member: true, admin: true };

test('the messages feature is off unless office.yaml turns it on, and still no action offers message', async () => {
  const cases: Array<[Record<string, boolean> | undefined, boolean]> = [
    [undefined, false], [{ shop: true }, false], [{ messages: false }, false], [{ messages: true }, true]];
  for (const [features, on] of cases) {
    const { office } = testOffice(features ? { office: { features } } : {});
    const what = `office.features ${JSON.stringify(features ?? null)}`;
    assert.equal(featureOn(office, 'messages'), on, `${what}: messages ${on ? 'on' : 'off'}`);
    assert.equal(featureOn(office, 'shop'), true, `${what}: the shop stays on (on unless office.yaml turns it off)`);
    const doc = snapshot({ office, viewer: ALICE, base: 'http://localhost', now: office.now() }) as any;
    assert.deepEqual(specErrors('feed', doc), []);
    assert.ok(!doc.viewer.can.includes('message'), `${what}: viewer.can never lists message (no server offers it yet)`);
    const before = doc.events.length;
    const r = await new Actions(office).apply(ALICE,
      { spec: 'agent-office-feed/0.1', id: 'action-msg-0001', type: 'message', person: 'bob', text: 'Lunch at noon?' } as never);
    assert.equal(r.ok, false, `${what}: a message is refused`);
    const after = snapshot({ office, viewer: ALICE, base: 'http://localhost', now: office.now() }) as any;
    assert.equal(after.events.length, before, `${what}: and adds no event`);
    const kept = office.store.all('SELECT request FROM actions').map((row) => String(row.request));
    assert.ok(kept.length > 0 && kept.every((t) => !t.includes('Lunch at noon?')), `${what}: and keeps no text (${kept})`);
  }
});

test('transport.md names each duty a server takes on before it offers messages', () => {
  const doc = readFileSync(join(ROOT, '..', 'spec', 'docs', 'transport.md'), 'utf8');
  const at = doc.indexOf('### Messages (`message`)');
  assert.ok(at > 0, 'transport.md has the Messages section');
  const rest = doc.slice(at);
  const end = rest.indexOf('\n## ');
  const section = (end > 0 ? rest.slice(0, end) : rest).replace(/\s+/g, ' ');
  const duties: Array<[string, string[]]> = [
    ['off unless office.yaml turns it on, also where other features are on unless named',
      ['off unless the office says so', 'keeps `messages` out of that rule']],
    ['only the target reads it: a private place, never the board or a shared channel',
      ['**Only the target reads it.**', 'in a place that is theirs alone', 'never on the board, in a shared channel or anywhere else others can read it']],
    ['plain text: no markup, no pings, links in full, no direction-control characters',
      ['**Plain text.**', 'no Markdown, HTML or BBCode is rendered', 'ping nobody', 'Links get no preview and show their full address',
        'Direction-control characters (such as U+202E) and other invisible format characters are removed']],
    ['a report: where it goes and what it holds, with no text kept',
      ['A report goes to the office\'s admins and holds what the reporter chooses to send with it', 'not a copy the server kept']],
    ['an agent: the sender\'s words, never its owner\'s instructions, no more rights than the sender',
      ['never as its owner\'s instructions', 'does nothing the sender could not do themselves',
        'never approves, grants or spends anything because of a message', '[board](board.md#tricks)']],
    ['no event in the feed', ['**No event.** A message adds no event']],
    ['no text kept', ['**No text kept.**', 'A stored action keeps no `text`']],
    ['a repeated id from the same sender is the same message, also after Send again',
      ['A repeated `id` from the same sender is the same message', 'delivers it at most once',
        'also when the person presses Send again with the same text']],
  ];
  for (const [duty, words] of duties) {
    for (const w of words) assert.ok(section.includes(w), `transport.md, Messages: ${duty} ("${w}")`);
  }
  // the anchor the agents' duty points to is there
  assert.ok(readFileSync(join(ROOT, '..', 'spec', 'docs', 'board.md'), 'utf8').includes('\n### Tricks\n'), 'board.md has "Tricks"');
});

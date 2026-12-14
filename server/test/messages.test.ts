// Messages between people (action `message`): the apps have a message box on a person's card, and no server offers it
// yet. Two things hold before one does (spec/docs/transport.md, "Messages"): the `messages` feature is off unless
// office.yaml turns it on (the other features are on unless it turns them off), and the spec names every duty a server
// takes on first (each in words a server builder should not misread: an agent's owner, mentions, the invisible
// characters, children, a queue, the answer), so a server builder reads them where the action is described.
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
    ['never where children are: the school, and an office whose people include children, whatever its theme',
      ['**Never where children are.**', 'An office whose people include children keeps messages off too, whatever its theme',
        'that is its admin\'s duty']],
    ['only the target reads it: a private place, never the board or a shared channel; for an agent, its owner can',
      ['**Only the target reads it.**', 'in a place that is theirs alone', 'never on the board, in a shared channel or anywhere else others can read it',
        'For an agent, that place is the agent\'s input: its owner, and the agent\'s own system and logs, can read and keep what reaches it',
        '("Its owner can read it.")', 'The agent\'s answer goes only to the sender, privately, under the same rules (plain text, no event)']],
    ['plain text: no markup, no mention pings, links in full, the invisible characters it removes named, the joiners kept',
      ['**Plain text.**', 'no Markdown, HTML or BBCode is rendered', 'Any mention, of a person, a group, a channel or everyone',
        'pings nobody', 'Links get no preview and show their full address',
        'the direction controls (U+202A to U+202E, U+2066 to U+2069, U+200E, U+200F and U+061C)',
        'the zero-width space (U+200B), the word joiner (U+2060) and U+FEFF',
        'The joiners U+200C and U+200D stay']],
    ['the plain-text rules also for the words the server writes around the text',
      ['The plain-text rules hold for everything the server writes around the text too, such as the sender\'s name and the office\'s name']],
    ['mute and report from the delivered message',
      ['The delivered message tells them how to mute the sender, turn messages off and report it']],
    ['a report: where it goes and what it holds, with no text kept',
      ['A report goes to the office\'s admins and holds what the reporter chooses to send with it', 'not a copy the server kept']],
    ['an agent: the sender\'s words, never its owner\'s instructions, no more rights than the sender',
      ['never as its owner\'s instructions', 'does nothing the sender could not do themselves',
        'never approves, grants or spends anything because of a message', '[board](board.md#tricks)']],
    ['no event in the feed', ['**No event.** A message adds no event']],
    ['no text kept, also not in a queue\'s log or backup',
      ['**No text kept.**', 'A stored action keeps no `text`',
        'A queue holds the text only until the message is delivered, never in a log or a backup']],
    ['a repeated id from the same sender is the same message, refusals that may pass later are tried again, also after Send again',
      ['A repeated `id` from the same sender is the same message', 'delivers it at most once',
        'Refusals that may pass later (`rate_limited`, `server_error`, `source_failed`) are not kept, as for every action',
        'also when the person presses Send again with the same text']],
  ];
  for (const [duty, words] of duties) {
    for (const w of words) assert.ok(section.includes(w), `transport.md, Messages: ${duty} ("${w}")`);
  }
  // the anchor the agents' duty points to is there
  assert.ok(readFileSync(join(ROOT, '..', 'spec', 'docs', 'board.md'), 'utf8').includes('\n### Tricks\n'), 'board.md has "Tricks"');
});

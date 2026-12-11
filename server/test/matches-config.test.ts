// The matches read real office.yaml files through the server's own loader (src/config.ts), not configs made by hand:
// the theme as office.yaml names it, the setup's file with a theme added, the world block's values, and the real
// activity records (src/activity/) behind the player stats.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import YAML from 'yaml';
import { loadConfig, type OfficeConfig } from '../src/config.ts';
import { Office } from '../src/office.ts';
import { officeDoc } from '../src/setup.ts';
import { snapshot } from '../src/feed.ts';
import { log } from '../src/log.ts';
import { matchSettings, themeOf } from '../src/matches/settings.ts';
import { specErrors, TestClock } from './helpers.ts';

const SOCCER = `
office:
  id: sunday-club
  name: Sunday Club
  timezone: Europe/Lisbon
  theme: soccer
people:
  - { id: alice, kind: human, name: Alice Example }
  - { id: bob, kind: human, name: Bob Example }
  - { id: carol, kind: human, name: Carol Example }
auth: { type: none }
admins: [alice]
`;
const HOME_AWAY = [{ id: 'home', name: 'Home', colour: '#d64541' }, { id: 'away', name: 'Away', colour: '#2e6fd8' }];

/** Writes office.yaml in a folder of its own and returns its path. */
function file(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'office-wm-config-'));
  writeFileSync(join(dir, 'office.yaml'), text);
  return join(dir, 'office.yaml');
}
const load = (text: string): OfficeConfig => loadConfig(file(text));
/** The office the server makes from the file, and its feed for the admin. */
function open(text: string, at = '2030-01-07T09:00:00Z') {
  log.setLevel('error');
  const path = file(text);
  const office = Office.fromFile(path, { clock: new TestClock(at), dataDir: join(path, '..', 'data') });
  const feed = () => {
    const f = snapshot({ office, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: office.now() }) as any;
    assert.deepEqual(specErrors('feed', f), []);
    return f;
  };
  return { office, feed };
}

test('office.yaml with theme soccer or padel: the matches are on, with the sport\'s defaults', () => {
  const soccer = load(SOCCER);
  assert.equal(themeOf(soccer), 'soccer');
  assert.equal(soccer.office.layout.ref, 'default:soccer_stadium', 'no layout in the file: the theme picks it');
  const s = matchSettings(soccer)!;
  assert.deepEqual([s.sport, s.team_size, s.fill, s.mode, s.bot_level], ['soccer', 5, true, 'balance', 'normal']);
  assert.deepEqual(s.teams, HOME_AWAY);
  assert.deepEqual(s.calendar, [{ day: 'sat', time: '10:00' }]);

  const padel = load(SOCCER.replace('theme: soccer', 'theme: padel'));
  assert.equal(themeOf(padel), 'padel');
  const p = matchSettings(padel)!;
  assert.deepEqual([p.sport, p.team_size, p.fill, p.mode, p.bot_level], ['padel', 2, true, 'balance', 'normal']);
  assert.deepEqual(p.teams, HOME_AWAY);
  assert.deepEqual(p.calendar, [{ day: 'sat', time: '10:00' }]);
  // the object form: the theme is its kind, and the look stays the office's
  const look = load(SOCCER.replace('theme: soccer', 'theme: { kind: padel, sign_text: "PADEL CLUB", accent: "#112233" }'));
  assert.equal(themeOf(look), 'padel');
  assert.equal(matchSettings(look)!.team_size, 2);

  // the office the server makes from the file plays them: the feed has the world's matches and the players' stats
  const { office, feed } = open(SOCCER);
  assert.equal(office.worldMatches.settings()!.sport, 'soccer');
  const f = feed();
  assert.equal(f.matches.world.sport, 'soccer');
  assert.deepEqual(f.matches.world.calendar, [{ day: 'sat', time: '10:00' }]);
  assert.equal(f.scores.alice.stats.overall, 15, 'no activity yet: 15 everywhere');
  assert.ok(f.viewer.can.includes('play_now') && f.viewer.can.includes('practice'));
});

test('office.yaml with the office theme (or none) keeps the matches off; so does features.matches: false', () => {
  const offices = [
    SOCCER.replace('  theme: soccer\n', ''),
    SOCCER.replace('theme: soccer', 'theme: office'),
    SOCCER.replace('theme: soccer', 'theme: { sign_text: "AN OFFICE", accent: "#112233" }'),
  ];
  for (const text of offices) {
    const cfg = load(text);
    assert.equal(themeOf(cfg), 'office', text);
    assert.equal(cfg.office.layout.ref, 'default:studio');
    assert.equal(matchSettings(cfg), null, text);
  }
  const off = load(SOCCER.replace('  theme: soccer\n', '  theme: soccer\n  features: { matches: false }\n'));
  assert.equal(themeOf(off), 'soccer');
  assert.equal(matchSettings(off), null);

  for (const text of [offices[0], SOCCER.replace('  theme: soccer\n', '  theme: soccer\n  features: { matches: false }\n')]) {
    const { office, feed } = open(text);
    assert.equal(office.worldMatches.settings(), null);
    const f = feed();
    assert.equal(f.matches?.world, undefined);
    assert.equal(f.scores.alice.stats, undefined);
    assert.ok(!f.viewer.can.includes('play_now') && !f.viewer.can.includes('practice'));
  }
});

test('the setup\'s office.yaml (it names its layout) with a sport theme added: the sport theme, and its matches', () => {
  const st = {
    v: 1 as const, code: 'X', csrf_key: 'k', sessions: [],
    office: { name: 'Sunday Club', timezone: 'Europe/Lisbon', days: ['sat'], start: '09:00', end: '13:00' },
    github: { account: 'sunday-club', account_type: 'org' as const },
    people: [{ login: 'bob-gh', id: 2, name: 'Bob Example', kind: 'human' as const, cast: 'default:bot-sky' }],
  };
  const doc = officeDoc(st, { login: 'alice-gh', id: 1, name: 'Alice Example', avatar_url: null }, 'https://club.example.test', { api: 'https://api.github.com', hooks: false, webhookSecret: false });
  const layout = (doc.office as Record<string, unknown>).layout;
  assert.deepEqual(layout, { ref: 'default:studio', floors: ['ground'] }, 'what setup.ts writes');
  for (const [theme, sport] of [['soccer', 'soccer'], ['padel', 'padel'], [{ kind: 'soccer', sign_text: 'SUNDAY CLUB' }, 'soccer']] as const) {
    const cfg = load(YAML.stringify({ ...doc, office: { ...(doc.office as object), theme } }));
    // the office's studio gives way to the sport's own ground (world-layout.ts; spec/docs/model.md, Worlds)
    assert.deepEqual(cfg.office.layout, { ref: sport === 'soccer' ? 'default:soccer_stadium' : 'default:padel_club' }, 'the sport\'s own layout');
    assert.equal(themeOf(cfg), sport);
    const s = matchSettings(cfg)!;
    assert.equal(s.sport, sport);
    assert.deepEqual(s.teams, HOME_AWAY);
    assert.deepEqual(s.calendar, [{ day: 'sat', time: '10:00' }]);
  }
  assert.equal(matchSettings(load(YAML.stringify(doc))), null, 'the setup\'s file as it is: an office');
});

test('the world block in office.yaml reaches the matches: teams, bots and calendar', () => {
  const cfg = load(`${SOCCER}world:
  teams:
    mode: split
    list:
      - { id: reds, name: Reds, colour: "#aa0000" }
      - { id: blues, name: Blues, colour: "#0000aa" }
  bots: { fill_to: 7, level: hard }
  calendar:
    - { day: wed, time: "19:30" }
    - { day: sat, time: "10:00" }
`);
  const s = matchSettings(cfg)!;
  assert.deepEqual([s.team_size, s.fill, s.mode, s.bot_level], [7, true, 'split', 'hard']);
  assert.deepEqual(s.teams, [{ id: 'reds', name: 'Reds', colour: '#aa0000' }, { id: 'blues', name: 'Blues', colour: '#0000aa' }]);
  assert.deepEqual(s.calendar, [{ day: 'wed', time: '19:30' }, { day: 'sat', time: '10:00' }]);
  const none = matchSettings(load(`${SOCCER}world:\n  bots: { fill_to: 0 }\n  calendar: []\n`))!;
  assert.deepEqual([none.fill, none.team_size, none.calendar], [false, 11, []], 'no bots: 11 a side; an empty calendar: no weekly match');
  const levels = matchSettings(load(`${SOCCER.replace('theme: soccer', 'theme: padel')}world:\n  bots: { level: easy }\n`))!;
  assert.deepEqual([levels.team_size, levels.bot_level, levels.mode], [2, 'easy', 'balance']);
});

test('the player stats read the real activity records; a demo world (made-up people) gets made-up activity', () => {
  const { office, feed } = open(SOCCER);
  const run = (date: string) => ({ date, active_minutes: 60, sessions: [{ kind: 'running', minutes: 60 }] });
  // the phone's data counts in full; a photo's minutes count 70% (the sport rules' percent.photo)
  office.activity.save('alice', 'health_connect', ['2030-01-01', '2030-01-02', '2030-01-03', '2030-01-04', '2030-01-05', '2030-01-06'].map(run));
  office.activity.save('bob', 'photo', [run('2030-01-06')]);
  const f = feed();
  const stats = (p: string) => f.scores[p].stats;
  assert.deepEqual([stats('alice').minutes, stats('alice').active_days, stats('alice').as_of], [360, 6, '2030-01-07']);
  assert.ok(stats('alice').overall > stats('bob').overall && stats('bob').overall > 15, JSON.stringify([stats('alice'), stats('bob')]));
  assert.deepEqual([stats('bob').minutes, stats('bob').active_days], [42, 1], 'the counted minutes, not the raw ones');
  assert.deepEqual([stats('carol').overall, stats('carol').minutes], [15, 0]);

  // demo.seeder: nobody sends activity, so each made-up person gets steady made-up habits (their stats differ)
  const demo = open(`${SOCCER}demo: { seeder: true }\n`).feed();
  const overall = ['alice', 'bob', 'carol'].map((p) => demo.scores[p].stats.overall);
  assert.ok(new Set(overall).size > 1 && overall.every((x: number) => x > 15), JSON.stringify(overall));
});

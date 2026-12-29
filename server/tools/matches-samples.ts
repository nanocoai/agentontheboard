#!/usr/bin/env node
// Writes the spec's sample feeds of a soccer world and a padel world (spec/v0/examples/feed.soccer.sample.json and
// feed.padel.sample.json) from the server's own engines, so the apps can draw from real timelines. Their tanks are in them
// too (flight.ts): the soccer club had its first Cup Night, and in the padel club somebody has just rung the bell. The
// people, their activity and the clock are made up and fixed: the same engine writes the same files (a test checks that
// they are current).
//
//   node tools/matches-samples.ts        (writes both files)
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { loadConfig } from '../src/config.ts';
import { Office } from '../src/office.ts';
import { snapshot } from '../src/feed.ts';
import { log } from '../src/log.ts';
import { THEME_LAYOUT } from '../src/world.ts';
import { setActivityReader, demoActivity } from '../src/matches/activity.ts';

type Doc = Record<string, any>;
/** Somebody moved today, and a teammate says so: the points come from the server's own scorer. */
function moved(o: Office, person: string, minutes: number): void {
  const day = o.activity.today(o.now());
  o.activity.put(person, day, 'peer', minutes, []);
  if (o.activity.score(person, day)) o.changed(['activity', 'scores']);
}
const NAMES = ['Ana', 'Ben', 'Cleo', 'Dev', 'Eva', 'Finn', 'Gil'];
const EXAMPLES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'spec', 'v0', 'examples');

class Clock { t: number; constructor(iso: string) { this.t = Date.parse(iso); } now(): number { return this.t; } set(iso: string): void { this.t = Date.parse(iso); } }

function sampleWorld(sport: 'soccer' | 'padel', people: number, world: Doc, run: (o: Office, c: Clock) => void): Doc {
  const dir = mkdtempSync(join(tmpdir(), 'office-sample-'));
  try {
    const ids = NAMES.slice(0, people).map((n) => n.toLowerCase());
    const cfg = {
      office: { id: `${sport}-sample`, name: sport === 'soccer' ? 'FC Sample' : 'Sample Padel Club', theme: sport, timezone: 'Europe/Lisbon', work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '17:00' }, layout: { ref: THEME_LAYOUT[sport] } },
      people: ids.map((id, i) => ({ id, kind: 'human', name: NAMES[i] + ' Sample', avatar: { cast: `default:bot-${['mint', 'coral', 'sky', 'gold', 'violet', 'blue'][i % 6]}` } })),
      auth: { type: 'none' }, admins: [ids[0]], sources: [],
    };
    writeFileSync(join(dir, 'office.yaml'), YAML.stringify(cfg));
    log.setLevel('error');
    const clock = new Clock('2030-01-10T12:00:00Z');
    const o = new Office(loadConfig(join(dir, 'office.yaml')), { clock, dataDir: join(dir, 'data') });
    const c = o.cfg as unknown as Doc;
    // the theme where the world server's loader puts it (cfg.world.theme), with the world block; the layout is the
    // sport's own, as the loader sends for a sport world (world-layout.ts). office.theme above makes the loader pick
    // the sport rules preset, as a real sport world's does: sport levels and coins, and no Ask why (feed.ts SPORT_OFF)
    c.world = { theme: sport, ...world };
    setActivityReader(o, (p, from, to) => demoActivity('sample', p, from, to));
    o.tick();
    run(o, clock);
    const f = snapshot({ office: o, viewer: { person: ids[0], member: true, admin: true }, base: 'https://club.example', now: o.now() }) as Doc;
    o.close();
    // only what the matches and the tank add: the scores keep their numbers and stats (no history), the matches their
    // world, and What's new its line for each match that ended
    const scores: Doc = {};
    for (const [p, s] of Object.entries(f.scores as Doc)) scores[p] = { xp: s.xp, coins: s.coins, level: s.level, stats: s.stats };
    return {
      spec: f.spec, generated_at: f.generated_at, cursor: f.cursor, viewer: f.viewer,
      office: { id: f.office.id, name: f.office.name, timezone: f.office.timezone, layout: f.office.layout, features: { flight: f.office.features.flight }, rules: { flight: f.office.rules.flight } },
      people: (f.people as Doc[]).map((p) => ({ id: p.id, kind: p.kind, name: p.name, avatar: p.avatar })),
      scores, matches: { world: f.matches.world }, live: { courts: f.live.courts }, flight: f.flight, whats_new: f.whats_new,
    };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** The two sample feeds, by file name. */
export function samples(): Record<string, Doc> {
  // soccer, 5 a side: 7 people and bots. A Play now match was played; the Saturday match is on, a minute in.
  const soccer = sampleWorld('soccer', 7, { teams: { mode: 'balance', list: [{ id: 'reds', name: 'Reds', colour: '#d64541' }, { id: 'blues', name: 'Blues', colour: '#2e6fd8' }] } }, (o, c) => {
    for (const p of ['ana', 'ben', 'dev']) moved(o, p, 60);
    for (const p of ['ana', 'cleo']) o.watchers.set(p, 1);
    o.flight.settle(); o.flight.launch('ana', o.now()); o.watchers.clear();
    c.set('2030-01-11T18:00:00Z');
    o.worldMatches.playNow('ana', o.now());
    moved(o, 'eva', 45);
    c.set('2030-01-11T18:10:00Z'); o.tick();
    c.set('2030-01-12T10:01:00Z'); o.tick();
    o.courts = [{ id: 'open', seats: ['ana', null, null, null, 'ben', 'cleo', null, null], score: [2, 1] }];
  });
  // padel: 5 people in two teams, one on the bench. The Saturday match was played.
  const padel = sampleWorld('padel', 5, { teams: { mode: 'balance', list: [{ id: 'sun', name: 'Sun', colour: '#f2a541' }, { id: 'sea', name: 'Sea', colour: '#2e86c1' }] } }, (o, c) => {
    c.set('2030-01-12T10:00:01Z'); o.tick();
    c.set('2030-01-12T10:30:00Z'); o.tick();
    for (const p of ['ben', 'cleo', 'eva']) moved(o, p, 50);
    o.flight.launch('ben', o.now());
    o.courts = [{ id: 'open', seats: ['ana', null, 'ben', 'cleo'], score: [3, 2] }, { id: 'bet:m_4f1c2a90', seats: ['dev', null, null, null], score: [0, 0], waiting: true }];
  });
  return { 'feed.soccer.sample.json': soccer, 'feed.padel.sample.json': padel };
}

/** JSON text with the invisible direction characters of its strings written as escapes (the isolate around a name
 *  in a sentence, a direction mark: one-line.ts), so a reader of the file sees them. */
export const visibleMarks = (json: string): string => json.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
/** JSON on one line, with a space after each comma and colon. */
function line(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(line).join(', ') + ']';
  if (v && typeof v === 'object') return '{' + Object.entries(v as Doc).map(([k, x]) => `${JSON.stringify(k)}: ${line(x)}`).join(', ') + '}';
  return visibleMarks(JSON.stringify(v));
}
/** JSON with what fits on a line on one line (a timeline's moment, a player), the rest spread out. */
export function pretty(v: unknown, pad = ''): string {
  const flat = line(v);
  if (v === null || typeof v !== 'object' || flat.length + pad.length <= 120) return flat;
  const inner = pad + '  ';
  if (Array.isArray(v)) return '[\n' + v.map((x) => inner + pretty(x, inner)).join(',\n') + '\n' + pad + ']';
  return '{\n' + Object.entries(v as Doc).map(([k, x]) => `${inner}${JSON.stringify(k)}: ${pretty(x, inner)}`).join(',\n') + '\n' + pad + '}';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [name, doc] of Object.entries(samples())) {
    writeFileSync(join(EXAMPLES, name), pretty(doc) + '\n');
    console.log('wrote', join('spec', 'v0', 'examples', name));
  }
}

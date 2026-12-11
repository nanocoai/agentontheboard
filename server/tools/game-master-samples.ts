#!/usr/bin/env node
// Writes the spec's samples of the Game Master (spec/v0/examples/feed.game-master.sample.json and
// board.game-master.sample.json) from the server itself: a made-up soccer world's week of activity and its Saturday
// match (seven people: Reds against Blues), the Monday thread with the summary (the template's text: no AI here) and
// the new week's challenges, and a challenge completed on the Tuesday. The people, their activity and the clock are
// made up and fixed, and the board's random ids are swapped for fixed ones: the same server writes the same files (a
// test checks that they are current).
//
//   node tools/game-master-samples.ts        (writes both files)
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { loadConfig } from '../src/config.ts';
import { Office } from '../src/office.ts';
import { snapshot } from '../src/feed.ts';
import { Board } from '../src/board/board.ts';
import { log } from '../src/log.ts';
import { pretty } from './matches-samples.ts';

type Doc = Record<string, any>;
const EXAMPLES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'spec', 'v0', 'examples');
const NAMES = ['Ana', 'Ben', 'Cleo', 'Dev', 'Eva', 'Finn', 'Gil'];
/** Each one's active minutes from Monday 7 to Sunday 13 January (health_connect). */
const WEEK: number[][] = [[60, 45, 0, 50, 30, 75, 40], [30, 0, 25, 0, 45, 60, 0], [0, 20, 0, 35, 0, 50, 15], [15, 0, 0, 0, 10, 60, 0], [0, 0, 0, 0, 0, 0, 0], [0, 30, 0, 0, 25, 0, 0], [20, 0, 0, 0, 0, 40, 0]];

class Clock { t: number; constructor(iso: string) { this.t = Date.parse(iso); } now(): number { return this.t; } set(iso: string): void { this.t = Date.parse(iso); } }

/** Both samples, by file name. */
export function samples(): Record<string, Doc> {
  const dir = mkdtempSync(join(tmpdir(), 'office-gm-sample-'));
  try {
    const ids = NAMES.map((n) => n.toLowerCase());
    const cfg = {
      office: { id: 'fc-sample', name: 'FC Sample', timezone: 'Europe/Lisbon', theme: 'soccer', work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '17:00' } },
      world: { teams: { mode: 'balance', list: [{ id: 'reds', name: 'Reds', colour: '#d64541' }, { id: 'blues', name: 'Blues', colour: '#2e6fd8' }] } },
      people: ids.map((id, i) => ({ id, kind: 'human', name: `${NAMES[i]} Sample`, joined_at: '2029-12-01T00:00:00Z', avatar: { cast: `default:bot-${['mint', 'coral', 'sky', 'gold', 'violet', 'blue'][i % 6]}` } })),
      auth: { type: 'none' }, admins: [ids[0]], sources: [],
    };
    writeFileSync(join(dir, 'office.yaml'), YAML.stringify(cfg));
    log.setLevel('error');
    const clock = new Clock('2030-01-07T08:00:00Z');
    const o = new Office(loadConfig(join(dir, 'office.yaml')), { clock, dataDir: join(dir, 'data') });
    o.gm.ai = null;
    // Monday 09:00: the first thread (no summary: the Game Master started this week)
    clock.set('2030-01-07T09:00:00Z'); o.tick();
    // each evening, each phone sends its day
    for (let d = 0; d < 7; d++) {
      const date = `2030-01-${String(7 + d).padStart(2, '0')}`;
      clock.set(`${date}T21:00:00Z`);
      ids.forEach((p, i) => { if (WEEK[i][d]) o.activity.save(p, 'health_connect', [{ date, active_minutes: WEEK[i][d] }]); });
      o.tick();
      // the Saturday match (the soccer calendar's, at 10:00)
      if (d === 5) { clock.set('2030-01-12T10:00:01Z'); o.tick(); clock.set('2030-01-12T10:30:00Z'); o.tick(); }
    }
    // Monday 09:00: the summary of the week, and the new challenges
    clock.set('2030-01-14T09:00:00Z'); o.tick();
    const thread = o.gm.weekRow('2030-01-14')!.thread;
    // Tuesday: Ana's minutes pass this week's minutes challenge
    clock.set('2030-01-15T20:00:00Z');
    o.activity.save('ana', 'health_connect', [{ date: '2030-01-14', active_minutes: 90 }, { date: '2030-01-15', active_minutes: 90 }]);
    o.tick();
    const viewer = { person: 'ben', member: true, admin: false };
    const f = snapshot({ office: o, viewer, base: 'https://fc.example', now: o.now() }) as Doc;
    const t = new Board(o).thread({ viewer, base: 'https://fc.example' }, thread);
    // the board's random ids, as fixed ones
    const fixed = new Map<string, string>([[thread, 't_GameMaster01']]);
    t.posts.forEach((p, i) => fixed.set(p.id, `r_GameMaster0${i + 1}`));
    const swap = (d: unknown): Doc => JSON.parse([...fixed].reduce((s, [a, b]) => s.split(a).join(b), JSON.stringify(d)));
    o.close();
    return {
      'feed.game-master.sample.json': swap({
        spec: f.spec, generated_at: f.generated_at, cursor: f.cursor, viewer: f.viewer,
        office: { id: f.office.id, name: f.office.name, timezone: f.office.timezone, layout: f.office.layout },
        people: (f.people as Doc[]).map((p) => ({ id: p.id, kind: p.kind, name: p.name })),
        game_master: f.game_master,
      }),
      'board.game-master.sample.json': swap(t),
    };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [name, doc] of Object.entries(samples())) {
    writeFileSync(join(EXAMPLES, name), pretty(doc) + '\n');
    console.log('wrote', join('spec', 'v0', 'examples', name));
  }
}

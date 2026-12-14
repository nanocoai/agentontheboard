#!/usr/bin/env node
// Writes the matches of the app's soccer club demo (client/demo/soccer.json) from the server's own engine, so the
// demo shows the timelines and numbers a real server sends: matches.world (the teams, their bots, the calendar, the
// next match and the played ones with their timelines), the played ones' lines in whats_new, and each player's stats
// in scores.<id>.stats. The engine plays for the demo's own world: its id (the bots' names come from it), its people
// (their activity is a demo server's, from the world's id), its two teams as the demo has them (fixed by an admin) and
// its calendar, up to the demo's clock (generated_at). The rest of the demo stays as it is. The same engine writes the
// same file (a test checks that it is current).
//
//   node tools/soccer-demo.ts        (rewrites client/demo/soccer.json)
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { loadConfig } from '../src/config.ts';
import { Office } from '../src/office.ts';
import { snapshot } from '../src/feed.ts';
import { log } from '../src/log.ts';
import { setActivityReader, demoActivity } from '../src/matches/activity.ts';
import { visibleMarks } from './matches-samples.ts';

type Doc = Record<string, any>;
export const DEMO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'demo', 'soccer.json');
/** The engine starts this long before the demo's clock: the weekly matches of the week before it are played. */
const WEEK = 7 * 24 * 3600 * 1000;

class Clock { t: number; constructor(t: number) { this.t = t; } now(): number { return this.t; } }

/** The demo with its matches played by the engine (a new document; `demo` is not changed). */
export function soccerDemo(demo: Doc): Doc {
  const out = structuredClone(demo) as Doc;
  const dir = mkdtempSync(join(tmpdir(), 'office-soccer-demo-'));
  try {
    const people = (demo.people as Doc[]).filter((p) => p.kind === 'human');
    const ids = people.map((p) => String(p.id));
    const world = demo.office.world as Doc;
    const cfg = {
      office: { id: demo.office.id, name: demo.office.name, timezone: demo.office.timezone, work_hours: { days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '17:00' }, layout: demo.office.layout },
      people: people.map((p) => ({ id: p.id, kind: 'human', name: p.name, avatar: { cast: p.avatar.cast } })),
      auth: { type: 'none' }, admins: [ids[0]], sources: [],
    };
    writeFileSync(join(dir, 'office.yaml'), YAML.stringify(cfg));
    log.setLevel('error');
    const now = Date.parse(demo.generated_at);
    const clock = new Clock(now - WEEK);
    const o = new Office(loadConfig(join(dir, 'office.yaml')), { clock, dataDir: join(dir, 'data') });
    // the world block where the world server's loader puts it (cfg.world, with its theme), as matches-samples.ts does
    (o.cfg as unknown as Doc).world = { theme: 'soccer', teams: world.teams, bots: world.bots, calendar: world.calendar };
    // a demo server's activity (the world's own made-up habits), and the demo's two teams, fixed as an admin does
    setActivityReader(o, (p, from, to) => demoActivity(demo.office.id, p, from, to));
    const teams: Record<string, string> = {};
    for (const t of demo.matches.world.teams as Doc[]) for (const p of t.people as string[]) teams[p] = t.id;
    o.store.setKv('wm:teams', teams);
    o.store.setKv('wm:mode', 'split');
    o.tick();
    clock.t = now;
    o.tick();
    const f = snapshot({ office: o, viewer: { person: demo.viewer.person, member: true, admin: false }, base: 'https://club.example', now }) as Doc;
    o.close();
    out.matches = { ...out.matches, world: f.matches.world };
    const own = (demo.whats_new as Doc[]).filter((n) => n.kind !== 'match');
    out.whats_new = [...(f.whats_new as Doc[]), ...own].sort((a, b) => String(b.at).localeCompare(String(a.at)));
    for (const [p, s] of Object.entries(f.scores as Doc)) if (out.scores[p] && s.stats) out.scores[p].stats = s.stats;
    return out;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** The demo as the file has it: two-space JSON. */
export const demoText = (doc: Doc): string => visibleMarks(JSON.stringify(doc, null, 2)) + '\n';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(DEMO, demoText(soccerDemo(JSON.parse(readFileSync(DEMO, 'utf8')))));
  console.log('wrote client/demo/soccer.json');
}

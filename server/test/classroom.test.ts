// A classroom (theme school: spec/docs/model.md, Worlds; docs/worlds.md, "Worlds that are not finished"): the
// classroom's layout, the
// office's rules (its board) with the class's names on the office's ladders, its features as its demo has them, its
// teacher in the feed and in discovery, and its pages in a class's words. The office and the clubs keep theirs. Made-up
// people (test/helpers.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { BASE_CONFIG, testOffice, tempConfig, specErrors } from './helpers.ts';
import { Browser } from './browser.ts';
import { loadConfig, ConfigError } from '../src/config.ts';
import { snapshot } from '../src/feed.ts';
import { discovery, serve, officeApp, startServer } from '../src/http.ts';
import { joinPage } from '../src/pages.ts';
import { adminPage } from '../src/admin.ts';
import { brandText, clubWord, isSportWorld, speaksAsClub } from '../src/brand.ts';
import { CLASS_LEVEL_NAMES, CLASS_LEVEL_XP, CLASS_OFFICE_LEVEL_NAMES } from '../src/world.ts';
import { weekChallenges } from '../src/gm/challenges.ts';
import { leagueDoc } from '../src/activity/league.ts';
import type { Office } from '../src/office.ts';

const CLASS = { office: { name: 'Sunflower Class', theme: 'school' } };
const feedOf = (office: Office, person = 'bob') => snapshot({ office, viewer: { person, member: true, admin: false }, base: 'http://localhost', now: office.now() }) as any;
/** A page's words, without its tags, styles and scripts. */
const words = (html: string): string => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const refused = (over: Record<string, unknown>, want: RegExp): void =>
  assert.throws(() => loadConfig(tempConfig(over)), (e: unknown) => e instanceof ConfigError && want.test(e.message), JSON.stringify(over));

test('a classroom draws the classroom, plays by the office\'s rules with the class\'s names, and has its demo\'s features', () => {
  const { office } = testOffice({ ...CLASS, sources: [] });
  assert.equal(office.cfg.world.theme, 'school');
  assert.equal(office.cfg.office.layout.ref, 'school:classroom', 'the studio the test config names gives way to the classroom');
  assert.equal(office.cfg.rules.preset, 'office');
  assert.equal(office.cfg.rules.sport, undefined);
  assert.deepEqual([office.cfg.world.teams, office.cfg.world.bots, office.cfg.world.calendar], [undefined, undefined, undefined]);
  // the class's names on both ladders: a child's steps are a few stars, the class's have the office's numbers
  const plain = testOffice().office.cfg.rules;
  assert.deepEqual(office.cfg.rules.levels.map((l) => l.xp), CLASS_LEVEL_XP);
  assert.equal(CLASS_LEVEL_XP.length, plain.levels.length);
  assert.deepEqual(office.cfg.rules.levels.map((l) => l.name), CLASS_LEVEL_NAMES);
  assert.deepEqual(office.cfg.rules.office_levels.levels.map((l) => l.score), plain.office_levels.levels.map((l) => l.score));
  assert.deepEqual(office.cfg.rules.office_levels.levels.map((l) => l.name), CLASS_OFFICE_LEVEL_NAMES);
  assert.deepEqual(office.cfg.rules.waits, { ...plain.waits, per_hour: 0, cap: 0, cap_shared: 0 }, 'an ask waits as in an office, but it costs nobody a point');
  assert.equal(office.cfg.rules.earn.task_done.xp_from, 'stars', 'a finished task gives the stars the teacher gave it');
  assert.equal(office.cfg.rules.earn.fast_answer.xp, plain.earn.fast_answer.xp);
  // coins are few, so that a star counts: two packs to begin with, one a week, one on Globe Day. office.yaml's own win
  const gifts = (o: Office): unknown[] => [o.cfg.rules.gifts.welcome?.coins, o.cfg.rules.gifts.welcome?.text, o.cfg.rules.gifts.weekly?.coins, o.cfg.rules.flight.gift];
  const silent = (over: Record<string, unknown>): Office => { // the test config names its gifts: here it says nothing of rules
    const file = tempConfig(over);
    writeFileSync(file, readFileSync(file, 'utf8').replace(/^rules:\n(?: .*\n)+/m, ''));
    return { cfg: loadConfig(file) } as Office;
  };
  assert.deepEqual(gifts(silent(CLASS)), [10, 'Welcome to the class', 5, 5]);
  assert.deepEqual(gifts(silent({})), [100, 'Welcome to the office', 50, 15]);
  const own = testOffice({ ...CLASS, sources: [], rules: { gifts: { welcome: { coins: 30 }, weekly: null }, flight: { gift: 0 }, levels: [{ xp: 0, name: 'One' }, { xp: 5, name: 'Two' }] } }).office;
  assert.deepEqual([own.cfg.rules.gifts.welcome?.coins, own.cfg.rules.gifts.weekly, own.cfg.rules.flight.gift, own.cfg.rules.levels[1]], [30, null, 0, { xp: 5, name: 'Two' }]);
  // the feed: the world block with its teacher, the class's names, the demo's features, valid by the spec
  const f = feedOf(office);
  assert.deepEqual(f.office.world, { theme: 'school', players: 3, full: false, activity: false, teacher: 'alice' });
  assert.equal(f.office.layout.ref, 'school:classroom');
  assert.equal(f.office.levels[0].name, 'Seedling');
  assert.equal(f.office.rules.office_levels[1].name, 'Busy bees');
  assert.deepEqual(f.office.features, { shop: true, collectibles: false, matches: false, focus_rooms: false, smack: false, hello: true, claps: true, replies: true, whats_new: true, ask_why: false, flight: true, walk: true, tasks: true, homes: false, pings: false, looks: false, pull_requests: false });
  assert.deepEqual(specErrors('feed', f), []);
  assert.equal(f.matches, undefined, 'no matches in a classroom');
  // a person's character is the server's as in every world (the apps draw the class): the default pack's
  assert.equal(f.people.find((p: any) => p.id === 'alice').avatar.cast, 'default:bot-mint');
  // the office and the clubs keep theirs
  const o = feedOf(testOffice({ sources: [] }).office), padel = feedOf(testOffice({ office: { theme: 'padel' } }).office);
  assert.equal(o.office.levels[0].name, 'Intern');
  assert.equal(o.office.world.teacher, undefined);
  assert.equal(padel.office.world.teacher, undefined);
  assert.deepEqual([o.office.features.collectibles, o.office.features.matches, o.office.features.focus_rooms, o.office.features.smack, o.office.features.ask_why], [true, true, true, true, true]);
  assert.deepEqual([padel.office.features.collectibles, padel.office.features.matches, padel.office.features.smack, padel.office.features.ask_why], [true, true, true, false]);
  assert.equal(padel.office.features.pull_requests, undefined, 'a club says nothing of pull requests');
});

test('a classroom\'s own choices win: features, levels and its layout, and a layout made for another world gives way', () => {
  const own = testOffice({ ...CLASS, office: { ...CLASS.office, features: { matches: true, smack: true } }, rules: { levels: [{ xp: 0, name: 'One' }, { xp: 10, name: 'Two' }] } }).office;
  const f = feedOf(own);
  assert.deepEqual([f.office.features.matches, f.office.features.smack, f.office.features.collectibles], [true, true, false]);
  assert.deepEqual(own.cfg.rules.levels.map((l) => l.name), ['One', 'Two']);
  assert.equal(own.cfg.rules.office_levels.levels[0].name, 'Seedlings', 'a ladder the config does not list keeps the class\'s names');
  assert.equal(testOffice({ office: { ...CLASS.office, layout: { ref: 'school:classroom' } } }).office.cfg.office.layout.ref, 'school:classroom');
  assert.equal(testOffice({ office: { ...CLASS.office, layout: { ref: 'default:soccer_stadium' } } }).office.cfg.office.layout.ref, 'school:classroom');
  // the object form of the theme (an office's look) names the school too
  assert.equal(testOffice({ office: { name: 'Sunflower Class', theme: { kind: 'school', sign_text: 'SUNFLOWER CLASS' } } }).office.cfg.world.theme, 'school');
});

test('the teacher: office.yaml\'s world.teacher, else its first admin; a teacher only in a classroom, and never the sport rules', () => {
  assert.equal(testOffice({ ...CLASS, world: { teacher: 'carol' } }).office.cfg.world.teacher, 'carol');
  assert.equal(feedOf(testOffice({ ...CLASS, world: { teacher: 'carol' } }).office).office.world.teacher, 'carol');
  assert.equal(testOffice({ ...CLASS, admins: ['bob', 'alice'] }).office.cfg.world.teacher, 'bob');
  // no admin who is a person here: no teacher (the apps then show the class alone)
  const none = testOffice({ ...CLASS, admins: [] }).office;
  assert.equal(none.cfg.world.teacher, undefined);
  assert.equal(feedOf(none).office.world.teacher, undefined);
  assert.deepEqual(specErrors('feed', feedOf(none)), []);
  refused({ ...CLASS, world: { teacher: 'nobody' } }, /^world\.teacher: nobody is no person of the class/);
  refused({ ...CLASS, world: { teacher: 'alice-bot' } }, /^world\.teacher: alice-bot is no person of the class/);
  refused({ world: { teacher: 'alice' } }, /^world\.teacher: only a classroom \(theme school\) has a teacher/);
  refused({ office: { theme: 'padel' }, world: { teacher: 'alice' } }, /^world\.teacher: only a classroom/);
  refused({ ...CLASS, rules: { preset: 'sport' } }, /^rules\.preset: a classroom \(theme school\) plays by the office's rules/);
  refused({ ...CLASS, world: { teacher: 'Not An Id' } }, /office\.yaml is not valid/);
  // a classroom counts no activity, so its Game Master has no challenges
  assert.deepEqual(weekChallenges('school', '2026-12-07', testOffice(CLASS).office.activity.rules, false), []);
});

test('discovery says a classroom before anyone signs in, valid by the spec', () => {
  const { office } = testOffice(CLASS);
  const d = discovery(office, 'https://class.example.com') as any;
  assert.deepEqual(d.office.world, { theme: 'school' });
  assert.deepEqual(specErrors('discovery', d), []);
});

test('a classroom\'s words: its pages speak as a club\'s, with the class\'s nouns; the office and the clubs keep theirs', () => {
  assert.deepEqual(['office', 'soccer', 'padel', 'school'].map((t) => [speaksAsClub(t), isSportWorld(t), clubWord(t)]),
    [[false, false, 'club'], [true, true, 'club'], [true, true, 'club'], [true, false, 'class']]);
  assert.equal(brandText({ office: { name: 'Sunflower Class' }, world: { theme: 'school' } }), 'Sunflower Class');
  assert.equal(brandText({ office: { name: 'Northwind' }, world: { theme: 'office' } }), 'Agent Office');
  const base = 'https://class.example.com', home = 'https://app.example.com/w/sunflower';
  const hosted = joinPage({ nonce: 'n', office: 'Sunflower Class', base, theme: 'school', home });
  assert.doesNotMatch(hosted, /<p class="brand">/, 'the page names the class, not the product');
  assert.match(hosted, /<p class="lead">Your class: a fast answer on its board, and an approval you are asked for, earn points\.<\/p>/);
  assert.match(hosted, /<label for="addr">Class address<span/);
  // the app keeps its name (Open in Agent Office); no other word of an office or a club
  assert.doesNotMatch(words(hosted).replaceAll('Agent Office', ''), /\boffice|\bclub/i);
  assert.match(joinPage({ nonce: 'n', office: 'Sunflower Class', base, theme: 'school' }), /<p class="lead">Your class: see who is here, and what is waiting for you\.<\/p>/);
  const admin = adminPage('n', { office: { name: 'Sunflower Class' }, world: { theme: 'school' } });
  assert.match(admin, /<p class="brand">Sunflower Class<\/p>/);
  assert.match(admin, /<h1>Admin<\/h1>/);
  assert.match(admin, /<h2>Invite your class<\/h2>/);
  assert.match(admin, /school: 'Classroom'/, 'the World card names the kind');
  assert.match(adminPage('n', { office: { name: 'Padel Pals' }, world: { theme: 'padel' } }), /<h2>Invite friends<\/h2>/);
  assert.match(adminPage('n', { office: { name: 'Northwind' }, world: { theme: 'office' } }), /<h2>Invite your team<\/h2>/);
});

test('a classroom\'s board is the office\'s (no activity, no proofs), under the class\'s name; its browser page says the world', async () => {
  const t = testOffice({ ...CLASS, people: [...BASE_CONFIG.people], server: { port: 0 } });
  const s = await startServer(t.office, { port: 0, host: '127.0.0.1' });
  try {
    const page = await (await fetch(`${s.url}/board`, { headers: { 'x-office-as': 'bob' } })).text();
    assert.match(page, /<p class="brand">Sunflower Class<\/p>/);
    assert.doesNotMatch(page, /Add activity|Post a proof|<section class="card my"/);
    assert.match(page, /Start a thread|New thread/);
  } finally { await s.close(); t.office.close(); }
  const { office } = testOffice(CLASS);
  const srv = await serve(officeApp(office, { play: () => null }), { port: 0, host: '127.0.0.1' });
  try {
    const none = await new Browser().req(`${srv.url}/play`);
    assert.equal(none.status, 404);
    assert.match(none.body, /This world does not open in a browser yet\. Open it in the app\./);
  } finally { await srv.close(); office.close(); }
});

test('a classroom\'s shop has no focus rooms and no friendly games', () => {
  const cls = testOffice(CLASS).office.cfg.shop, padel = testOffice({ office: { theme: 'padel' } }).office.cfg.shop, office = testOffice().office.cfg.shop;
  assert.deepEqual([cls.matches.friendly, padel.matches.friendly, office.matches.friendly], [false, true, false]);
  assert.equal(cls.rooms.list.length, 0);
  assert.ok(office.rooms.list.length > 0);
});

test('a classroom answers the hosting service\'s League token as an office does: its theme, nothing counted, valid by the spec', () => {
  // (a hosting service asks neither an office nor a classroom: its League ranks only the clubs; the spec keeps the
  // theme so that this answer of the world's own server is valid)
  const { office } = testOffice(CLASS);
  const doc = leagueDoc(office) as any;
  assert.deepEqual(specErrors('league', doc), []);
  assert.equal(doc.world.theme, 'school');
  assert.equal(doc.activity, false);
  assert.deepEqual([doc.week.points, doc.season.points, doc.season.active_players], [0, 0, 0]);
  office.close();
});

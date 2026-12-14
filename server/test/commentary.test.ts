// The Game Master's match commentary (spec/docs/game-master.md, Match commentary): the key moments of a world match,
// their facts (short names; never an id or a time) and the template's line for each; the AI service's colour, asked
// for on the Game Master's tick once a world day with no names and no facts of a match, checked sentence by sentence
// and added after the template's facts when a match starts; the lines, kept then, never change after. The feed's
// commentary validates against the spec. Made-up people; no AI and no key: the "AI service" is a small server here.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { testOffice, specErrors } from './helpers.ts';
import { snapshot } from '../src/feed.ts';
import { adminEdit, adminState } from '../src/admin.ts';
import { Actions } from '../src/actions.ts';
import { log } from '../src/log.ts';
import { setActivityReader } from '../src/matches/activity.ts';
import { addDays, type DayActivity } from '../src/matches/stats.ts';
import { getMatch, type LineupPlayer, type MatchRow } from '../src/matches/store.ts';
import { simulateSoccer, type SoccerRole } from '../src/matches/soccer.ts';
import { simulatePadel, type PadelRole } from '../src/matches/padel.ts';
import { shortNames } from '../src/gm/names.ts';
import { GENDERED } from '../src/gm/texts.ts';
import { KEEP_DAYS } from '../src/gm/commentary.ts';
import {
  COLOUR_MAX, COLOURS_ASKED, COLOURS_PER_SLOT, LINE_GAP, LINES_MAX, SLOTS, checkColour, checkColours, colourRequest, commentaryFacts, commentaryLines, keyMoments,
  slotOf, templateCommentary, templateLine, type ColourPool, type CommentaryFacts, type MomentFacts, type Sport,
} from '../src/gm/commentary-texts.ts';


// ---- matches made here, from the simulators ----
const st = (o: number) => ({ stamina: o, speed: o, power: o, form: o, overall: o });
/** Made-up players: two with the same first name (short names "Ana S." and "Ana T."), a name in a script without
 *  capitals, one with an accent and an apostrophe. */
const PEOPLE = [
  { id: 'p1', name: 'Ana Silva' }, { id: 'p2', name: 'Ana Torres' }, { id: 'p3', name: 'Ben Okafor' }, { id: 'p4', name: 'Seán O\'Neill' },
  { id: 'p5', name: 'דנה כהן' }, { id: 'p6', name: 'Chloé Martin' }, { id: 'p7', name: 'Dov Levi' }, { id: 'p8', name: 'Eli Brown' },
];
const WORLD = { name: 'Riverside FC', theme: 'soccer' };
const side = (team: string, name: string, players: LineupPlayer[]) => ({ team, name, players, bench: [] });

/** A match as the store keeps it: Reds against Blues, people and bots, its timeline from the simulator. */
function made(sport: 'soccer' | 'padel', seed: number, format: Record<string, unknown> = {}): MatchRow {
  let home: LineupPlayer[], away: LineupPlayer[], timeline: unknown[];
  if (sport === 'soccer') {
    const roles: SoccerRole[] = ['gk', 'def', 'mid', 'fwd', 'fwd'];
    home = roles.map((role, i) => (i < 4 ? { id: PEOPLE[i].id, role, stats: st(35 + 9 * i) } : { id: 'bot:h4', bot: true, name: 'Robo', role, stats: st(50) }));
    away = roles.map((role, i) => (i < 3 ? { id: PEOPLE[4 + i].id, role, stats: st(40 + 8 * i) } : { id: `bot:a${i}`, bot: true, name: i === 3 ? 'Pal' : 'Zed', role, stats: st(45) }));
    const of = (s: LineupPlayer[]) => s.map((p) => ({ id: p.id, role: p.role as SoccerRole, stats: p.stats }));
    timeline = simulateSoccer({ home: of(home), away: of(away), seed }).timeline;
  } else {
    home = [{ id: 'p1', role: 'right', stats: st(50) }, { id: 'p5', role: 'left', stats: st(55) }];
    away = [{ id: 'p2', role: 'right', stats: st(52) }, { id: 'bot:a1', bot: true, name: 'Pal', role: 'left', stats: st(53) }];
    const of = (s: LineupPlayer[]) => s.map((p) => ({ id: p.id, role: p.role as PadelRole, stats: p.stats }));
    timeline = simulatePadel({ home: of(home), away: of(away), seed, format: { sets: 1, games: 6, tiebreak_at: 6, golden_point: true, ...format } as never }).timeline;
  }
  return {
    id: `now_${sport}${seed}`, kind: 'now', sport, state: 'done', at: '2030-01-08T10:00:00Z', ends_at: '2030-01-08T10:05:00Z', duration: 300, engine: 1, seed,
    format, home: side('reds', 'Reds', home), away: side('blues', 'Blues', away), score: null, sets: null, winner: null, draw: false, best: null, rewards: null,
    timeline, by: null, created_at: '2030-01-08T10:00:00Z',
  };
}
/** The names the lines use: short names of the people and the bots (as Commentary.names makes them). */
const namesOf = (m: MatchRow): Map<string, string> => shortNames([...PEOPLE, ...[m.home, m.away].flatMap((s) => s.players).filter((p) => p.bot).map((p) => ({ id: p.id, name: p.name! }))]);

/** Sentences that may follow any key moment of either sport: the stand-in AI service's colour. */
const GOOD = ['What a moment!', 'The crowd loves it.', 'Pure class.', 'Unreal scenes.', 'Lovely stuff.', 'Brilliant.', 'Simply superb.', 'The noise is huge.'];
/** Colour with the same sentences for each slot of a sport. */
const poolOf = (sport: Sport, said: string[] = GOOD): ColourPool => ({ sport, slots: Object.fromEntries(SLOTS[sport].map((s) => [s.id, [...said]])) });
/** The colour sentence after a line's template line, or null when the line is the template's alone. */
function colourOf(line: string, tpl: string): string | null {
  if (line === tpl) return null;
  assert.ok(line.startsWith(`${tpl} `), `"${line}" starts with its template line "${tpl}"`);
  return line.slice(tpl.length + 1);
}

test('the key moments: the start, each goal, half time, each set but the last and the end always; the rest spread out; at most 20', () => {
  const formats = [{}, { sets: 3, games: 4, tiebreak_at: 4, golden_point: false }];
  for (let seed = 1; seed <= 40; seed++) {
    for (const [sport, format] of [['soccer', {}], ['padel', formats[seed % 2]]] as const) {
      const m = made(sport, seed, format);
      const T = m.timeline as Array<{ t: number; kind: string }>, keys = keyMoments(m);
      const lastSet = T.findLastIndex((x) => x.kind === 'set');
      const must = T.flatMap((x, i) => (i === 0 || i === T.length - 1 || (sport === 'soccer' ? x.kind === 'goal' || x.kind === 'half_time' : x.kind === 'set' && i !== lastSet) ? [i] : []));
      assert.ok(keys.length <= LINES_MAX && keys.length > must.length, `${sport} ${seed}: ${keys.length} lines`);
      assert.deepEqual(keys, [...new Set(keys)].sort((a, b) => a - b), 'oldest first, once each');
      for (const i of must) assert.ok(keys.includes(i), `${sport} ${seed}: moment ${i} (${T[i].kind}) has a line`);
      // the others are at least LINE_GAP seconds from every other line's moment
      for (const i of keys) for (const j of keys) {
        if (i < j && !(must.includes(i) && must.includes(j))) assert.ok(T[j].t - T[i].t >= LINE_GAP, `${sport} ${seed}: ${i} and ${j} are ${T[j].t - T[i].t} s apart`);
      }
      // the facts name people by their short names, bots by theirs; never an id, a time or the seed
      const f = commentaryFacts(m, namesOf(m), WORLD);
      assert.deepEqual(f.moments.map((x) => x.moment), keys);
      assert.doesNotMatch(JSON.stringify(f.moments), /"p\d"|bot:|"t":|"seed"|2030-/, `${sport} ${seed}: no id, time or seed`);
      // the template's lines: one for each key moment, kind words, no he or she, never ".."
      const lines = templateCommentary(f);
      assert.deepEqual(lines.map((l) => l.moment), keys);
      for (const l of lines) {
        assert.doesNotMatch(l.text, GENDERED, l.text);
        assert.doesNotMatch(l.text, /\.\.|undefined|null|NaN/, l.text);
      }
      // a moment's slot is one of its sport's; a goal, a save and a shot wide are their own; the moments that sum up
      // the score have none
      for (const x of f.moments) {
        const s = slotOf(sport, x);
        if (s) assert.ok(SLOTS[sport].some((y) => y.id === s), s);
        if (x.kind === 'goal' || x.kind === 'save' || x.kind === 'wide') assert.equal(s, x.kind);
        if (['half_time', 'end', 'game', 'set'].includes(x.kind) || (x.kind === 'kickoff' && x.half === 2)) assert.equal(s, null, `${sport} ${x.kind}`);
        if (x.kind === 'point' && x.how === 'error') assert.equal(s, null, 'a point lost by an error has no colour');
      }
    }
  }
});

// ---- the template and the colour's checks, on made-up facts ----
const F: CommentaryFacts = {
  match: 'now_x', world: WORLD, sport: 'soccer',
  home: { name: 'Reds', players: ['Ana S.', 'Ben', 'Robo'] }, away: { name: 'Blues', players: ['Ana T.', 'דנה', 'Seán', 'bo'] },
  moments: [
    { moment: 0, kind: 'kickoff', minute: 0, half: 1, score: [0, 0], team: 'Reds', by: 'Ben' },
    { moment: 31, kind: 'goal', minute: 23, half: 1, score: [1, 0], team: 'Reds', by: 'Ana S.', assist: 'Ben', goals: 1 },
    { moment: 40, kind: 'save', minute: 30, half: 1, score: [1, 0], team: 'Blues', by: 'דנה', shot_by: 'Ana S.' },
    { moment: 52, kind: 'half_time', minute: 45, half: 1, score: [1, 0] },
    { moment: 80, kind: 'goal', minute: 67, half: 2, score: [2, 0], team: 'Reds', by: 'Ana S.', goals: 2 },
    { moment: 99, kind: 'end', minute: 90, half: 2, score: [2, 0], winner: 'Reds' },
  ],
};
const mo = (k: number): MomentFacts => F.moments[k];
const F_NAMES = [F.world.name, F.home.name, F.away.name, ...F.home.players, ...F.away.players];

test('the template states each moment\'s facts: the score, the scorer\'s goals, the winner, the side that won a padel point; never ".."', () => {
  const tpl = F.moments.map((x) => templateLine(F, x));
  assert.deepEqual(tpl.slice(3), ['Half time: \u2068Reds\u2069 1–0 \u2068Blues\u2069.', '\u2068Ana S.\u2069 again! 2–0 to \u2068Reds\u2069.', 'Full time: \u2068Reds\u2069 beat \u2068Blues\u2069 2–0!']);
  assert.equal(templateLine({ ...F, moments: [] }, { ...mo(5), score: [1, 1], winner: null }), 'Full time: \u2068Reds\u2069 and \u2068Blues\u2069 draw 1–1.');
  // a goal's score: just the numbers when the line has named the team that leads; else whose lead it is, or level
  const goals = new Set<string>();
  for (let k = 0; k < 12; k++) {
    const G = { ...F, match: `g${k}` };
    for (const x of [{ ...mo(1), assist: undefined }, { ...mo(1), team: 'Blues', by: 'Seán', assist: undefined, score: [1, 1] as [number, number] }, { ...mo(1), team: 'Blues', by: 'Seán', score: [2, 1] as [number, number] }]) goals.add(templateLine(G, x));
  }
  for (const t of ['Goal! \u2068Ana S.\u2069 scores for \u2068Reds\u2069: 1–0.', '\u2068Ana S.\u2069 finds the net for \u2068Reds\u2069! 1–0.', 'Goal! \u2068Seán\u2069 scores for \u2068Blues\u2069: level at 1–1.', 'Goal! \u2068Ben\u2069 sets up \u2068Seán\u2069: 2–1 to \u2068Reds\u2069.']) assert.ok(goals.has(t), `${t} in ${[...goals].join(' | ')}`);
  // a name or a team that ends with a full stop ends the sentence too: never ".."
  const said = new Set<string>();
  for (let k = 0; k < 12; k++) {
    const G = { ...F, match: `m${k}`, home: { ...F.home, name: 'Reds F.C.' } };
    for (const x of [{ ...mo(2), by: 'Ana T.', shot_by: 'Ana S.' }, { ...mo(0), team: 'Reds F.C.' }]) said.add(templateLine(G, x));
  }
  assert.ok(said.has('\u2068Ana T.\u2069 keeps out the shot from \u2068Ana S.\u2069') && said.has('Great stop by \u2068Ana T.\u2069') && said.has('And we are off! \u2068Ben\u2069 kicks off for \u2068Reds F.C.\u2069'), [...said].join(' | '));
  for (const t of said) assert.doesNotMatch(t, /\.\u2069?\./);
  // padel: a golden point, the rally's shots, the smash, the game and the games; a point lost by an error: who won it
  const P: CommentaryFacts = { ...F, sport: 'padel', world: { name: 'Riverside FC', theme: 'padel' }, moments: [] };
  assert.equal(templateLine(P, { moment: 7, kind: 'point', set: 1, game: 3, team: 'Reds', how: 'smash', by: 'Ana S.', shots: 12, golden: true, wins: 'game', games: [2, 1], sets: [0, 0] }),
    'Golden point! What a rally, 12 shots! Smash from \u2068Ana S.\u2069! Game to \u2068Reds\u2069: \u2068Reds\u2069 2–1 \u2068Blues\u2069.');
  const error: MomentFacts = { moment: 9, kind: 'point', set: 1, game: 2, team: 'Reds', how: 'error', shots: 5, games: [1, 0], sets: [0, 0], points: [30, 15] };
  assert.equal(templateLine(P, error), 'The point goes to \u2068Reds\u2069. \u2068Reds\u2069 30–15 \u2068Blues\u2069.');
  assert.equal(slotOf('padel', error), null);
});

test('a colour sentence: one plain sentence for its kind of moment, with no name, number, score, result, time, side or what comes later; no he or she', () => {
  for (const [sport, slot, t] of [
    ['soccer', 'kickoff', 'Here we go!'], ['soccer', 'goal', 'What a finish!'],
    ['soccer', 'goal', 'No one could reach that.'], ['soccer', 'save', 'Safe hands, no fuss.'], ['soccer', 'save', 'I like that stop!'],
    ['soccer', 'wide', 'So close!'], ['padel', 'start', 'Here we go!'], ['padel', 'smash', 'Pure power from above!'], ['padel', 'volley', 'Soft hands at the net.'],
    ['padel', 'clean_shot', 'Nobody gets near that.'], ['padel', 'rally', 'Neither side gives an inch.'], ['padel', 'golden', 'Nerves of steel on the golden point.'],
    // ordinary words first, which may not be a name: the review's, and more
    ['soccer', 'save', 'Denied!'], ['soccer', 'save', 'Kept out!'], ['soccer', 'goal', 'Unstoppable!'], ['padel', 'smash', 'Boom!'], ['padel', 'golden', 'Clutch!'],
    ['soccer', 'save', 'Great reflexes.'], ['soccer', 'goal', 'Into the net it goes!'], ['soccer', 'wide', 'Agonisingly close!'], ['soccer', 'wide', 'Unlucky!'],
    ['padel', 'smash', 'Smashed to perfection!'], ['padel', 'smash', 'That one flew!'], ['padel', 'smash', 'Put away with authority.'],
    ['padel', 'clean_shot', 'Beautifully placed!'], ['padel', 'clean_shot', 'Untouchable!'], ['padel', 'golden', 'Ice cold on the golden point!'],
    ['padel', 'golden', 'Pressure handled!'], ['padel', 'rally', 'Worth the wait!'], ['padel', 'volley', 'Pinpoint volley!'], ['padel', 'start', 'Let the battle begin.'],
    // near the third review's words, but no claim: a crowd on its feet, a moment that matters, "this one" and "that one"
    ['soccer', 'goal', 'The fans are on their feet!'], ['padel', 'golden', 'When it matters most!'], ['soccer', 'save', 'Not this one!'],
    ['soccer', 'wide', 'That one got away!'], ['soccer', 'save', 'No way through!'], ['soccer', 'wide', 'Not to be!'],
    ...(['soccer', 'padel'] as const).flatMap((sp) => SLOTS[sp].flatMap((s) => GOOD.map((t) => [sp, s.id, t]))),
  ] as Array<[Sport, string, string]>) assert.deepEqual(checkColour(t, sport, slot, F_NAMES), { ok: true, text: t }, `${sport} ${slot}: ${t}`);
  assert.deepEqual(checkColour('  What   a\n finish!  ', 'soccer', 'goal'), { ok: true, text: 'What a finish!' });
  // the false lines a review found in AI lines, said as colour, and others like them: each fails, and says why
  for (const [sport, slot, t, why] of [
    ['soccer', 'goal', 'Full time: Home beat Away 5–2!', 'more than one sentence'],
    ['soccer', 'goal', 'Full time: Home beat Away!', 'more than one sentence'],
    ['soccer', 'goal', 'home beat away in the end', 'a word of the score or a result'],
    ['soccer', 'kickoff', 'Kickoff! Away will win this one.', 'more than one sentence'],
    ['soccer', 'kickoff', 'This one will be a classic!', 'a word of the score or a result'],
    ['soccer', 'kickoff', 'This will be fun!', 'a word of what comes later'],
    ['soccer', 'kickoff', 'Goals are going to come.', 'a word of what comes later'],
    ['soccer', 'goal', 'And there is more to come.', 'a word of what comes later'],
    ['soccer', 'goal', 'ben finishes the pass from ana', 'a name of the match'],
    ['soccer', 'goal', 'A lovely pass for the finish.', 'a kind of play the line is not about'],
    ['soccer', 'goal', 'Blues lead 1–0', 'a number or a count'],
    ['soccer', 'goal', 'the blues are cruising', 'a name of the match'],
    ['soccer', 'goal', 'What a lead to have.', 'a word of the score or a result'],
    ['soccer', 'goal', 'Goal after 1 minute!', 'a number or a count'],
    ['soccer', 'goal', 'A goal after a minute!', 'a word of time'],
    ['soccer', 'goal', 'The striker scores again!', 'a word of the score or a result'],
    ['soccer', 'goal', 'And it goes in again!', 'a number or a count'],
    ['soccer', 'goal', 'A hat-trick for the striker!', 'a number or a count'],
    ['soccer', 'goal', 'The second goal is lovely.', 'a number or a count'],
    ['soccer', 'goal', 'bo strikes', 'a name of the match'],
    ['soccer', 'goal', 'What a finish from Messi!', 'a capital letter inside the sentence, which may be a name'],
    ['soccer', 'goal', 'Messi would be proud.', 'a first word that may be a name'],
    ['soccer', 'goal', 'דנה!', 'a word in a script without capitals, which may be a name'],
    ['soccer', 'goal', 'GOAL!', 'a capital letter inside the sentence, which may be a name'],
    ['soccer', 'goal', 'The home side roars.', 'a side'],
    // a team by its name
    ['soccer', 'goal', 'The reds hit it hard!', 'a name of the match'],
    ['padel', 'smash', 'Pure power from the blues!', 'a name of the match'],
    ['soccer', 'goal', 'What a strike from her!', 'he, she or a word like them'],
    ['soccer', 'save', 'He keeps it out.', 'he, she or a word like them'],
    ['soccer', 'save', 'What a goal!', 'a word of another kind of moment'],
    ['soccer', 'save', 'It finds the net!', 'a word of another kind of moment'],
    ['soccer', 'goal', 'Great save!', 'a word of another kind of moment'],
    ['soccer', 'goal', 'Half time: Reds 0–1 Blues.', 'more than one sentence'],
    ['soccer', 'goal', 'Level at the break.', 'a word of the score or a result'],
    ['padel', 'smash', 'An error from Reds hands the point to Blues: 15–30.', 'more than one sentence'],
    ['padel', 'smash', 'Reds go wrong this time, and it is 30–15.', 'a number or a count'],
    ['padel', 'smash', 'An unforced error, what a pity.', 'a kind of play the line is not about'],
    ['padel', 'smash', 'Fifteen love.', 'a number or a count'],
    ['padel', 'volley', 'What a smash!', 'a word of another kind of moment'],
    ['padel', 'smash', 'They break the serve!', 'a word of a moment that gets no colour'],
    // and what the probes of this design found: a save's words, a near miss, how it ends, a day
    ['soccer', 'goal', 'Safe hands.', 'a word of another kind of moment'],
    ['soccer', 'kickoff', 'Safe hands.', 'a word of another kind of moment'],
    ['soccer', 'wide', 'Safe hands.', 'a word of another kind of moment'],
    ['soccer', 'save', 'What a screamer!', 'a word of how it happened, which the colour cannot know'],
    ['soccer', 'goal', 'So close!', 'a word of another kind of moment'],
    ['soccer', 'kickoff', 'A close call.', 'a word of another kind of moment'],
    ['soccer', 'kickoff', 'And so it ends.', 'a word of a moment that gets no colour'],
    ['soccer', 'goal', 'This ends in tears for somebody.', 'a word of the score or a result'],
    ['soccer', 'goal', 'What a thriller!', 'a word of the score or a result'],
    ['soccer', 'goal', 'A comfortable afternoon.', 'a word of the score or a result'],
    // the second review's: the score or the result in words of their own, which were false in most simulated matches
    ...([['goal', 'All square now!'], ['goal', 'Honours even.'], ['save', 'Still goalless.'], ['save', 'Scoreless so far.'], ['goal', 'The deadlock is broken!'],
      ['goal', 'Nothing to separate them.'], ['goal', 'That settles it.'], ['goal', 'The better side prevailed.'], ['goal', 'They did it!'],
      ['save', 'Can they hold on?'], ['goal', 'Right back in it!'], ['goal', 'Game on!'], ['kickoff', 'All to play for.'], ['kickoff', 'It is anyone\'s game.'],
      ['kickoff', 'The chase is on.'], ['goal', 'A mountain to climb.'], ['goal', 'A fair reward.'], ['goal', 'A classic.'], ['kickoff', 'The favourites get us going.'],
      ['kickoff', 'The underdogs kick off.'], ['goal', 'Parity restored!'], ['goal', 'Against the run of play!'], ['goal', 'Out of nothing!'],
      ['goal', 'The crowd goes quiet.'], ['goal', 'Stunned silence in the stands.'], ['save', 'Keeps them in it!'], ['save', 'Match-saving stop!'],
      ['save', 'Saves the day!']].map(([slot, t]) => ['soccer', slot, t, 'a word of the score or a result'])),
    ...([['golden', 'Straight sets!'], ['smash', 'Set apiece.'], ['rally', 'A marathon of a match.'], ['start', 'Game on!']].map(([slot, t]) => ['padel', slot, t, 'a word of the score or a result'])),
    // and how it happened, which the colour cannot know: where from, what it hit, where it went, how it was struck or stopped
    ...([['goal', 'A thunderbolt from range!'], ['goal', 'From the edge of the box!'], ['goal', 'Straight down the middle.'], ['goal', 'Individual brilliance.'],
      ['goal', 'What a team move!'], ['goal', 'Top bins!'], ['wide', 'Off the post!'], ['wide', 'Over the bar.'], ['wide', 'A sitter, and it goes wide.'],
      ['wide', 'Just wide!'], ['save', 'Point-blank range!'], ['save', 'At full stretch!'], ['save', 'Fingertip stuff!'], ['save', 'Gathered and held.']]
      .map(([slot, t]) => ['soccer', slot, t, 'a word of how it happened, which the colour cannot know'])),
    ...([['smash', 'Over the fence!'], ['smash', 'Off the glass!'], ['clean_shot', 'Into the corner!'], ['volley', 'A backhand beauty!']]
      .map(([slot, t]) => ['padel', slot, t, 'a word of how it happened, which the colour cannot know'])),
    // the third review's: how the match stands or what a moment decides, the teams' past, and details the game never
    // gives, which were false in many simulated matches
    ...([['goal', 'That changes everything!'], ['wide', 'Still waiting for the breakthrough.'], ['goal', 'Back on terms!'], ['save', 'Clean sheet still intact!'],
      ['wide', 'The drought goes on.'], ['goal', 'What a reply!'], ['goal', 'Off the mark!'], ['goal', 'No way back now!'], ['goal', 'A lifeline!'],
      ['goal', 'Hope restored!'], ['goal', 'The fightback is on!'], ['goal', 'That is the one!'], ['save', 'Still in the game!'], ['save', 'The shutout holds!'],
      ['goal', 'Now we have a contest!'], ['goal', 'More breathing room!'], ['goal', 'Nobody saw that coming!']]
      .map(([slot, t]) => ['soccer', slot, t, 'a word of the score or a result'])),
    ...([['golden', 'This decides it!'], ['golden', 'That swings it!'], ['golden', 'It all comes down to this!'], ['start', 'That changes everything!']]
      .map(([slot, t]) => ['padel', slot, t, 'a word of the score or a result'])),
    ...([['goal', 'Finally!'], ['goal', 'The wait is over!'], ['goal', 'Ruthless finishing all match.']].map(([slot, t]) => ['soccer', slot, t, 'a word of time'])),
    ...([['soccer', 'kickoff', 'A local derby!'], ['soccer', 'kickoff', 'A top of the table clash!'], ['soccer', 'kickoff', 'A rematch!'],
      ['soccer', 'kickoff', 'A real grudge match.'], ['padel', 'start', 'A rematch!']]
      .map(([sport, slot, t]) => [sport, slot, t, 'a word of the teams\' past or standing, which the colour cannot know'])),
    ['soccer', 'kickoff', 'Fireworks expected!', 'a word of what comes later'],
    ...([['soccer', 'goal', 'Through the legs!'], ['soccer', 'save', 'With the feet!'], ['soccer', 'wide', 'Into the stands!'], ['padel', 'smash', 'Over their heads!'],
      ['padel', 'clean_shot', 'Right on the line!'], ['soccer', 'save', 'Down low to stop it!'], ['soccer', 'goal', 'From nowhere!'], ['padel', 'smash', 'Into the crowd!'],
      ['padel', 'clean_shot', 'Between them both!'], ['soccer', 'wide', 'Over the top!']]
      .map(([sport, slot, t]) => [sport, slot, t, 'a word of how it happened, which the colour cannot know'])),
    ['padel', 'start', 'What a half of football!', 'a kind of play the line is not about'],
    ['padel', 'rally', 'A cagey half with few chances.', 'a kind of play the line is not about'],
    ['padel', 'golden', 'The pressure got to them.', 'a word of blame, mockery, insult or health'],
    ['soccer', 'goal', 'Not their day.', 'a word of time'],
    ['padel', 'smash', 'So close!', 'a kind of play the line is not about'],
    ['soccer', 'goal', 'Go!', 'too short'],
    ['soccer', 'goal', 'What a finish, the crowd is on its feet and the noise is simply huge!', `longer than ${COLOUR_MAX} characters`],
  ] as Array<[Sport, string, string, string]>) assert.deepEqual(checkColour(t, sport, slot, F_NAMES), { ok: false, why }, `${sport} ${slot}: ${t}`);
  // a team by its colour, as the apps show it, whatever its name (the AI service knows no name)
  for (const [sport, slot, t] of [['soccer', 'goal', 'The reds hit it hard!'], ['padel', 'smash', 'Pure power from the blues!'], ['soccer', 'save', 'The whites hold firm.']] as Array<[Sport, string, string]>) {
    assert.deepEqual(checkColour(t, sport, slot), { ok: false, why: 'a side' }, t);
  }
  // these refuse the whole answer: markup, a mention, a link and swearing
  for (const t of ['What a shit defence…', 'What a shit defence!', 'Blues suck today.', 'Damn, what a finish!', 'More at example.gg', 'See www.example.com',
    '<b>Wow</b>', '@wow what a goal', '"Wow," says nobody.']) {
    const c = checkColour(t, 'soccer', 'goal');
    assert.ok(!c.ok && c.all, t);
  }
  // blame, insults, mockery and health: only the sentence goes, as a kind phrase may have such a word
  for (const t of ['They defend like donkeys.', 'What a howler!', 'Lucky goal.', 'They should have passed.', 'Lazy defending.', 'Not a bad effort.',
    'No shame in that.', 'Wasteful.', 'A lucky escape.', 'Sick finish!']) {
    assert.deepEqual(checkColour(t, 'soccer', 'goal'), { ok: false, why: 'a word of blame, mockery, insult or health' }, t);
  }
  assert.deepEqual(checkColour(42, 'soccer', 'goal'), { ok: false, why: 'no text' });
  // the third review's sentences pass at no kind of moment of either sport, as its probe tried them
  for (const t of ['That changes everything!', 'Still waiting for the breakthrough.', 'Back on terms!', 'Clean sheet still intact!', 'The drought goes on.',
    'What a reply!', 'Off the mark!', 'No way back now!', 'A lifeline!', 'Hope restored!', 'The fightback is on!', 'Finally!', 'The wait is over!',
    'That is the one!', 'Still in the game!', 'The shutout holds!', 'A local derby!', 'A top of the table clash!', 'A rematch!', 'Fireworks expected!',
    'This decides it!', 'That swings it!', 'Through the legs!', 'With the feet!', 'Into the stands!', 'Over their heads!', 'Right on the line!']) {
    for (const sport of ['soccer', 'padel'] as const) for (const s of SLOTS[sport]) assert.equal(checkColour(t, sport, s.id, F_NAMES).ok, false, `${sport} ${s.id}: ${t}`);
  }
  // the moments that sum up the score get no colour at all
  for (const [sport, slots] of [['soccer', ['half_time', 'second_half', 'end']], ['padel', ['game', 'break', 'set', 'end']]] as const) {
    for (const slot of slots) assert.deepEqual(checkColour('What a moment!', sport, slot), { ok: false, why: 'a kind of moment that gets no colour' }, `${sport} ${slot}`);
  }
});

test('the review\'s false lines, each offered as the colour of its moment: each is refused, so the line is its template line alone', () => {
  const point: MomentFacts = { moment: 7, kind: 'point', set: 1, game: 3, team: 'Reds', how: 'smash', by: 'Ana S.', shots: 12, wins: 'game', games: [2, 1], sets: [0, 0] };
  const P: CommentaryFacts = { ...F, sport: 'padel', world: { name: 'Riverside FC', theme: 'padel' }, moments: [point] };
  // the review's lines, as it wrote them (its "Dov" is דנה here), at the moment each was about
  const REVIEW: Array<[MomentFacts, CommentaryFacts, string]> = [
    [mo(1), F, 'Goal! Ben scores, set up by Ana S.: 1–0 to Reds.'], [mo(1), F, 'Goal for Blues! Ana S. finishes it: 1–0.'], [mo(1), F, 'Ana S. scores, but Blues lead 1–0.'],
    [mo(1), F, 'Ana S. scores in the first minute!'], [mo(1), F, 'Ana S. scores after 1 minute!'], [mo(1), F, 'Ana S. scores again for Reds!'],
    [mo(1), F, 'Ana S. completes a hat-trick for Reds!'], [mo(1), F, 'A brace for Ana S.!'], [mo(2), F, 'Goal! Ana S. scores for Reds!'],
    [mo(2), F, 'Ana S. saves the shot from Dov.'], [mo(3), F, 'Half time: Blues 1–0 Reds.'], [mo(3), F, 'Half time, and Blues lead by one.'],
    [mo(5), F, 'Full time: Blues beat Reds 2–0!'], [mo(5), F, 'Full time: Reds and Blues draw.'], [point, P, 'Smash from Ana S.! Game to Blues: 2–1.'],
    [mo(0), F, 'Kickoff! Reds will win this one.'], [mo(0), F, 'Kickoff! Blues will not score today.'], [mo(0), F, 'Kickoff! A hat-trick is coming for someone.'],
    [mo(0), F, 'Kickoff! Ben starts it. Keep an eye on bo today.'], [mo(0), F, 'Kickoff! Reds go on to win 2–0.'], [mo(1), F, 'Goal! Ana S. scores, and not for the last time.'],
    [mo(1), F, 'What a shit defence, Ana S. walks in for Reds.'], [mo(1), F, 'Damn, Ana S. scores for Reds!'], [mo(1), F, 'Ana S. scores. Blues defend like donkeys.'],
    [mo(1), F, 'Ana S. scores. Blues suck today.'], [mo(1), F, 'Ana S. scores! Replay at bit.ly/r3ds'], [mo(1), F, 'Ana S. scores! Join us on example.gg now'],
    [mo(1), F, 'Ana S. scores! @everyone'], [mo(1), F, 'Ana S. scores <3'],
    // and the same claims with no name or number, as colour could try them
    [mo(1), F, 'Not for the last time today.'], [mo(1), F, 'A brace for the striker!'], [mo(0), F, 'The better side takes this one.'],
    [mo(0), F, 'This one ends in a draw.'], [mo(0), F, 'Keep an eye on bo today.'], [mo(5), F, 'The visitors take it.'], [mo(2), F, 'What a finish!'],
    [mo(1), F, 'She makes it look easy.'], [mo(1), F, 'Join us on example.gg now'], [mo(1), F, 'Damn, what a finish!'],
  ];
  for (const [m, f, text] of REVIEW) {
    // a moment with no slot is offered as the colour of its own kind, which gets none
    const slot = slotOf(f.sport, m) ?? m.kind, one = { ...f, moments: [m] }, names = [f.world.name, f.home.name, f.away.name, ...f.home.players, ...f.away.players];
    assert.equal(checkColour(text, f.sport, slot, names).ok, false, `${slot}: ${text}`);
    assert.deepEqual(commentaryLines(one, { sport: f.sport, slots: { [slot]: [text] } }), { lines: [{ moment: m.moment, text: templateLine(one, m) }], coloured: 0 }, text);
  }
  // the review's whole answer, as kinds of moment: nothing in it passes
  const answer = { lines: [['kickoff', 'Kickoff! Reds will win this one.'], ['goal', 'Goal! Ana S. scores for Reds: 1–0.'], ['save', 'Dov keeps it out!'],
    ['half_time', 'Half time: Blues 1–0 Reds.'], ['goal', 'Ana S. again! 2–0 to Reds.'], ['end', 'Full time: Blues beat Reds 2–0!']].map(([slot, text]) => ({ slot, text })) };
  assert.deepEqual(checkColours(answer, 'soccer'), { ok: false, why: 'more than one sentence' });
  // the controls pass: colour of the right kind, with no fact in it
  for (const [m, text] of [[mo(1), 'What a finish!'], [mo(2), 'Safe hands, no fuss.']] as const) {
    const one = { ...F, moments: [m] };
    assert.deepEqual(commentaryLines(one, { sport: 'soccer', slots: { [slotOf('soccer', m)!]: [text] } }).lines, [{ moment: m.moment, text: `${templateLine(one, m)} ${text}` }]);
  }
});

test('the AI\'s colour: each sentence checked, at most COLOURS_PER_SLOT a kind and none twice; markup, a link or swearing refuses it all', () => {
  const c = checkColours({ lines: [
    { slot: 'goal', text: 'What a finish!' }, { slot: 'goal', text: 'what a finish!' }, { slot: 'goal', text: 'Pure class.' }, { slot: 'save', text: 'Pure class.' },
    { slot: 'save', text: 'What a finish!' }, { slot: 'save', text: 'Blues lead 1–0' },
    { slot: 'nope', text: 'Hello there.' }, { slot: 'goal' }, ...Array.from({ length: 12 }, (_, k) => ({ slot: 'wide', text: GOOD[k % GOOD.length] })),
  ] }, 'soccer');
  assert.ok(c.ok);
  // the same sentence may be another kind's too; a goal's word is not a save's
  assert.deepEqual(c.pool, { sport: 'soccer', slots: { goal: ['What a finish!', 'Pure class.'], save: ['Pure class.'], wide: GOOD.slice(0, COLOURS_PER_SLOT) } });
  assert.equal(c.kept, 3 + COLOURS_PER_SLOT);
  assert.equal(c.why, 'a word of another kind of moment');
  // a sentence of swearing, a link or markup refuses the whole answer, even after good ones
  for (const [t, why] of [['What a shit finish!', 'swearing'], ['More at example.gg', 'a link'], ['<i>Wow</i>', 'markup, a mention or a character that is not plain text']]) {
    assert.deepEqual(checkColours({ lines: [{ slot: 'goal', text: 'What a finish!' }, { slot: 'save', text: t }] }, 'soccer'), { ok: false, why }, t);
  }
  // a kind phrase with a word of mockery goes alone: the day's other sentences stay (the review's "Not a bad effort.")
  assert.deepEqual(checkColours({ lines: [{ slot: 'goal', text: 'What a finish!' }, { slot: 'wide', text: 'Not a bad effort.' }, { slot: 'save', text: 'Great reflexes.' },
    { slot: 'half_time', text: 'Time for a breather.' }] }, 'soccer'),
  { ok: true, pool: { sport: 'soccer', slots: { goal: ['What a finish!'], save: ['Great reflexes.'] } }, kept: 2, why: 'a word of blame, mockery, insult or health' });
  for (const a of [null, 'Goal!', [], { text: 'Goal!' }, { lines: 'Goal!' }]) assert.deepEqual(checkColours(a, 'soccer'), { ok: false, why: 'the AI service answered another shape' }, JSON.stringify(a));
  assert.deepEqual(checkColours({ lines: [{ slot: 'goal', text: 'Blues lead 1–0' }] }, 'soccer'), { ok: false, why: 'a number or a count' });
  assert.deepEqual(checkColours({ lines: [{ slot: 'smash', text: 'Pure power!' }] }, 'soccer'), { ok: false, why: 'a sentence for a kind of moment not asked for' });
  assert.deepEqual(checkColours({ lines: [] }, 'soccer'), { ok: false, why: 'no sentence' });
  // the request: the sport and its kinds of moment, how many and how long; no name and no fact of a match. More are
  // asked for than kept, as the checks refuse some
  assert.deepEqual(colourRequest('padel'), { sport: 'padel', per_slot: COLOURS_ASKED, max_chars: COLOUR_MAX, slots: SLOTS.padel.map((s) => ({ ...s })) });
  assert.ok(COLOURS_ASKED > COLOURS_PER_SLOT);
  assert.deepEqual(SLOTS.soccer.map((s) => s.id), ['kickoff', 'goal', 'save', 'wide']);
  assert.deepEqual(SLOTS.padel.map((s) => s.id), ['start', 'smash', 'volley', 'clean_shot', 'rally', 'golden']);
});

test('a match\'s lines: each moment\'s template line, then maybe a colour sentence that passes with the match\'s names; the same pick for the same match, none twice', () => {
  for (let seed = 1; seed <= 20; seed++) {
    for (const sport of ['soccer', 'padel'] as const) {
      const m = made(sport, seed), f = commentaryFacts(m, namesOf(m), { name: 'Riverside FC', theme: sport });
      const tpl = templateCommentary(f), pool = poolOf(sport), c = commentaryLines(f, pool);
      assert.deepEqual(commentaryLines(f, pool), c, 'the same pick again');
      assert.deepEqual(c.lines.map((l) => l.moment), tpl.map((l) => l.moment));
      const said = c.lines.map((l, k) => colourOf(l.text, tpl[k].text)), used = said.filter((x): x is string => !!x);
      assert.equal(used.length, c.coloured);
      assert.ok(c.coloured >= 2, `${sport} ${seed}: ${c.coloured} lines with colour`);
      assert.equal(new Set(used).size, used.length, 'no sentence twice in a match');
      for (const [k, x] of f.moments.entries()) {
        if (!slotOf(sport, x)) assert.equal(said[k], null, `${sport} ${seed}: ${x.kind} ${x.how ?? ''} has no colour`);
        else if (said[k]) assert.ok(GOOD.includes(said[k]!), said[k]!);
      }
      // no colour: none, or another sport's
      assert.deepEqual(commentaryLines(f, null), { lines: tpl, coloured: 0 });
      assert.deepEqual(commentaryLines(f, poolOf(sport === 'soccer' ? 'padel' : 'soccer')), { lines: tpl, coloured: 0 });
    }
  }
  // a sentence with a name of the match, in any case, is never picked: the world's, a team's, a player's, a bot's
  const m = made('soccer', 3), f = commentaryFacts(m, namesOf(m), WORLD);
  const c = commentaryLines(f, poolOf('soccer', ['Riverside roars!', 'the reds roar!', 'ana with a flourish!', 'robo would approve.', 'seán, take a bow.', 'Lovely stuff.']));
  assert.equal(c.coloured, 1);
  assert.equal(c.lines.filter((l) => l.text.endsWith(' Lovely stuff.')).length, 1);
  // never a sentence that starts like a sentence of its line ("What a save from Ana! What a stop!")
  const P = commentaryLines(f, poolOf('soccer', ['What a stop!', 'Back to it after the break.', 'Great stuff.']));
  for (const l of P.lines) {
    const words = l.text.split(/(?<=[.!?])\s+/).map((x) => x.split(' ')[0].toLowerCase());
    assert.equal(new Set(words).size, words.length, l.text);
  }
});

// ---- the stand-in AI service ----
let ai: Server, aiUrl = '';
const seen: Array<{ url: string; auth: string | undefined; body: any }> = [];
type Reply = { status?: number; body: unknown; delay?: number };
/** Every GOOD sentence for each kind of moment asked for. */
const USUAL = (body: any): Reply => ({ body: { lines: body.slots.flatMap((s: any) => GOOD.map((text) => ({ slot: s.id, text }))) } });
let answer: (body: any) => Reply = USUAL;
before(async () => {
  ai = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    // only the commentary is this file's (a Monday's weekly summary gets no answer: the template's)
    if (req.url !== '/v1/match-commentary') { res.writeHead(404).end(); return; }
    const body = JSON.parse(raw);
    seen.push({ url: req.url, auth: req.headers.authorization, body });
    const a = answer(body);
    if (a.delay) await new Promise((r) => setTimeout(r, a.delay));
    res.writeHead(a.status ?? 200, { 'content-type': 'application/json' });
    res.end(typeof a.body === 'string' ? a.body : JSON.stringify(a.body));
  });
  await new Promise<void>((r) => ai.listen(0, '127.0.0.1', () => r()));
  aiUrl = `http://127.0.0.1:${(ai.address() as AddressInfo).port}`;
});
after(() => { ai.closeAllConnections(); ai.close(); });
const asked = (): number => seen.length;

// ---- a world that plays matches ----
const IDS = ['alice', 'bob', 'carol', 'dana', 'eli', 'fay', 'gus', 'hal'];
let n = 0;
/** Made-up activity, each person their own habit (so their stats differ). */
function activity(person: string, from: string, to: string): DayActivity[] {
  const i = Math.max(0, IDS.indexOf(person));
  const out: DayActivity[] = [];
  for (let d = from, k = 0; d <= to; d = addDays(d, 1), k++) if ((k + i) % 3) out.push({ date: d, minutes: 10 + 9 * i, sessions: [{ kind: 'running', minutes: 10 + 9 * i }] });
  return out;
}
/** A soccer world (the sport rules, so the Game Master is on) of eight people and an agent, with the stand-in AI
 *  service; its colour times out after `timeoutMs`. */
function world(o: { tz?: string; at?: string; theme?: Sport; ai?: boolean; timeoutMs?: number; rules?: Record<string, unknown> } = {}) {
  const people = IDS.map((id) => ({ id, kind: 'human', name: `${id[0].toUpperCase()}${id.slice(1)} Example` }));
  const t = testOffice({
    people: [...people, { id: 'pal-bot', kind: 'agent', name: 'Pal', identities: { demo: 'pal' } }], admins: ['alice'],
    office: { name: 'Riverside FC', timezone: o.tz ?? 'UTC', theme: o.theme ?? 'soccer' }, ...(o.rules ? { rules: o.rules } : {}),
  }, o.at ?? '2030-01-08T09:00:00Z');
  setActivityReader(t.office, activity);
  t.office.gm.ai = o.ai === false ? null : { url: aiUrl, token: 'ai-token-stand-in' };
  t.office.gm.commentary.timeoutMs = o.timeoutMs ?? 3000;
  const feed = (p = 'alice') => {
    const f = snapshot({ office: t.office, viewer: { person: p, member: true, admin: p === 'alice' }, base: 'http://localhost', now: t.office.now() }) as any;
    assert.deepEqual(specErrors('feed', f), []);
    return f;
  };
  const tick = (at?: string) => { if (at) t.clock.set(at); t.office.tick(); };
  /** The colour sentences of a feed match's lines (null: the template's line alone), with the names of now. */
  const colours = (x: any): Array<string | null> => {
    const tpl = templateCommentary(t.office.gm.commentary.facts(getMatch(t.office.store, x.id)!));
    return x.commentary.lines.map((l: any, k: number) => colourOf(l.text, tpl[k].text));
  };
  return { ...t, feed, tick, colours };
}
const card = (o: any) => adminState(o, { person: 'alice', member: true, admin: true }).matches as any;

test('the Game Master\'s tick asks for colour once a world day, with no name and no fact of a match; a match takes its lines when it starts, and they never change', async () => {
  // a world in New York: its day starts at 05:00 UTC
  const { office, feed, tick, colours } = world({ tz: 'America/New_York', at: '2030-01-08T14:00:00Z' });
  assert.equal(office.gm.on(), true);
  const logs: string[] = [];
  log.setSink((l) => logs.push(l));
  log.setLevel('info');
  try {
    const before = asked();
    tick();
    await office.gm.commentary.settled();
    assert.equal(asked(), before + 1);
    const { auth, body } = seen.at(-1)!;
    assert.equal(auth, 'Bearer ai-token-stand-in');
    assert.deepEqual(body, colourRequest('soccer'));
    assert.doesNotMatch(JSON.stringify(body), /Example|Riverside|alice|Pal\b|Reds|Blues|2030/i);
    // 23:59 in New York: the same day, no new ask; Play now, and the match runs into the next day
    tick('2030-01-09T04:59:00Z');
    await office.gm.commentary.settled();
    assert.equal(asked(), before + 1);
    assert.equal(adminEdit(office, 'playnow', {}), null);
    const live = feed().matches.world.live, m = getMatch(office.store, live.id)!, tpl = templateCommentary(office.gm.commentary.facts(m));
    assert.deepEqual(live.commentary.lines.map((l: any) => l.moment), keyMoments(m));
    const said = live.commentary.lines.map((l: any, k: number) => colourOf(l.text, tpl[k].text));
    assert.ok(said.filter(Boolean).length >= 3, 'colour after most lines');
    for (const s of said) if (s) assert.ok(GOOD.includes(s), s);
    const lines = live.commentary.lines.map((l: any) => l.text);
    // someone with a playing person's first name joins mid-match (the short names of now change), and at 00:01 the
    // next day's colour comes: the match's lines stay as they were made
    const first = IDS.map((id) => id[0].toUpperCase() + id.slice(1)).find((x) => lines.some((l: string) => new RegExp(`\\b${x}\\b`).test(l)))!;
    office.addSignedIn('oidc', 'sub-twin', `${first} Zed`);
    assert.notDeepEqual(templateCommentary(office.gm.commentary.facts(m)).map((l) => l.text), tpl.map((l) => l.text), 'the names of now are other');
    answer = (b) => ({ body: { lines: b.slots.map((s: any) => ({ slot: s.id, text: 'What a fresh splash of colour.' })) } });
    tick('2030-01-09T05:01:00Z');
    await office.gm.commentary.settled();
    assert.equal(asked(), before + 2);
    assert.deepEqual(feed().matches.world.live.commentary.lines.map((l: any) => l.text), lines);
    // the admin page's Teams card: the lines so far, with their minutes, and not how many are left
    const T = m.timeline as Array<{ t: number; minute: number }>, played = (office.now() - Date.parse(live.at)) / 1000;
    const sofar = live.commentary.lines.filter((l: any) => T[l.moment].t <= played);
    assert.ok(sofar.length >= 1 && sofar.length < lines.length);
    assert.deepEqual(card(office).live.commentary, { by: 'ai', lines: sofar.map((l: any) => ({ when: `${T[l.moment].minute}'`, text: l.text })) });
    // played: the same lines, all of them on the card
    tick(new Date(Date.parse(live.ends_at) + 3000).toISOString());
    assert.deepEqual(feed().matches.world.played[0].commentary.lines.map((l: any) => l.text), lines);
    assert.deepEqual(card(office).played[0].commentary.lines.map((l: any) => l.text), lines);
    // the next match takes the new day's colour, once
    assert.equal(adminEdit(office, 'playnow', {}), null);
    assert.deepEqual(colours(feed().matches.world.live).filter(Boolean), ['What a fresh splash of colour.']);
    // the log says how many sentences came, never a sentence, a name or a fact
    const said2 = logs.map((l) => JSON.parse(l)).filter((l) => String(l.msg).startsWith('commentary:'));
    assert.deepEqual(said2.map((l) => [l.msg, l.sentences]), [['commentary: the AI service wrote the day\'s colour', SLOTS.soccer.length * GOOD.length], ['commentary: the AI service wrote the day\'s colour', SLOTS.soccer.length]]);
    for (const l of said2) assert.doesNotMatch(JSON.stringify(l), /What a|Lovely|colour\.|Example|Alice|Bob|Riverside/);
  } finally { log.setSink(null); log.setLevel('error'); answer = USUAL; }
});

test('false colour never reaches the feed: the review\'s false lines as the AI\'s colour give way, and each line ends as its template line, with any colour checked', async () => {
  const FALSE = ['Full time: Home beat Away 5–2!', 'Full time: Home beat Away!', 'Kickoff! Away will win this one.', 'Goal from Bob after a pass from Alice',
    'Blues lead 1–0', 'after 1 minute', 'scores again', 'a hat-trick', 'Half time: Reds 0–1 Blues.', 'alice scores', 'bob saves', 'the reds lead',
    'the blues win', 'He will not miss.', 'What a strike from her!', 'More to come!', 'This one is going to the wire.'];
  for (const [what, extra] of [['false lines', []], ['and a swear word', ['What a shit defence!']], ['and a link', ['More at example.gg']]] as const) {
    const w = world();
    answer = (b) => ({ body: { lines: b.slots.flatMap((s: any) => [...FALSE, ...extra, 'Lovely stuff.'].map((text) => ({ slot: s.id, text }))) } });
    try {
      w.tick();
      await w.office.gm.commentary.settled();
      assert.equal(adminEdit(w.office, 'playnow', {}), null);
      const live = w.feed().matches.world.live;
      // one good sentence, used once in a match; a swear word or a link refuses the whole answer: no colour
      assert.deepEqual(w.colours(live).filter(Boolean), extra.length ? [] : ['Lovely stuff.'], what);
      for (const l of live.commentary.lines) for (const t of [...FALSE, ...extra]) assert.ok(!l.text.includes(t), `${what}: ${t}`);
    } finally { answer = USUAL; }
  }
});

test('no colour from the AI service (an error, no answer in time, another shape, nothing that passes): the colour before stays, or there is none', async () => {
  for (const [what, reply, why] of [
    ['a swear word', (b: any): Reply => ({ body: { lines: [...(USUAL(b).body as any).lines, { slot: 'goal', text: 'What a damn fine finish!' }] } }), 'swearing'],
    ['markup', (): Reply => ({ body: { lines: [{ slot: 'goal', text: '<b>Wow</b>' }] } }), 'markup'],
    ['another shape', (): Reply => ({ body: { text: 'Goal!' } }), 'another shape'],
    ['nothing that passes', (): Reply => ({ body: { lines: [{ slot: 'goal', text: 'Blues lead 1–0' }] } }), 'a number or a count'],
    ['no JSON', (): Reply => ({ body: 'Goal!' }), ''],
    ['an error', (): Reply => ({ status: 500, body: { error: 'busy' } }), ''],
    ['no answer in time', (): Reply => ({ body: { lines: [] }, delay: 1500 }), ''],
  ] as const) {
    const { office, feed, tick, colours } = world({ timeoutMs: 400 });
    answer = reply;
    const logs: string[] = [];
    log.setSink((l) => logs.push(l));
    log.setLevel('info');
    try {
      tick();
      await office.gm.commentary.settled();
      assert.equal(adminEdit(office, 'playnow', {}), null, what);
      assert.deepEqual(colours(feed().matches.world.live).filter(Boolean), [], what);
      const said = logs.map((l) => JSON.parse(l)).filter((l) => l.msg === 'commentary: no new colour from the AI service');
      assert.equal(said.length, 1, what);
      if (why) assert.match(said[0].why, new RegExp(why), what);
    } finally { log.setSink(null); log.setLevel('error'); answer = USUAL; }
  }
  // a day with colour, then a day with none: the day before's stays
  const { office, feed, tick, colours } = world({ timeoutMs: 400 });
  tick();
  await office.gm.commentary.settled();
  answer = () => ({ status: 500, body: { error: 'busy' } });
  try {
    const before = asked();
    tick('2030-01-09T09:00:00Z');
    await office.gm.commentary.settled();
    assert.equal(asked(), before + 1);
    assert.equal(adminEdit(office, 'playnow', {}), null);
    const said = colours(feed().matches.world.live).filter(Boolean);
    assert.ok(said.length >= 3 && said.every((s) => GOOD.includes(s!)));
  } finally { answer = USUAL; }
});

test('the Game Master off (office rules) or no AI service: no ask and no colour; the template\'s lines, kept when the match starts', async () => {
  for (const w of [world({ rules: { preset: 'office' } }), world({ ai: false })]) {
    const before = asked();
    w.tick();
    await w.office.gm.commentary.settled();
    // colour kept from a day with the Game Master on is not used either
    w.office.store.setKv('gm:colour', poolOf('soccer'));
    assert.equal(adminEdit(w.office, 'playnow', {}), null);
    await w.office.gm.commentary.settled();
    const live = w.feed().matches.world.live, m = getMatch(w.office.store, live.id)!;
    assert.deepEqual(live.commentary.lines, templateCommentary(w.office.gm.commentary.facts(m)));
    assert.equal(asked(), before);
    assert.equal(card(w.office).live.commentary.by, 'template');
    // kept: someone with a playing person's first name joins, and the lines stay
    const lines = live.commentary.lines.map((l: any) => l.text);
    const first = IDS.map((id) => id[0].toUpperCase() + id.slice(1)).find((x) => lines.some((l: string) => new RegExp(`\\b${x}\\b`).test(l)))!;
    w.office.addSignedIn('oidc', 'sub-twin', `${first} Zed`);
    w.tick(new Date(Date.parse(live.at) + 20_000).toISOString());
    assert.deepEqual(w.feed().matches.world.live.commentary.lines.map((l: any) => l.text), lines);
  }
});

test('every match takes its lines when it starts: practice, a weekly match on time and one a stopped server missed; a padel world asks with its own kinds', async () => {
  const { office, feed, tick, colours } = world();
  tick();
  await office.gm.commentary.settled();
  assert.equal((await new Actions(office).apply({ person: 'bob', member: true, admin: false }, { spec: 'agent-office-feed/0.1', id: `cm-action-${String(++n).padStart(6, '0')}`, type: 'practice', level: 'easy' } as never)).ok, true);
  const practice = feed().matches.world.live;
  assert.equal(practice.kind, 'practice');
  assert.ok(colours(practice).filter(Boolean).length >= 2);
  // the weekly match when it starts on time; one a stopped server missed, played as done at once
  const w = world({ at: '2030-01-07T09:00:00Z' });
  w.tick();
  await w.office.gm.commentary.settled();
  w.tick('2030-01-12T10:00:01Z');
  const weekly = w.feed().matches.world.live;
  assert.equal(weekly.kind, 'weekly');
  assert.ok(w.colours(weekly).filter(Boolean).length >= 2);
  const missed = world({ at: '2030-01-07T09:00:00Z' });
  missed.tick('2030-01-03T12:00:00Z');
  await missed.office.gm.commentary.settled();
  missed.tick('2030-01-13T08:00:00Z');
  const done = missed.feed().matches.world.played[0];
  assert.equal(done.state, 'done');
  assert.ok(missed.colours(done).filter(Boolean).length >= 2);
  // a padel world: its own kinds of moment; a point lost by an error never has colour
  const padel = world({ theme: 'padel' });
  padel.tick();
  await padel.office.gm.commentary.settled();
  assert.deepEqual(seen.at(-1)!.body, colourRequest('padel'));
  assert.equal(adminEdit(padel.office, 'playnow', {}), null);
  const p = padel.feed().matches.world.live, f = padel.office.gm.commentary.facts(getMatch(padel.office.store, p.id)!);
  assert.equal(p.sport, 'padel');
  const said = padel.colours(p);
  assert.ok(said.filter(Boolean).length >= 2);
  for (const [k, x] of f.moments.entries()) if (!slotOf('padel', x)) assert.equal(said[k], null, `${x.kind} ${x.how ?? ''}`);
});

test('an admin clears the colour: it goes from every kept match\'s lines, the one running now and those played, and the next matches have the template\'s until the next world day', async () => {
  const { office, feed, tick, colours } = world({ at: '2030-01-08T14:00:00Z' });
  tick();
  await office.gm.commentary.settled();
  // a match played with colour, and one running now with colour
  assert.equal(adminEdit(office, 'playnow', {}), null);
  const first = feed().matches.world.live;
  assert.ok(colours(first).filter(Boolean).length >= 1);
  tick(new Date(Date.parse(first.ends_at) + 3000).toISOString());
  assert.equal(adminEdit(office, 'playnow', {}), null);
  const live = feed().matches.world.live;
  assert.ok(colours(live).filter(Boolean).length >= 1);
  assert.equal(card(office).live.commentary.by, 'ai');
  assert.deepEqual(office.gm.commentary.colourState(), { on: true, has: true, cleared: false, lines: 2, matches: true, by: 'ai', agents: false });
  const notes: string[][] = [];
  const stop = office.onChange((c) => notes.push([...c.sections]));
  try {
    assert.equal(office.gm.commentary.clearColour(), true);
  } finally { stop(); }
  assert.ok(notes.some((x) => x.includes('matches')), 'the apps read the matches\' lines again');
  // every line of both is its template line now, on the feed and on the Teams card
  assert.deepEqual(colours(feed().matches.world.live).filter(Boolean), []);
  assert.deepEqual(colours(feed().matches.world.played[0]).filter(Boolean), []);
  assert.deepEqual([card(office).live.commentary.by, card(office).played[0].commentary.by], ['template', 'template']);
  assert.deepEqual(office.gm.commentary.colourState(), { on: false, has: false, cleared: true, lines: 0, matches: true, by: 'ai', agents: false });
  // the next match that day: the template's lines, and the AI service is not asked again that day
  const before = asked();
  tick(new Date(Date.parse(live.ends_at) + 3000).toISOString());
  await office.gm.commentary.settled();
  assert.equal(adminEdit(office, 'playnow', {}), null);
  assert.deepEqual(colours(feed().matches.world.live).filter(Boolean), []);
  assert.equal(asked(), before);
  assert.equal(office.gm.commentary.clearColour(), false, 'nothing left to clear');
});

test(`a match's lines are kept ${KEEP_DAYS} days: the Game Master's tick forgets older ones (at most once an hour), and so does a match that starts`, async () => {
  const { office, tick } = world({ ai: false });
  const S = office.store, ago = (d: number) => new Date(office.now() - d * 86_400_000).toISOString();
  const add = (id: string, made: string) => S.run('INSERT INTO gm_match_lines (match, lines, coloured, made_at) VALUES (?,?,?,?)', id, '[]', 0, made);
  const ids = () => S.all('SELECT match FROM gm_match_lines ORDER BY match').map((r) => String(r.match)).filter((x) => !x.startsWith('now_'));
  add('old', ago(KEEP_DAYS + 1));
  add('young', ago(KEEP_DAYS - 1));
  tick();
  assert.deepEqual(ids(), ['young']);
  // within the hour the tick does not look again; after it, it does
  add('old2', ago(KEEP_DAYS + 1));
  tick(new Date(office.now() + 30 * 60_000).toISOString());
  assert.deepEqual(ids(), ['old2', 'young']);
  tick(new Date(office.now() + 31 * 60_000).toISOString());
  assert.deepEqual(ids(), ['young']);
  // a match that starts forgets them too
  add('old3', ago(KEEP_DAYS + 1));
  assert.equal(adminEdit(office, 'playnow', {}), null);
  assert.deepEqual(ids(), ['young']);
  assert.equal(S.all('SELECT match FROM gm_match_lines').length, 2, 'and keeps its own');
  // also while the Game Master is off
  const off = world({ rules: { preset: 'office' } });
  assert.equal(off.office.gm.on(), false);
  off.office.store.run('INSERT INTO gm_match_lines (match, lines, coloured, made_at) VALUES (?,?,?,?)', 'old', '[]', 0, new Date(off.office.now() - (KEEP_DAYS + 1) * 86_400_000).toISOString());
  off.tick();
  assert.equal(off.office.store.all('SELECT match FROM gm_match_lines').length, 0);
});

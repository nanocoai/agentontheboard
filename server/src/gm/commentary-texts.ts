// The match commentary's words (spec/docs/game-master.md, Match commentary): the key moments of a world match's
// timeline and their facts, the template that states each moment's facts in a line, and the AI service's colour.
// The colour is a short sentence for a kind of moment ("What a finish!" for a goal), written ahead of any match from
// no names and no facts of a match, and checked word by word: it never says a name, a number, a score or a result,
// what comes later, he or she, or another kind of moment's words. A line is its moment's template line, and maybe one
// colour sentence after it; the facts are always the template's.
import { askAi, CHECK_TIMEOUT_MS, type CheckerConfig } from '../activity/checker.ts';
import { hash32 } from '../matches/rng.ts';
import type { MatchRow, MatchSide } from '../matches/store.ts';
import type { SoccerMoment } from '../matches/soccer.ts';
import type { PadelMoment } from '../matches/padel.ts';
import { BLOCKED, CASELESS, GENDERED, LINK, NUMBER_WORDS, PLAIN, STARTERS, SWEARING, own } from './texts.ts';
import { NO_NAME, plain } from './names.ts';
import { nameIn } from '../one-line.ts';

/** Lines in a match, at most, and the least time between two lines that may be left out (seconds). */
export const LINES_MAX = 20, LINE_GAP = 5;
/** A colour sentence's characters at most, the sentences asked for each kind of moment, and the most kept of them
 *  (the checks refuse some). */
export const COLOUR_MAX = 60, COLOURS_ASKED = 12, COLOURS_PER_SLOT = 8;

export type Pair = [number, number];
type Side = 'home' | 'away';
export type Sport = 'soccer' | 'padel';
export type MomentKind = 'kickoff' | 'goal' | 'save' | 'wide' | 'half_time' | 'end' | 'start' | 'point' | 'game' | 'set';
/** One key moment's facts: all its template line says. Names are short names (never ids); pairs are home first. */
export interface MomentFacts {
  /** The timeline's index. */
  moment: number;
  kind: MomentKind;
  /** The team that did it or won it (a padel point lost by an error: the side that won it). */
  team?: string;
  /** Who did it (a padel point that the other side lost by an error has none); a goal's pass; a saved shot's shooter. */
  by?: string; assist?: string; shot_by?: string;
  /** Soccer: the match clock, the half, the score after the moment; a goal: the scorer's goals in the match so far. */
  minute?: number; half?: number; score?: Pair; goals?: number;
  /** Padel: the set and its game; a point: how it ended, the rally's shots, what it won (a game, the set, the match). */
  set?: number; game?: number; how?: string; shots?: number; golden?: boolean; tiebreak?: boolean; break?: boolean;
  wins?: 'game' | 'set' | 'match';
  /** Padel, after the moment: the games of the set, the sets, the points of the game (as shown: 15, 30, 40). */
  games?: Pair; sets?: Pair; points?: Pair;
  /** Padel's end: each set's games. */
  set_games?: Pair[];
  /** The end: the winning team, or null for a draw. */
  winner?: string | null;
  /** Padel's start: the players and the format. */
  players?: { home: string[]; away: string[] };
  format?: { sets: number; games: number };
}
/** A match's commentary facts: the teams with their players' names, and the key moments. */
export interface CommentaryFacts {
  /** The match's id. */
  match: string;
  world: { name: string; theme: string };
  sport: Sport;
  home: { name: string; players: string[] };
  away: { name: string; players: string[] };
  moments: MomentFacts[];
}
/** A line of the commentary: the timeline's moment it is about, and what is said. */
export interface Line { moment: number; text: string }

// ---- the key moments ----
/** The timeline's moments that get a line, by index, oldest first. Always: the start, each goal (soccer), half time,
 *  each set but the last (padel) and the end. Then, as long as there is room (LINES_MAX) and each is at least LINE_GAP
 *  seconds from the others, spread over the match: soccer's saves and the second half's kickoff, then shots that went
 *  wide; padel's key points that won a game, then the other key points and long rallies, then the games. */
export function keyMoments(m: MatchRow): number[] {
  const tl = m.timeline as Array<{ t: number }>;
  const levels: number[][] = [[], [], [], []];
  if (m.sport === 'soccer') {
    const T = m.timeline as SoccerMoment[];
    T.forEach((x, i) => {
      if (i === 0 || x.kind === 'goal' || x.kind === 'half_time' || x.kind === 'end') levels[0].push(i);
      else if (x.kind === 'save' || (x.kind === 'kickoff' && T[i - 1]?.kind === 'half_time')) levels[1].push(i);
      else if (x.kind === 'shot' && x.result === 'wide') levels[2].push(i);
    });
  } else {
    // a key point that wins a game says the game too (its game gets no line of its own); one that wins a set or the
    // match is the set's or the end's line
    const T = m.timeline as PadelMoment[];
    let last = -1;
    T.forEach((x, i) => { if (x.kind === 'set') last = i; });
    const covered = new Set<number>();
    T.forEach((x, i) => {
      if (x.kind === 'start' || x.kind === 'end' || (x.kind === 'set' && i !== last)) levels[0].push(i);
      else if (x.kind === 'point' && x.highlight) {
        if (T[i + 1]?.kind !== 'game') levels[2].push(i);
        else if (T[i + 2]?.kind !== 'set') { levels[1].push(i); covered.add(i + 1); }
      } else if (x.kind === 'game' && !covered.has(i)) levels[3].push(i);
    });
  }
  // the first level whole (the end first, if there were ever more than LINES_MAX); then, level by level, the moment
  // farthest from those chosen, while one is LINE_GAP away
  const end = tl.length - 1;
  const out = [...levels[0].filter((i) => i === end), ...levels[0].filter((i) => i !== end)].slice(0, LINES_MAX);
  const gap = (i: number): number => out.reduce((g, j) => Math.min(g, Math.abs(tl[i].t - tl[j].t)), Infinity);
  for (const pool of levels.slice(1)) {
    const left = [...pool];
    while (out.length < LINES_MAX && left.length) {
      let best = -1, far = -1;
      left.forEach((i, k) => { const g = gap(i); if (g > far) { far = g; best = k; } });
      if (far < LINE_GAP) break;
      out.push(left.splice(best, 1)[0]);
    }
  }
  return out.sort((a, b) => a - b);
}

// ---- the facts ----
const TENNIS = [0, 15, 30, 40];
/** A padel game's points as shown (0, 15, 30, 40; a tie-break's plain count); none past 40 (advantages). */
const shown = (p: Pair, tiebreak: boolean): Pair | undefined => (tiebreak ? [p[0], p[1]] : p[0] <= 3 && p[1] <= 3 ? [TENNIS[p[0]], TENNIS[p[1]]] : undefined);
const pair = (p: readonly number[]): Pair => [p[0], p[1]];
const clean = <T extends object>(o: T): T => { for (const k of Object.keys(o) as Array<keyof T>) if (o[k] === undefined) delete o[k]; return o; };

/** The facts of a match's key moments, with each person's and bot's name from `names` (short names: names.ts). */
export function commentaryFacts(m: MatchRow, names: Map<string, string>, world: { name: string; theme: string }): CommentaryFacts {
  const name = (id: string | undefined): string | undefined => (id ? names.get(id) ?? NO_NAME : undefined);
  const teamOf = (side: Side | undefined): string | undefined => (side ? plain(m[side].name) || NO_NAME : undefined);
  const sideNames = (s: MatchSide): string[] => s.players.map((p) => name(p.id)!);
  const keys = keyMoments(m);
  const moments: MomentFacts[] = [];
  if (m.sport === 'soccer') {
    const T = m.timeline as SoccerMoment[];
    // the score, the half and each scorer's goals after each moment
    const score: Pair[] = [], half: number[] = [], goals: number[] = [];
    const by = new Map<string, number>();
    let now: Pair = [0, 0], h = 1;
    T.forEach((x, i) => {
      if (x.kind === 'goal') { now = x.score ? pair(x.score) : x.side === 'home' ? [now[0] + 1, now[1]] : [now[0], now[1] + 1]; if (x.by) by.set(x.by, (by.get(x.by) || 0) + 1); }
      score[i] = now; half[i] = h; goals[i] = x.by ? by.get(x.by) || 0 : 0;
      if (x.kind === 'half_time') h = 2;
    });
    for (const i of keys) {
      const x = T[i], base = { moment: i, minute: x.minute, half: half[i], score: score[i] };
      if (x.kind === 'kickoff') moments.push(clean({ ...base, kind: 'kickoff' as const, team: teamOf(x.side), by: name(x.by) }));
      else if (x.kind === 'goal') moments.push(clean({ ...base, kind: 'goal' as const, team: teamOf(x.side), by: name(x.by), assist: name(x.assist), goals: goals[i] }));
      else if (x.kind === 'save') moments.push(clean({ ...base, kind: 'save' as const, team: teamOf(x.side), by: name(x.by), shot_by: T[i - 1]?.kind === 'shot' ? name(T[i - 1].by) : undefined }));
      else if (x.kind === 'shot') moments.push(clean({ ...base, kind: 'wide' as const, team: teamOf(x.side), by: name(x.by) }));
      else if (x.kind === 'half_time') moments.push({ ...base, kind: 'half_time' });
      else if (x.kind === 'end') {
        const [a, b] = score[i];
        moments.push({ ...base, kind: 'end', winner: a === b ? null : teamOf(a > b ? 'home' : 'away')! });
      }
    }
  } else {
    const T = m.timeline as PadelMoment[];
    const home = new Set(m.home.players.map((p) => p.id));
    const sideOf = (id: string | undefined): Side | undefined => (id ? (home.has(id) ? 'home' : 'away') : undefined);
    const F = m.format as { sets?: number; games?: number };
    const setGames = T.filter((x) => x.kind === 'set').map((x) => pair(x.score.games));
    for (const i of keys) {
      const x = T[i], base = { moment: i };
      if (x.kind === 'start') {
        moments.push({ ...base, kind: 'start', players: { home: sideNames(m.home), away: sideNames(m.away) }, format: { sets: Number(F.sets) || 1, games: Number(F.games) || 6 } });
      } else if (x.kind === 'point') {
        // a point that wins a game says the score after it (and after the set, and the match, when it wins those too)
        const wins = T[i + 1]?.kind !== 'game' ? undefined : T[i + 2]?.kind !== 'set' ? 'game' : T[i + 3]?.kind === 'end' ? 'match' : 'set';
        const after = wins ? T[i + (wins === 'game' ? 1 : 2)].score : x.score;
        moments.push(clean({
          ...base, kind: 'point' as const, set: x.set, game: x.game, team: teamOf(x.side), how: x.how, by: x.how === 'error' ? undefined : name(x.by), shots: x.shots,
          golden: x.golden || undefined, tiebreak: x.tiebreak || undefined, wins, games: pair(after.games), sets: pair(after.sets), points: wins ? undefined : shown(pair(x.score.points), !!x.tiebreak),
        }));
      } else if (x.kind === 'game') {
        // a break: the side that did not serve the game won it (a tie-break has no server of its own)
        const first = T.find((p) => p.kind === 'point' && p.set === x.set && p.game === x.game);
        const brk = first && !first.tiebreak && sideOf(first.serve) !== x.side;
        moments.push(clean({ ...base, kind: 'game' as const, set: x.set, game: x.game, team: teamOf(x.side), break: brk || undefined, games: pair(x.score.games), sets: pair(x.score.sets) }));
      } else if (x.kind === 'set') {
        moments.push(clean({ ...base, kind: 'set' as const, set: x.set, team: teamOf(x.side), games: pair(x.score.games), sets: pair(x.score.sets) }));
      } else if (x.kind === 'end') {
        moments.push({ ...base, kind: 'end', winner: teamOf(x.side) ?? null, sets: pair(x.score.sets), set_games: setGames });
      }
    }
  }
  return {
    match: m.id, world, sport: m.sport as 'soccer' | 'padel',
    home: { name: plain(m.home.name) || NO_NAME, players: sideNames(m.home) },
    away: { name: plain(m.away.name) || NO_NAME, players: sideNames(m.away) },
    moments,
  };
}

// ---- the colour (POST <OFFICE_AI_URL>/v1/match-commentary) ----
/** The kinds of moment a colour sentence is for (its slot), by sport, with what the AI service reads about each.
 *  None for the moments that sum up the score (half time, the second half's kickoff and the end; padel's games,
 *  breaks, sets and end): any feeling there says something of the score, and so was false in many matches ("All
 *  square at the break." after a 3–0 half). */
export const SLOTS: Record<Sport, ReadonlyArray<{ id: string; about: string }>> = {
  soccer: [
    { id: 'kickoff', about: 'The match kicks off.' },
    { id: 'goal', about: 'A goal goes in.' },
    { id: 'save', about: 'The keeper saves a shot.' },
    { id: 'wide', about: 'A shot misses the goal.' },
  ],
  padel: [
    { id: 'start', about: 'The match starts.' },
    { id: 'smash', about: 'A point ends with a smash.' },
    { id: 'volley', about: 'A point ends with a volley at the net.' },
    { id: 'clean_shot', about: 'A point ends with a clean shot that nobody reaches.' },
    { id: 'rally', about: 'A long rally ends with a fine shot.' },
    { id: 'golden', about: 'A golden point: one point takes the game, and a fine shot wins it.' },
  ],
};
/** A key moment's slot, or null: none for the moments that sum up the score (SLOTS), and none for a padel point
 *  lost by an error (a colour never says whose it was). */
export function slotOf(sport: Sport, mo: MomentFacts): string | null {
  if (sport === 'soccer') {
    if (mo.kind === 'kickoff') return mo.half === 2 ? null : 'kickoff';
    return mo.kind === 'goal' || mo.kind === 'save' || mo.kind === 'wide' ? mo.kind : null;
  }
  if (mo.kind === 'start') return 'start';
  if (mo.kind !== 'point' || (mo.how !== 'smash' && mo.how !== 'volley' && mo.how !== 'winner')) return null;
  return mo.golden ? 'golden' : (mo.shots ?? 0) >= 10 ? 'rally' : mo.how === 'winner' ? 'clean_shot' : mo.how;
}

/** What the AI service reads: the sport and its slots, each with what it is about. No name and no fact of a match. */
export interface ColourRequest { sport: Sport; per_slot: number; max_chars: number; slots: Array<{ id: string; about: string }> }
export const colourRequest = (sport: Sport): ColourRequest => ({ sport, per_slot: COLOURS_ASKED, max_chars: COLOUR_MAX, slots: SLOTS[sport].map((s) => ({ ...s })) });
/** Asks the AI service for colour sentences. The answer is checked by checkColours. */
export function askColours(cfg: CheckerConfig, req: ColourRequest, timeoutMs = CHECK_TIMEOUT_MS): Promise<unknown> {
  return askAi(cfg, '/v1/match-commentary', req, timeoutMs, 'the AI service');
}

// ---- the checks on a colour sentence ----
/** A regex of whole words and phrases ("_": any spaces; "'": either apostrophe), in any case. */
function wordsRe(list: string): RegExp {
  const ws = list.trim().split(/\s+/).sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/_/g, '\\s+').replace(/'/g, "['’]"));
  return new RegExp(`(?<![\\p{L}\\p{M}])(?:${ws.join('|')})(?![\\p{L}\\p{M}])`, 'iu');
}
/** Words of one kind of moment: a colour sentence has them only at its own kinds (no goal words at a moment that is
 *  not a goal, no smash words at a volley). The words of the kinds with no colour (SLOTS) are never said (NEVER). */
const FAMILIES: Record<Sport, Array<{ slots: string[]; re: RegExp }>> = {
  soccer: [
    { slots: ['goal'], re: wordsRe(`goal goals net nets netted netting finish finishes finished finishing finisher scorer scorers celebrate
      celebrates celebrated celebrating celebration celebrations stunner stunners worldie worldies bulge bulges bulging ripple ripples rippling
      clinical`) },
    { slots: ['save'], re: wordsRe(`save saves saved saving keeper keepers goalkeeper goalkeepers goalie goalies glove gloves deny denies
      denied denying stop stops stopped stopping block blocks blocked blocking reflex reflexes keeps_out kept_out keeps_it_out kept_it_out
      hand hands shot-stopper shot-stopping sticks`) },
    { slots: ['wide'], re: wordsRe('miss misses missed missing target') },
    { slots: ['wide', 'save'], re: wordsRe('close closer nearly almost agonisingly agonizingly') },
    { slots: ['kickoff'], re: wordsRe(`kickoff kickoffs kick-off kick_off kicks_off kicked_off start starts started starting begin begins began
      beginning underway under_way get_going gets_going here_we_go off_we_go whistle whistles`) },
  ],
  padel: [
    { slots: ['smash'], re: wordsRe('smash smashes smashed smashing overhead overheads') },
    { slots: ['volley'], re: wordsRe('volley volleys volleyed volleying net nets') },
    { slots: ['rally'], re: wordsRe('rally rallies exchange exchanges') },
    { slots: ['golden'], re: wordsRe('golden') },
    { slots: ['start'], re: wordsRe('start starts started starting begin begins began beginning underway under_way here_we_go off_we_go') },
  ],
};
/** Words a colour sentence never has, by what they would say: only the template says the facts. */
const NEVER: Array<{ why: string; re: RegExp; sport?: Sport }> = [
  { why: 'a word of the score or a result', re: wordsRe(`score scores scored scoring scoreline scorelines scoreboard lead leads leading led ahead
    behind level levels levelled leveled levelling leveling equal equals equalise equalises equalised equalising equaliser equalisers equalize
    equalizes equalized equalizing equalizer equalizers win wins won winning winner winners beat beats beaten beating lose loses lost losing
    loss losses draw draws drawn drew drawing tie ties tied tying victory victories victorious defeat defeats defeated comeback comebacks trail
    trails trailed trailing margin clinch clinches clinched clinching seal seals sealed sealing decider deciders decisive deciding champion
    champions championship unbeaten undefeated nil deuce advantage in_front on_top cruise cruises cruising romp romps thrash thrashes
    thrashing rout routs hammer hammers hammered hammering whitewash game_point set_point match_point break_point upset upsets revenge
    tears cry cries cried crying weep weeps wept heartbreak heartbreaking heartbroken agony despair misery miserable gutted dejected devastated
    devastating crushed crushing sad sadness sorrow glory triumph triumphs triumphant comfortable comfortably easy easily stroll strolls
    strolling cakewalk walkover one-sided lopsided thriller thrillers nail-biter nail-biters nailbiter humdinger square squared apiece
    straight_sets deadlock deadlocked goalless scoreless separate separates separated separating settle settles settled settling prevail
    prevails prevailed prevailing did_it done_it hold_on holds_on holding_on held_on back_in_it still_in_it in_it_now keeps_them_in_it
    keep_them_in_it nothing_in_it game_on all_to_play_for everything_to_play_for anyone's anyones anybody's anybodys chase chases chased
    chasing mountain mountains fair fairly unfair classic classics favourite favourites favorite favorites underdog underdogs marathon
    marathons honours_even honors_even spoils parity stalemate neck_and_neck evenly even_stevens momentum respond responds responded
    responding response consolation cushion breathing_space pegged_back run_of_play out_of_nothing crucial vital must-win match-saving
    match_saving dead_and_buried justice deserved deserve deserves undeserved heartache saves_the_day save_the_day saved_the_day
    quiet quieter quietly quieten quietens quietened silence silenced silences silent stunned stun stuns hush hushed groan groans groaned
    boo boos booed booing jeer jeers jeered better_side better_sides better_team better_teams stronger_side stronger_team weaker_side
    weaker_team takes_this_one take_this_one took_this_one to_the_good changes_everything change_everything changed_everything game_changer
    game-changer gamechanger game_changers game-changers turning_point turning_points breakthrough breakthroughs on_terms level_terms clean_sheet
    clean_sheets intact shutout shutouts shut_out shuts_out drought droughts reply replies replied replying hit_back hits_back off_the_mark
    way_back lifeline lifelines hope hopes hoped hoping hopeful hopeless restore restores restored restoring fightback fightbacks fight_back
    fights_back fought_back fighting_back fight_on the_one in_the_game rampant floodgates in_control in_charge dagger daggers odds need needs
    needed needing let-off let_off reprieve important tight tighter decide decides decided swings_it swung_it swing_it swings_the swung_the
    comes_down_to come_down_to came_down_to breathing_room contest contests saw_that_coming saw_it_coming see_that_coming see_it_coming`) },
  { why: 'a word of the teams\' past or standing, which the colour cannot know', re: wordsRe(`derby derbies rematch rematches grudge grudges
    rivalry rivalries table tables top_of_the_table league leagues standings`) },
  { why: 'a word of what comes later', re: wordsRe(`will won't wont shall gonna later eventually soon next tomorrow destined should going_to go_on_to
    goes_on_to went_on_to gone_on_to more_to_come still_to_come to_come about_to bound_to sure_to yet_to coming_up in_store expect expects
    expected expecting expectation expectations await awaits awaited awaiting`) },
  { why: 'a number or a count', re: wordsRe('again another once twice thrice double doubles treble triple brace braces hat-trick hat-tricks hattrick couple pair') },
  { why: 'a word of time', re: wordsRe(`minute minutes second seconds hour hours early earlier late latest stoppage clock opener opening last today
    tonight day days night nights morning afternoon evening week weekend season year finally at_long_last wait_is_over wait_over still_waiting
    long_wait all_match all_game whole_match whole_game`) },
  // a team by its colour too ("The reds hit it hard!"): the apps show each team in its colour
  { why: 'a side', re: wordsRe(`home away_side away_team away_fans away_end away_crowd away_goal away_goals hosts visitors visiting reds blues greens
    whites blacks yellows oranges purples pinks golds greys grays`) },
  { why: 'a word of how it happened, which the colour cannot know', re: wordsRe(`range ranged post posts woodwork bar bars crossbar upright
    uprights wide sitter sitters open_goal empty_net point-blank point_blank thunderbolt thunderbolts rocket rockets screamer screamers piledriver
    piledrivers curler curlers curled curling bender benders top_corner bottom_corner far_post near_post top_bins edge_of_the_box edge_of_the_area
    box six-yard toe-poke toe_poke backheel back-heel slotted slots_home slot_home blasted blasts lashed lashes thumped thumps rifled rifles poked
    pokes tucked tucks nodded nods glancing bullet bullets inches whisker full_stretch stretch outstretched dive dives dived diving catch catches
    caught palm palms palmed parry parries parried tip tips tipped fingertip fingertips smother smothers smothered claim claims claimed gather
    gathers gathered punch punches punched throw throws threw thrown fence fences glass wall walls bandeja bandejas vibora viboras víbora víboras
    chiquita chiquitas bajada bajadas drop_shot drop-shot dropshot down_the_line cross-court crosscourt cross_court corner corners backhand
    backhands forehand forehands topspin slice sliced spin middle down_the_middle individual individually team_move team_moves team_goal teamwork
    leg legs nutmeg nutmegs nutmegged nutmegging foot footed with_the_feet with_their_feet feet_first the_stands the_terraces terraces
    into_the_crowd over_their_heads over_the_heads over_the_top line lines goal-line goal_line on_the_line baseline baselines sideline sidelines
    touchline byline low down_low through_them between_them down_the_side stay_out stays_out stayed_out poacher poachers poach poached nowhere
    out_of_the_blue control controls controlled`) },
  { why: 'a word of a moment that gets no colour', sport: 'soccer', re: wordsRe(`half halves half-time halftime interval break breather
    full-time full_time final finale all_over it's_over game_over end ends ended ending second_half restart restarts halfway half-way`) },
  { why: 'a word of a moment that gets no colour', sport: 'padel', re: wordsRe(`break breaks broke broken breaking serve serves served server
    servers serving service game games set sets final finale all_over it's_over end ends ended ending`) },
  { why: 'a kind of play the line is not about', sport: 'soccer', re: wordsRe(`penalty penalties spot-kick spot_kick free-kick free_kick freekick
    corner corners header headers headed offside foul fouls fouled card cards booking booked referee referees ref handball tackle tackles
    tackled tackling dribble dribbles dribbled dribbling pass passes passed passing assist assists assisted cross crosses crossed solo rebound
    rebounds deflection deflected deflects chip chips chipped tap-in tap_in distance long-range long_range close-range close_range long_shot
    volley volleys volleyed bicycle overhead own_goal error errors smash smashes smashed rally rallies serve serves served server serving
    service racket rackets racquet racquets court glass deuce golden padel tennis`) },
  { why: 'a kind of play the line is not about', sport: 'padel', re: wordsRe(`error errors unforced fault faults ace aces lob lobs lobbed lobbing
    out net-cord love goal goals keeper keepers goalkeeper goalie kickoff kick-off pitch penalty penalties half-time halftime header headers
    close closer nearly almost football soccer half halves`) },
];
/** Words of mockery and blame a colour never has, beyond the summary's list of blame, insults, swearing and health
 *  (BLOCKED): it never calls a person's play bad, lucky, wasteful or a mistake, never says the pressure got to them,
 *  and never says what they should have done. */
const MOCKING_WORDS = `howler howlers blunder blunders blundered blundering clanger clangers shocker shockers fumble fumbles fumbled
fumbling butterfingers clowning clumsy joke jokes joking laughable ridiculous ridicule ridiculed mock mocks mocked mocking humiliate humiliated
humiliating humiliation embarrass embarrassed sloppy careless horrible dreadful abysmal appalling woeful inept incompetent amateurish choke
chokes choked choking bottle bottled bottling flop flops flopped bad worse poor poorly weak weakly feeble lame lucky luckily fluke flukes fluky
flukey mistake mistakes wasteful waste wastes wasted wasting squander squanders squandered squandering`.split(/\s+/);
const MOCKING = new RegExp(`(?<![\\p{L}\\p{M}])(?:${MOCKING_WORDS.join('|')}|should(?:\\s+have|['’]ve)|ought\\s+to|do\\s+better|(?:got|gets|get)\\s+to\\s+them|\\p{L}+['’]s\\s+fault|(?:their|your|his|her)\\s+fault)(?![\\p{L}\\p{M}])`, 'iu');
/** Ordinal words: a number too ("the second half", "a third goal"). */
const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
  thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30,
  fortieth: 40, fiftieth: 50, sixtieth: 60, seventieth: 70, eightieth: 80, ninetieth: 90,
};
/** Whether a word says a number: "two", "second", "twenty-two", "one-two", "nil". */
function saysNumber(word: string): boolean {
  // own keys only: "constructor" is no number
  return word.split('-').some((p) => own(NUMBER_WORDS, p) !== undefined || own(ORDINALS, p) !== undefined);
}
/** Words a colour sentence may start with, besides the summary's (texts.ts STARTERS), the slot's own words and the
 *  words of NO_NAME_SHAPE. Any other first word with a capital may be a name. */
const COLOUR_STARTERS = new Set(`goal save saves saved stop shot shots kickoff kick off half full set sets point smash smashes volley volleys
rally rallies break breaks serve serves golden superb super lovely classy unlucky into under back up down end ball through chance strike finish
finishes crowd over easy calm cool clinical sharp quick right left straight wide unreal unbelievable incredible brilliant magnificent sensational
stunning wonderful fantastic beautiful class pure sheer absolutely look listen nerves hands quality power precision composure textbook perfect
magic fabulous marvellous marvelous terrific outstanding phenomenal glorious delightful majestic electric bravo cracking gorgeous ooh wow whoa
scenes noise drama tension safe solid steady deft neat smooth sweet fine nice tidy soft gentle delicate silky slick crisp clean sublime
splendid exquisite dazzling thrilling spectacular breathtaking astonishing mesmerising mesmerizing captivating bold brave cheeky fierce fearless
relentless patient precise measured gritty tireless energy effort hustle heart grit poise flair finesse touch timing vision craft skill talent
style joy applause goosebumps chills proper real true smart clever neither nor either whatever wherever somehow surely sure something
everything anything round around along inside outside beyond past beneath above below toward towards within boom bang pow wham whack thump
crack zip zap zing swish whoosh kaboom clutch denied kept put puts boots reflexes pinpoint worth patience pressure ice ice-cold cold icy
business nicely composed focused focus dynamite fireworks buzzing buzz loud roar roars roaring cheer cheers cheering ovation bedlam delight
jubilation euphoria elation relief determination desire hunger passion spirit fight fighting massive mighty rapid blistering scorching
sizzling searing fiery ruthless huge big great good grand raw elite world-class top-class high-class peak prime genius wizardry artistry
poetry rock-solid spot-on bang-on oh ah yes yeah yay hooray woo woohoo whew phew just well simply calmly coolly cleverly smartly sharply
neatly cleanly sweetly softly deftly boldly bravely perfectly expertly brilliantly superbly confidently`.split(/\s+/));
/** The shape of an ordinary word, never a name's: "unstoppable", "thunderous", "beautifully", "agonisingly". */
const NO_NAME_SHAPE = /^\p{Ll}{3,}(?:able|ible|ous|fully|ingly)$/u;
/** The words of names, in lower case, but common words ("The Reds": "reds") and single letters. */
function nameWords(names: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const n of names) for (const w of n.toLowerCase().matchAll(/[\p{L}\p{M}]+/gu)) if (w[0].length > 1 && !STARTERS.has(w[0])) out.add(w[0]);
  return out;
}
const I_WORD = /^I(?:['’](?:m|ve|d|ll))?$/;

export type ColourCheck = { ok: true; text: string } | { ok: false; why: string; all?: boolean };
/** Whether a colour sentence may follow a line of its slot (spec/docs/game-master.md, Match commentary): a slot of
 *  the sport (SLOTS); one plain sentence of 4 to COLOUR_MAX characters; no capital letter but the first word's first
 *  (an ordinary word) and "I"; no word in a script without capitals; no word of `names` in any case; no number or
 *  count; no he or she; no word of the score, a result, what comes later, a time, a side, how it happened or a kind of
 *  play; no other kind of moment's words; and no word of blame, mockery, insult, swearing or health. `all`: the
 *  failure refuses the whole answer (markup, a link or swearing). `why` never quotes the text. */
export function checkColour(raw: unknown, sport: Sport, slot: string, names: readonly string[] = []): ColourCheck {
  if (!SLOTS[sport]?.some((s) => s.id === slot)) return { ok: false, why: 'a kind of moment that gets no colour' };
  if (typeof raw !== 'string') return { ok: false, why: 'no text' };
  const text = raw.replace(/\s+/g, ' ').trim();
  if (text.length < 4) return { ok: false, why: 'too short' };
  if (text.length > COLOUR_MAX) return { ok: false, why: `longer than ${COLOUR_MAX} characters` };
  if (!PLAIN.test(text) || /["“”()]/.test(text)) return { ok: false, why: 'markup, a mention or a character that is not plain text', all: true };
  if (LINK.test(text)) return { ok: false, why: 'a link', all: true };
  if (SWEARING.test(text)) return { ok: false, why: 'swearing', all: true };
  // a kind phrase may have a word of these lists ("Not a bad effort.", "No shame in that."): only that sentence goes
  if (BLOCKED.test(text) || MOCKING.test(text)) return { ok: false, why: 'a word of blame, mockery, insult or health' };
  if (/[.!?;:]/.test(text.replace(/[.!?]+$/, ''))) return { ok: false, why: 'more than one sentence' };
  if (GENDERED.test(text)) return { ok: false, why: 'he, she or a word like them' };
  if (/\p{N}/u.test(text)) return { ok: false, why: 'a number or a count' };
  const named = nameWords(names), words = [...text.matchAll(/[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu)].map((m) => {
    const word = m[0].replace(/['’-]+$/, '');
    return { word, lower: word.toLowerCase().replace(/’/g, "'"), at: m.index };
  });
  for (const { word, lower, at } of words) {
    if (CASELESS.test(word)) return { ok: false, why: 'a word in a script without capitals, which may be a name' };
    if (lower.split(/['-]/).some((p) => named.has(p))) return { ok: false, why: 'a name of the match' };
    // "no one" is nobody, and "that one" a thing
    if (saysNumber(lower) && !(lower === 'one' && /\b(?:no|that|this|which|the)\s+$/i.test(text.slice(0, at)))) return { ok: false, why: 'a number or a count' };
  }
  for (const n of NEVER) if ((!n.sport || n.sport === sport) && n.re.test(text)) return { ok: false, why: n.why };
  for (const f of FAMILIES[sport]) if (!f.slots.includes(slot) && f.re.test(text)) return { ok: false, why: 'a word of another kind of moment' };
  // a capital: only the first word's first letter, of an ordinary word, and "I". The AI never sees a name, so the first
  // word is taken for an ordinary one when a list has it, when it starts the slot's own words ("Denied!", "Kept out!" at
  // a save), or when it has the shape of no name ("Unstoppable!", "Beautifully placed!")
  for (const [k, { word, lower }] of words.entries()) {
    if (I_WORD.test(word)) continue;
    if (/\p{Lu}/u.test(k ? word : word.slice(1))) return { ok: false, why: 'a capital letter inside the sentence, which may be a name' };
    if (k === 0 && /^\p{Lu}/u.test(word)) {
      const base = lower.replace(/'(?:s|m|ve|ll|d|re|t)$/, ''), head = base.split('-')[0];
      const listed = [lower, base, head].some((w) => STARTERS.has(w) || COLOUR_STARTERS.has(w) || NO_NAME_SHAPE.test(w));
      const own = FAMILIES[sport].some((f) => f.slots.includes(slot) && f.re.exec(text)?.index === 0);
      if (!listed && !own) return { ok: false, why: 'a first word that may be a name' };
    }
  }
  return { ok: true, text };
}

/** The day's colour: its sport, and the sentences of each slot. */
export interface ColourPool { sport: Sport; slots: Record<string, string[]> }
export type ColoursCheck = { ok: true; pool: ColourPool; kept: number; why: string } | { ok: false; why: string };
/** The AI's answer, `{"lines": [{"slot": "goal", "text": "…"}]}`, checked sentence by sentence: the first
 *  COLOURS_PER_SLOT of each slot that pass are kept, none twice in a slot. A sentence with markup, a link or swearing
 *  refuses the whole answer, and so does an answer of another shape or with no sentence that passes. `why`: the first
 *  failure. `names`: names no sentence may say (the world's manager may know them: the world's and its people's). */
export function checkColours(answer: unknown, sport: Sport, names: readonly string[] = []): ColoursCheck {
  const list = answer && typeof answer === 'object' && !Array.isArray(answer) ? (answer as { lines?: unknown }).lines : undefined;
  if (!Array.isArray(list)) return { ok: false, why: 'the AI service answered another shape' };
  const ids = new Set(SLOTS[sport].map((s) => s.id)), slots: Record<string, string[]> = {}, seen = new Set<string>();
  let kept = 0, why = '';
  for (const x of list.slice(0, 2 * COLOURS_ASKED * ids.size)) {
    const o = x && typeof x === 'object' ? x as { slot?: unknown; text?: unknown } : {};
    if (typeof o.slot !== 'string' || !ids.has(o.slot)) { why ||= 'a sentence for a kind of moment not asked for'; continue; }
    const c = checkColour(o.text, sport, o.slot, names);
    if (!c.ok && c.all) return { ok: false, why: c.why };
    if (!c.ok) { why ||= c.why; continue; }
    const list = (slots[o.slot] ??= []), key = `${o.slot} ${c.text.toLowerCase()}`;
    if (seen.has(key) || list.length >= COLOURS_PER_SLOT) continue;
    seen.add(key);
    list.push(c.text);
    kept++;
  }
  return kept ? { ok: true, pool: { sport, slots }, kept, why } : { ok: false, why: why || 'no sentence' };
}

/** A sentence's first word, in lower case. */
const firstWord = (s: string): string => (s.match(/[\p{L}\p{M}'’]+/u)?.[0] ?? '').toLowerCase();
/** A match's lines, made once when it starts: each key moment's template line, and after it, for a moment with a
 *  slot, a sentence of the day's colour that passes the checks again with the match's names (the world's, the teams',
 *  the players' and the bots'), that the match has not used yet, and that does not start with the first word of a
 *  sentence of its line ("What a save from Ana! What a stop!"); the same pick for the same match. `coloured`: the
 *  lines with a colour sentence. */
export function commentaryLines(f: CommentaryFacts, pool: ColourPool | null): { lines: Line[]; coloured: number } {
  const names = [f.world.name, f.home.name, f.away.name, ...f.home.players, ...f.away.players];
  const used = new Set<string>();
  let coloured = 0;
  const lines = f.moments.map((mo): Line => {
    const text = templateLine(f, mo), slot = pool?.sport === f.sport ? slotOf(f.sport, mo) : null;
    const said = slot && pool && Array.isArray(pool.slots?.[slot]) ? pool.slots[slot] : [];
    const openings = new Set(text.split(/(?<=[.!?]\u2069?)\s+/).map(firstWord));
    const ok = said.filter((s) => typeof s === 'string' && !used.has(s) && !openings.has(firstWord(s)) && checkColour(s, f.sport, slot!, names).ok);
    if (!ok.length) return { moment: mo.moment, text };
    const s = ok[(hash32(`${f.match}:${mo.moment}`) >>> 0) % ok.length];
    used.add(s);
    coloured++;
    return { moment: mo.moment, text: `${text} ${s}` };
  });
  return { lines, coloured };
}

// ---- the template: every line's facts ----
/** "2–1 to Reds", "level at 1–1". */
function scoreSaid(f: CommentaryFacts, [a, b]: Pair): string {
  return a === b ? `level at ${a}–${b}` : a > b ? `${a}–${b} to ${nameIn(f.home.name)}` : `${b}–${a} to ${nameIn(f.away.name)}`;
}
/** The score after a goal: "2–1" when the line has just named the scorer's team and it leads ("Goal! Ana scores for
 *  Reds: 2–1."), else as scoreSaid. */
function goalScore(f: CommentaryFacts, mo: MomentFacts, named: boolean): string {
  const [a, b] = mo.score ?? [0, 0], lead = a > b ? f.home.name : b > a ? f.away.name : null;
  return named && lead === mo.team ? `${Math.max(a, b)}–${Math.min(a, b)}` : scoreSaid(f, [a, b]);
}
/** "Reds 3–2 Blues". */
const scoreLine = (f: CommentaryFacts, [a, b]: Pair): string => `${nameIn(f.home.name)} ${a}–${b} ${nameIn(f.away.name)}`;
/** One of a few ways to say it: the same each time for a match's moment, and the next way for the next moment of
 *  the same kind. */
function pick(f: CommentaryFacts, mo: MomentFacts, ways: string[]): string {
  const k = f.moments.filter((x) => x.kind === mo.kind && x.moment < mo.moment).length;
  return ways[(hash32(`${f.match}:${mo.kind}`) + k) % ways.length];
}

/** The template's line for a key moment: from its facts alone, kind words, no he or she. Each name is isolated
 *  (one-line.ts nameIn), so a name in another direction keeps the line's order. A name that ends with a full stop
 *  ("Ana S.") ends the sentence too: never "..", also with the end of the isolate between them. */
export function templateLine(f: CommentaryFacts, mo: MomentFacts): string {
  return templateText(f, mo).replace(/(?<!\.)\.(\u2069?)\.(?!\.)/g, '.$1');
}
function templateText(f: CommentaryFacts, mo: MomentFacts): string {
  const by = mo.by ?? NO_NAME, team = mo.team ?? mo.winner ?? '', score = mo.score ?? [0, 0];
  const other = team === f.home.name ? f.away.name : f.home.name;
  switch (mo.kind) {
    case 'kickoff':
      return mo.half === 2
        ? pick(f, mo, [`The second half is under way: ${nameIn(by)} kicks off for ${nameIn(team)}.`, `Back under way for the second half, ${scoreSaid(f, score)}.`])
        : pick(f, mo, [`Kickoff! ${nameIn(f.home.name)} against ${nameIn(f.away.name)}, and ${nameIn(by)} gets us going.`, `We are under way: ${nameIn(f.home.name)} against ${nameIn(f.away.name)}.`, `And we are off! ${nameIn(by)} kicks off for ${nameIn(team)}.`]);
    case 'goal':
      if ((mo.goals ?? 0) >= 2) return `${nameIn(by)} again! ${cap(scoreSaid(f, score))}.`;
      return mo.assist
        ? pick(f, mo, [`Goal! ${nameIn(mo.assist)} sets up ${nameIn(by)}: ${goalScore(f, mo, false)}.`, `Goal for ${nameIn(team)}! ${nameIn(by)} finishes the pass from ${nameIn(mo.assist)}: ${goalScore(f, mo, true)}.`])
        : pick(f, mo, [`Goal! ${nameIn(by)} scores for ${nameIn(team)}: ${goalScore(f, mo, true)}.`, `${nameIn(by)} finds the net for ${nameIn(team)}! ${cap(goalScore(f, mo, true))}.`]);
    case 'save':
      return pick(f, mo, [`What a save from ${nameIn(by)}!`, mo.shot_by ? `${nameIn(by)} keeps out the shot from ${nameIn(mo.shot_by)}.` : `${nameIn(by)} keeps it out.`, `Great stop by ${nameIn(by)}.`]);
    case 'wide':
      return pick(f, mo, [`${nameIn(by)} shoots, just wide.`, `Close from ${nameIn(by)}, but it goes wide.`, `${nameIn(by)} tries a shot for ${nameIn(team)}. Wide this time.`]);
    case 'half_time':
      return `Half time: ${scoreLine(f, score)}.`;
    case 'end':
      if (f.sport === 'padel') {
        const home = mo.winner === f.home.name;
        const games = (mo.set_games || []).map(([a, b]) => (home ? `${a}–${b}` : `${b}–${a}`)).join(', ');
        return `Game, set and match: ${nameIn(team)} beat ${nameIn(other)}${games ? ` ${games}` : ''}!`;
      }
      return mo.winner ? `Full time: ${nameIn(team)} beat ${nameIn(other)} ${Math.max(...score)}–${Math.min(...score)}!` : `Full time: ${nameIn(f.home.name)} and ${nameIn(f.away.name)} draw ${score[0]}–${score[1]}.`;
    case 'start': {
      const sets = mo.format?.sets ?? 1;
      return `Play! ${nameIn(f.home.name)} against ${nameIn(f.away.name)}, ${sets > 1 ? `best of ${sets} sets` : `one set to ${mo.format?.games ?? 6} games`}.`;
    }
    case 'point': {
      const rally = (mo.shots ?? 0) >= 10 ? `What a rally, ${mo.shots} shots! ` : '';
      const how = mo.how === 'smash' ? `Smash from ${nameIn(by)}!` : mo.how === 'volley' ? `${nameIn(by)} with the volley!` : mo.how === 'winner' ? `A clean winner from ${nameIn(by)}!` : `The point goes to ${nameIn(team)}.`;
      const won = mo.wins === 'match' ? ` Game, set and match to ${nameIn(team)}!` : mo.wins === 'set' ? ` Set ${mo.set} to ${nameIn(team)}!`
        : mo.wins === 'game' ? ` Game to ${nameIn(team)}: ${scoreLine(f, mo.games ?? [0, 0])}.` : mo.points ? ` ${scoreLine(f, mo.points)}.` : '';
      return `${mo.golden ? 'Golden point! ' : ''}${rally}${how}${won}`;
    }
    case 'game':
      return `${mo.break ? 'Break of serve! ' : ''}Game to ${nameIn(team)}: ${scoreLine(f, mo.games ?? [0, 0])}.`;
    case 'set': {
      const [a, b] = mo.games ?? [0, 0];
      return `Set ${mo.set} to ${nameIn(team)}, ${Math.max(a, b)}–${Math.min(a, b)}!`;
    }
  }
}
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** The template's lines for every key moment. */
export function templateCommentary(f: CommentaryFacts): Line[] {
  return f.moments.map((mo) => ({ moment: mo.moment, text: templateLine(f, mo) }));
}

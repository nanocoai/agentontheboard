// The referee: reads a timeline the way an app does, checks it against the contract (spec/docs/matches.md) and counts
// its score. The server checks every timeline before it keeps a match, and the tests check many seeds.
import type { SoccerMoment, Side } from './soccer.ts';
import { GOAL_LOW, GOAL_HIGH } from './soccer.ts';
import type { PadelMoment } from './padel.ts';
import type { PadelFormat } from './settings.ts';
import { pointSeconds, serverOf, ordered, START_SECONDS, GAME_SECONDS, SET_SECONDS, type PadelPlayer } from './padel.ts';

export interface Verdict { errors: string[]; score: [number, number]; sets?: Array<[number, number]>; duration: number }
const inUnit = (p: unknown): boolean => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'number' && x >= 0 && x <= 1);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export function checkSoccer(timeline: SoccerMoment[], home: string[], away: string[]): Verdict {
  const errors: string[] = [];
  const err = (i: number, why: string): void => { if (errors.length < 20) errors.push(`#${i} ${timeline[i]?.kind ?? ''}: ${why}`); };
  const of: Record<Side, Set<string>> = { home: new Set(home), away: new Set(away) };
  const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');
  const score: [number, number] = [0, 0];
  if (!timeline.length) return { errors: ['empty timeline'], score, duration: 0 };
  if (timeline[0].kind !== 'kickoff' || timeline[0].t !== 0 || timeline[0].minute !== 0) err(0, 'the match starts with a kickoff at 0');
  const last = timeline[timeline.length - 1];
  if (last.kind !== 'end') err(timeline.length - 1, 'the match ends with end');
  const halves = timeline.filter((m) => m.kind === 'half_time').length;
  if (halves !== 1) errors.push(`${halves} half times`);
  let secondHalf = false, prevT = -1, prevMin = 0;
  for (let i = 0; i < timeline.length; i++) {
    const m = timeline[i], next = timeline[i + 1];
    if (!(typeof m.t === 'number' && m.t >= prevT)) err(i, 't goes down');
    if (!(Number.isInteger(m.minute) && m.minute >= prevMin && m.minute <= 90)) err(i, `minute ${m.minute} after ${prevMin}`);
    prevT = m.t; prevMin = m.minute;
    if (m.kind === 'half_time' || m.kind === 'end') {
      if (m.side || m.by) err(i, 'no side or player here');
      if (!same(m.score, score)) err(i, `score ${JSON.stringify(m.score)}, counted ${JSON.stringify(score)}`);
      if (m.kind === 'half_time') {
        if (m.minute !== 45) err(i, 'half time is at 45');
        secondHalf = true;
        if (next?.kind !== 'kickoff') err(i, 'the second half starts with a kickoff');
        else if (next.side === timeline[0].side) err(i + 1, 'the other side kicks off the second half');
      }
      if (m.kind === 'end' && (m.minute !== 90 || i !== timeline.length - 1)) err(i, 'the end is the last moment, at 90');
      continue;
    }
    const s = m.side;
    if (s !== 'home' && s !== 'away') { err(i, 'no side'); continue; }
    if (!m.by || !of[s].has(m.by)) err(i, `${m.by} does not play for ${s}`);
    if (!inUnit(m.at)) err(i, 'at is not on the pitch');
    if (secondHalf && m.minute < 45) err(i, 'a second half moment before 45');
    if (m.to !== undefined && (!of[s].has(m.to) || m.to === m.by)) err(i, `to ${m.to} is not a team mate`);
    if (m.from !== undefined && !of[other(s)].has(m.from)) err(i, `from ${m.from} is not an opponent`);
    if (m.past !== undefined && !of[other(s)].has(m.past)) err(i, `past ${m.past} is not an opponent`);
    if (m.assist !== undefined && (!of[s].has(m.assist) || m.assist === m.by)) err(i, `assist ${m.assist} is not a team mate`);
    if (['kickoff', 'pass', 'dribble', 'shot'].includes(m.kind) && !inUnit(m.end)) err(i, 'end is not on the pitch');
    // the ball goes on from where the moment before left it
    const prev = timeline[i - 1];
    // (a tackle may be a step further on: the carrier ran with the ball)
    if (prev && (prev.kind === 'pass' || prev.kind === 'dribble' || prev.kind === 'kickoff') && prev.end && m.at) {
      const far = Math.hypot(prev.end[0] - m.at[0], prev.end[1] - m.at[1]);
      if (m.kind === 'tackle' ? far > 0.06 : far > 0) err(i, 'the ball jumps');
    }
    switch (m.kind) {
      case 'kickoff':
        if (!same(m.at, [0.5, 0.5]) || !m.to) err(i, 'a kickoff is from the centre to a team mate');
        if (prev && prev.kind !== 'goal' && prev.kind !== 'half_time') err(i, 'a kickoff only starts a half or follows a goal');
        if (prev?.kind === 'goal' && prev.side === s) err(i, 'the side that conceded kicks off');
        break;
      case 'pass':
        // a pass without a receiver was cut out: the other side wins the ball next
        if (!m.to && next?.kind !== 'tackle') err(i, 'a pass with no receiver is followed by a tackle');
        if (m.to && next && next.kind !== 'half_time' && next.kind !== 'end' && next.by !== m.to && next.kind !== 'tackle') err(i, 'the receiver plays next');
        break;
      case 'dribble': if (!m.end) err(i, 'a dribble goes somewhere'); break;
      case 'tackle': if (!m.from) err(i, 'a tackle wins the ball from someone'); break;
      case 'shot': {
        const end = m.end as [number, number] | undefined;
        const onLine = !!end && (end[0] === 0 || end[0] === 1);
        const inMouth = !!end && end[1] >= GOAL_LOW && end[1] <= GOAL_HIGH;
        if (!onLine) err(i, 'a shot goes to a goal line');
        if (m.result === 'goal') { if (next?.kind !== 'goal' || next.by !== m.by || next.side !== s || !inMouth) err(i, 'a goal follows a shot on goal'); }
        else if (m.result === 'save') { if (next?.kind !== 'save' || next.side === s || !inMouth) err(i, 'a save by the keeper follows'); }
        else if (m.result === 'wide') { if (inMouth || (next && next.kind !== 'pass' && next.kind !== 'half_time' && next.kind !== 'end') || (next?.kind === 'pass' && next.side === s)) err(i, 'a wide shot misses and the keeper restarts'); }
        else err(i, 'a shot has a result');
        break;
      }
      case 'save': if (prev?.kind !== 'shot' || prev.result !== 'save') err(i, 'a save follows a shot'); break;
      case 'goal': {
        if (prev?.kind !== 'shot' || prev.result !== 'goal') err(i, 'a goal follows a shot');
        score[s === 'home' ? 0 : 1]++;
        if (!same(m.score, score)) err(i, `score ${JSON.stringify(m.score)}, counted ${JSON.stringify(score)}`);
        if (next && next.kind !== 'kickoff' && next.kind !== 'half_time' && next.kind !== 'end') err(i, 'a kickoff follows a goal');
        break;
      }
      default: err(i, 'unknown kind');
    }
  }
  return { errors, score, duration: last.t };
}

/** Replays a padel timeline by the rules of its format. */
export function checkPadel(timeline: PadelMoment[], homeIn: PadelPlayer[], awayIn: PadelPlayer[], F: PadelFormat): Verdict {
  const home = ordered(homeIn), away = ordered(awayIn);
  const errors: string[] = [];
  const err = (i: number, why: string): void => { if (errors.length < 20) errors.push(`#${i} ${timeline[i]?.kind ?? ''}: ${why}`); };
  const ids: Record<Side, Set<string>> = { home: new Set(home.map((p) => p.id)), away: new Set(away.map((p) => p.id)) };
  const sets: [number, number] = [0, 0], games: [number, number] = [0, 0], points: [number, number] = [0, 0];
  const done: Array<[number, number]> = [];
  const need = Math.floor(F.sets / 2) + 1;
  const ix = (s: Side): 0 | 1 => (s === 'home' ? 0 : 1);
  const snap = () => ({ sets: [sets[0], sets[1]], games: [games[0], games[1]], points: [points[0], points[1]] });
  if (!timeline.length) return { errors: ['empty timeline'], score: [0, 0], duration: 0 };
  if (timeline[0].kind !== 'start' || timeline[0].t !== 0 || timeline[0].d !== START_SECONDS) err(0, 'the match starts with start at 0');
  let gameNo = 0, setNo = 1, gameInSet = 1, n = 0, expect: 'point' | 'game' | 'set' | 'end' | 'over' = 'point';
  for (let i = 1; i < timeline.length; i++) {
    const m = timeline[i], prev = timeline[i - 1];
    if (Math.abs(prev.t + prev.d - m.t) > 0.051) err(i, `starts at ${m.t}, the moment before ends at ${prev.t + prev.d}`);
    const tb = games[0] === F.tiebreak_at && games[1] === F.tiebreak_at;
    if (expect === 'over') { err(i, 'a moment after the end'); break; }
    if (m.kind !== expect) { err(i, `expected ${expect}`); break; }
    if (m.kind === 'point') {
      const s = m.side as Side;
      if (s !== 'home' && s !== 'away') { err(i, 'no side'); break; }
      const lost: Side = s === 'home' ? 'away' : 'home';
      const server = tb ? serverOf(home, away, gameNo + Math.floor((n + 1) / 2)) : serverOf(home, away, gameNo);
      if (m.serve !== server.id) err(i, `${m.serve} serves, ${server.id} should`);
      if (m.set !== setNo || m.game !== gameInSet) err(i, `set ${m.set} game ${m.game}, expected ${setNo} ${gameInSet}`);
      if (!m.how || !['winner', 'smash', 'volley', 'error'].includes(m.how)) err(i, 'no how');
      if (!m.by || !(m.how === 'error' ? ids[lost] : ids[s]).has(m.by)) err(i, `${m.by} cannot end this point (${m.how})`);
      if (!(Number.isInteger(m.shots) && (m.shots as number) >= 1)) err(i, 'shots');
      if (m.shots === 1 && (m.how !== 'error' || m.by !== m.serve)) err(i, 'one shot is a double fault');
      if (!!m.tiebreak !== tb) err(i, 'tiebreak flag');
      const golden = !tb && F.golden_point && points[0] === 3 && points[1] === 3;
      if (!!m.golden !== golden) err(i, 'golden flag');
      if (Math.abs(m.d - pointSeconds(m.shots as number, !!m.highlight)) > 0.051) err(i, 'd does not fit the shots');
      points[ix(s)]++; n++;
      if (!same(m.score, snap())) err(i, `score ${JSON.stringify(m.score)}, counted ${JSON.stringify(snap())}`);
      const me = points[ix(s)], them = points[ix(lost)];
      const over = tb ? me >= 7 && me - them >= 2 : (F.golden_point && me === 4 && them === 3) || (me >= 4 && me - them >= 2);
      if (over) expect = 'game';
      continue;
    }
    if (m.kind === 'game') {
      const s = m.side as Side;
      if (points[ix(s)] <= points[1 - ix(s)]) err(i, 'the game goes to the side that won its last point');
      points[0] = 0; points[1] = 0; games[ix(s)]++; n = 0;
      if (m.d !== GAME_SECONDS || m.set !== setNo || m.game !== gameInSet) err(i, 'game marker');
      if (!same(m.score, snap())) err(i, `score ${JSON.stringify(m.score)}, counted ${JSON.stringify(snap())}`);
      gameNo++; gameInSet++;
      const me = games[ix(s)], them = games[1 - ix(s)];
      expect = tb || (me >= F.games && me - them >= 2) ? 'set' : 'point';
      continue;
    }
    if (m.kind === 'set') {
      const s = m.side as Side;
      sets[ix(s)]++;
      done.push([games[0], games[1]]);
      if (games[ix(s)] <= games[1 - ix(s)]) err(i, 'the set goes to the side with more games');
      if (m.d !== SET_SECONDS || m.set !== setNo) err(i, 'set marker');
      if (!same(m.score, snap())) err(i, `score ${JSON.stringify(m.score)}, counted ${JSON.stringify(snap())}`);
      if (sets[ix(s)] >= need) expect = 'end';
      else { games[0] = 0; games[1] = 0; setNo++; gameInSet = 1; expect = 'point'; }
      continue;
    }
    if (m.kind === 'end') {
      if (m.d !== 0 || !same(m.score, snap()) || sets[ix(m.side as Side)] < need) err(i, 'end');
      expect = 'over';
      continue;
    }
    err(i, 'unknown kind');
  }
  if (expect !== 'over') errors.push('the match did not end');
  const last = timeline[timeline.length - 1];
  return { errors, score: [sets[0], sets[1]], sets: done, duration: last.t + last.d };
}

/** The players of a soccer timeline by what they did, for the player of the match. */
export function soccerPoints(timeline: SoccerMoment[]): Map<string, number> {
  const pts = new Map<string, number>();
  const add = (id: string | undefined, n: number): void => { if (id) pts.set(id, (pts.get(id) || 0) + n); };
  for (const m of timeline) {
    if (m.kind === 'goal') { add(m.by, 4); add(m.assist, 2.5); }
    else if (m.kind === 'save') add(m.by, 1.5);
    else if (m.kind === 'tackle') add(m.by, 1);
    else if (m.kind === 'dribble' && m.past) add(m.by, 0.5);
    else if (m.kind === 'shot' && m.result !== 'wide') add(m.by, 0.5);
    else if (m.kind === 'pass' && m.to) add(m.by, 0.1);
  }
  return pts;
}
/** The same for padel: points ended well, errors cost. */
export function padelPoints(timeline: PadelMoment[]): Map<string, number> {
  const pts = new Map<string, number>();
  for (const m of timeline) if (m.kind === 'point' && m.by) pts.set(m.by, (pts.get(m.by) || 0) + (m.how === 'error' ? -0.7 : m.how === 'winner' ? 1.2 : 1));
  return pts;
}

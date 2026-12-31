// The admin page's World card (spec/docs/model.md, Worlds): the theme, how many people are in, the people limit (an
// admin may lower office.yaml's number, never raise it) and, in a sport world, the sport values within their limits
// (src/activity/sport.ts SPORT_LIMITS). Edits go to the overrides file like the page's others (admin.ts).
import type { Office } from '../office.ts';
import { isSportWorld } from '../brand.ts';
import { flightProblem, kitsProblem, merge, type Overrides, type Rules } from '../config.ts';
import { MAX_PLAYERS_LIMIT, MIN_PLAYERS_ADMIN } from '../world.ts';
import { activityOn } from './activity.ts';
import { SPORT_LIMITS, defaultSport, sportValueProblem } from './sport.ts';

export function worldAdminState(o: Office): Record<string, unknown> {
  const w = o.cfg.world, on = activityOn(o);
  return {
    theme: w.theme, club: isSportWorld(w.theme), layout: o.cfg.office.layout.ref, players: o.players(), full: !!o.full(),
    max_players: w.max_players ?? null, ceiling: w.max_players_ceiling ?? MAX_PLAYERS_LIMIT, has_ceiling: w.max_players_ceiling != null, min: MIN_PLAYERS_ADMIN,
    activity: on, teams: w.teams ?? null, bots: w.bots ?? null, calendar: w.calendar ?? null,
    sport: on ? { values: o.cfg.rules.sport, defaults: defaultSport(), limits: SPORT_LIMITS } : null,
  };
}

/** The World card's edit: { max_players: n | null } and/or { sport: { "<path>": n } }. Returns an error or null. */
export function worldAdminEdit(o: Office, ov: Overrides, body: Record<string, unknown>): string | null {
  if ('max_players' in body) {
    const v = body.max_players, ceiling = o.cfg.world.max_players_ceiling ?? MAX_PLAYERS_LIMIT;
    if (v === null || v === '') { if (ov.office) delete ov.office.max_players; }
    else if (typeof v !== 'number' || !Number.isInteger(v) || v < MIN_PLAYERS_ADMIN || v > ceiling) {
      return o.cfg.world.max_players_ceiling != null ? `Max players is a whole number from ${MIN_PLAYERS_ADMIN} to ${ceiling} (the limit of this world's plan).` : `Max players is a whole number from ${MIN_PLAYERS_ADMIN} to ${ceiling}.`;
    } else ov.office = { ...(ov.office || {}), max_players: v };
  }
  if (body.sport !== undefined) {
    if (!activityOn(o)) return 'This world does not count activity.';
    if (!body.sport || typeof body.sport !== 'object' || Array.isArray(body.sport)) return 'sport is a list of values.';
    const patch: Record<string, unknown> = {};
    for (const [path, value] of Object.entries(body.sport as Record<string, unknown>)) {
      const why = sportValueProblem(path, value);
      if (why) return why;
      const keys = path.split('.');
      let node = patch;
      keys.forEach((k, i) => { if (i === keys.length - 1) node[k] = value; else node = (node[k] ||= {}) as Record<string, unknown>; });
    }
    ov.rules = merge(ov.rules || {}, { sport: patch });
  }
  if (!('max_players' in body) && body.sport === undefined) return 'Nothing to change.';
  return null;
}

/** The Rule values card's check for one value: sport, flight and kit values stay within their limits (`rules`: those of now);
 *  the preset follows the theme. */
export function ruleEditProblem(path: string[], value: unknown, rules: Rules): string | null {
  if (path[0] === 'preset') return 'The rules preset follows the world\'s theme (office.yaml).';
  if (path[0] === 'sport') return sportValueProblem(path.slice(1).join('.'), value);
  if (path[0] === 'flight') return flightProblem({ ...rules.flight, [path[1]]: value });
  if (path[0] === 'kits') return kitsProblem({ ...rules.kits, [path[1]]: value });
  return null;
}

const LABELS: Array<[string, string]> = [
  ['per_minute', 'Points for each active minute'],
  ['daily_cap_minutes', 'Most minutes that count in a day'],
  ['active_day_minutes', 'Minutes that make an active day'],
  ['percent.photo', 'A minute on a photo counts (%)'],
  ['percent.peer', 'A minute a teammate confirms counts (%)'],
  ['weekly.days', 'Active days for the weekly bonus'],
  ['weekly.xp', 'Weekly bonus (points)'],
  ['monthly.xp', 'Most improved of the month (points)'],
  ['monthly.min_gain_minutes', 'Most improved: at least this many more minutes'],
  ['pay_days', 'Days back that can still earn points'],
];

/** The card's script (in the admin page's script: el, act, api, msg and load are there). */
export const WORLD_SCRIPT = `
const WORLD_THEMES = { office: 'Office', soccer: 'Soccer', padel: 'Padel', school: 'Classroom' };
const WORLD_LABELS = ${JSON.stringify(LABELS)};
function renderWorld(s) {
  const w = s.world, card = $('worldcard');
  if (!w) { card.hidden = true; return; }
  card.hidden = false;
  const get = (o, p) => p.split('.').reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);
  const head = el('p', { class: 'worldhead' }, el('b', {}, WORLD_THEMES[w.theme] || w.theme), el('span', { class: 'muted' }, ' · ' + w.players + (w.max_players ? ' of ' + w.max_players : '') + ((w.max_players || w.players) === 1 ? ' player' : ' players')),
    w.full ? el('span', { class: 'tag bad' }, 'full') : '', w.activity ? el('span', { class: 'tag' }, 'counts activity') : '');
  const mp = el('input', { type: 'number', min: String(w.min), max: String(w.ceiling), step: '1', value: w.max_players == null ? '' : String(w.max_players), placeholder: w.has_ceiling ? String(w.ceiling) : 'no limit', size: 6 });
  const limit = el('div', { class: 'inline' }, el('label', { class: 'inl' }, 'Max players ', mp), act('Save', async () => {
    const raw = mp.value.trim();
    await api('world', { max_players: raw === '' ? null : Number(raw) });
    msg(raw === '' ? 'Max players: ' + (w.has_ceiling ? 'the plan\\'s ' + w.ceiling : 'no limit') : 'Max players saved: ' + raw); load();
  }), el('span', { class: 'muted' }, (w.has_ceiling ? 'At most ' + w.ceiling + ', the limit of this world\\'s plan. ' : '') + 'People already in always get in; nobody new joins past it.'));
  const kids = [head, limit];
  if (w.sport) {
    const inputs = WORLD_LABELS.map(([p, label]) => { const lim = w.sport.limits[p], v = get(w.sport.values, p), d = get(w.sport.defaults, p);
      const inp = el('input', { type: 'number', min: String(lim[0]), max: String(lim[1]), step: '1', value: String(v), size: 5, 'data-path': p, 'data-was': String(v) });
      return [el('label', {}, label, el('span', { class: 'hint' }, lim[0] + ' to ' + lim[1] + (v === d ? '' : ' · default ' + d)), inp), inp]; });
    kids.push(el('h3', {}, 'Sport rules'), el('p', { class: 'muted' }, 'Real activity pays in active minutes. The League counts with the default values, whatever you set here.'),
      el('div', { class: 'sportgrid' }, ...inputs.map((x) => x[0])),
      el('p', {}, act('Save sport rules', async () => {
        const sport = {};
        for (const [, inp] of inputs) if (inp.value.trim() !== inp.getAttribute('data-was')) sport[inp.getAttribute('data-path')] = Number(inp.value.trim());
        if (!Object.keys(sport).length) return msg('Nothing changed');
        await api('world', { sport }); msg('Sport rules saved'); load();
      })));
  }
  $('world').replaceChildren(...kids);
}
`;

export const WORLD_CSS = `
.worldhead .tag{vertical-align:1px}
label.inl{display:inline-flex;align-items:center;gap:6px;max-width:none;margin:0}
.sportgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:4px 18px;margin:0 0 6px}
.card input[type=number]{width:7em;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg)}
.sportgrid label{max-width:none;display:flex;flex-direction:column}
.sportgrid .hint{margin-top:auto}
.sportgrid input{display:block;margin-top:4px}
#world h3{font-size:16px;margin:14px 0 2px}
`;

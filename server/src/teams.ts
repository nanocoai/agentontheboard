// The teams of an office. Each one has a floor of its own in the house, with the team's name on it, in a style that
// somebody picked (office.layout.wings; people[].wing names a team by its id). office.yaml may list them. From the first
// change on the admin page, or on the office's page where it is hosted, the list is the overrides' (teams), and so is who is
// in which team (team_of). Another server version that does not know these two keeps the office as office.yaml says.
import type { Office } from './office.ts';
import type { Overrides, PersonConfig } from './config.ts';
import type { LayoutWing } from './world-layout.ts';
import { oneLineName } from './one-line.ts';

/** How a floor can look, as an admin picks it: the page's own words (web/public/house/plan.js, WAYS; a test holds the two
 *  together) and what people read. No style: the house picks one that no other floor has. */
export const FLOOR_STYLES: ReadonlyArray<{ id: string; name: string }> = [
  { id: 'tea', name: 'Tea house' }, { id: 'atelier', name: 'Atelier' }, { id: 'harbour', name: 'Harbour' }, { id: 'garage', name: 'Garage' },
  { id: 'greenhouse', name: 'Greenhouse' }, { id: 'machines', name: 'Machine room' }, { id: 'lab', name: 'Bug lab' },
  { id: 'library', name: 'Library' }, { id: 'canteen', name: 'Canteen' }, { id: 'court', name: 'Table tennis' }, { id: 'meet', name: 'Round table' },
];
export const MOST_TEAMS = 24;
const NAME_MAX = 40;

const isTeam = (t: unknown): t is LayoutWing => { const x = t as LayoutWing; return !!x && typeof x === 'object' && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(String(x.id)) && typeof x.name === 'string' && !!oneLineName(x.name); };

/** The office's teams: the admin's list once there is one, else office.yaml's. */
export function teamsOf(ov: Overrides, yaml: unknown): LayoutWing[] {
  if (!Array.isArray(ov.teams)) return Array.isArray(yaml) ? yaml : [];
  return ov.teams.filter(isTeam).map(({ id, name, style }) => ({ id, name: oneLineName(name, NAME_MAX), ...(typeof style === 'string' && style ? { style } : {}) }));
}

/** Each person in the team that an admin chose for them; nobody in a team that is gone. (The people are the config's own
 *  copies.) */
export function putTeams(people: PersonConfig[], ov: Overrides, teams: LayoutWing[]): void {
  const ids = new Set(teams.map((t) => t.id));
  for (const p of people) {
    const to = ov.team_of?.[p.id];
    if (typeof to === 'string') { if (ids.has(to)) p.wing = to; else delete p.wing; } else if (Array.isArray(ov.teams) && p.wing && !ids.has(p.wing)) delete p.wing;
  }
}

/** Why an edit was not made, or null. */
const save = (o: Office, ov: Overrides): string | null => {
  try { o.saveOverrides(ov); return null; } catch (e) { return (e instanceof Error ? e.message : String(e)).split('\n').slice(0, 2).join(' '); }
};

/** An admin's edit: { add: name, style? } makes a team, { id, name?, style? } changes one ('' as a style: the house picks),
 *  { id, remove: true } takes it away (its people stay, in no team), and { people: { <person>: <team id or ''> } } puts
 *  people into teams, all of them at once or none. */
export function teamEdit(o: Office, body: Record<string, unknown>): { ok: true; id?: string } | { error: string } {
  if (o.cfg.world.theme !== 'office') return { error: 'Only an office has teams.' };
  const ov = o.overrides(), teams = [...(o.cfg.office.layout.wings ?? [])];
  const styleOf = (): string | undefined | null => (body.style === undefined ? undefined : body.style === '' ? '' : FLOOR_STYLES.some((s) => s.id === body.style) ? String(body.style) : null);
  const style = styleOf();
  if (style === null) return { error: 'Pick one of the styles in the list.' };
  const nameOf = (raw: unknown, but?: string): { name: string } | { error: string } => {
    const name = oneLineName(String(raw ?? ''));
    if (!name || [...name].length > NAME_MAX) return { error: `Give the team a name (at most ${NAME_MAX} characters).` };
    return teams.some((t) => t.id !== but && t.name.toLowerCase() === name.toLowerCase()) ? { error: `There is a team ${name} already.` } : { name };
  };
  let id: string | undefined;
  if (body.add !== undefined) {
    const n = nameOf(body.add);
    if ('error' in n) return n;
    if (teams.length >= MOST_TEAMS) return { error: `An office has at most ${MOST_TEAMS} teams.` };
    const word = n.name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'team', taken = new Set(teams.map((t) => t.id));
    id = word;
    for (let i = 2; taken.has(id); i++) id = `${word}-${i}`;
    teams.push({ id, name: n.name, ...(style ? { style } : {}) });
  } else if (body.id !== undefined) {
    const i = teams.findIndex((t) => t.id === body.id);
    if (i < 0) return { error: 'This team is gone.' };
    if (body.remove === true) teams.splice(i, 1);
    else {
      const n = body.name === undefined ? { name: teams[i].name } : nameOf(body.name, teams[i].id);
      if ('error' in n) return n;
      const now = style === undefined ? teams[i].style : style;
      teams[i] = { id: teams[i].id, name: n.name, ...(now ? { style: now } : {}) };
    }
    id = String(body.id);
  } else if (body.people && typeof body.people === 'object') {
    const to = Object.entries(body.people as Record<string, unknown>);
    for (const [person, team] of to) {
      if (!o.ids.people.has(person)) return { error: 'Somebody in the list has left. Load the page again.' };
      if (team !== '' && !teams.some((t) => t.id === team)) return { error: 'One of these teams is gone. Load the page again.' };
    }
    const here = new Set(o.cfg.people.map((p) => p.id));
    ov.team_of = Object.fromEntries([...Object.entries(ov.team_of ?? {}).filter(([p]) => here.has(p)), ...to.map(([p, t]) => [p, String(t)])]);
    const why = save(o, ov);
    return why ? { error: why } : { ok: true };
  } else return { error: 'Nothing to change.' };
  ov.teams = teams;
  const why = save(o, ov);
  return why ? { error: why } : { ok: true, ...(id ? { id } : {}) };
}

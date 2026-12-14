// The admin page's Teams card (in a world that plays matches): the two teams and their bots, moving a person to the
// other team (the teams are fixed from then on) or back to even teams, Play now, and the last matches, with the Game
// Master's commentary (its lines, and whether the AI's colour is in them; a live match's so far). It reads state.matches from
// /admin/api/state and sends the edits `teams` and `playnow`.

export const TEAMS_CSS = `
.teams{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin:0 0 10px}
.team{border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.team h3{margin:0 0 6px;font-size:16px;display:flex;align-items:center;gap:8px}
.team h3 .sub{display:inline;margin-left:auto}
.dot{display:inline-block;width:12px;height:12px;border-radius:50%;flex:none}
.stat{font-variant-numeric:tabular-nums;color:var(--muted);font-size:13px;margin-left:6px}
.said{margin:6px 0}
.said summary{cursor:pointer}
.said td:first-child{white-space:nowrap;color:var(--muted);font-variant-numeric:tabular-nums}
`;

export const TEAMS_CARD = `<section class="card" id="teamscard" hidden><h2>Teams and matches</h2><p class="muted" id="teamsnote"></p><div id="teams"></div></section>`;

export const TEAMS_SCRIPT = `
const SPORT_NAME = { soccer: 'Soccer', padel: 'Padel' };
const DAY_NAME = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
function teamsCard(s) {
  const m = s.matches;
  $('teamscard').hidden = !m;
  if (!m) return;
  const cal = m.calendar.length ? m.calendar.map((c) => DAY_NAME[c.day] + ' ' + c.time).join(', ') : 'none';
  const alone = { easy: '; a whole team of bots is a little weaker', hard: '; a whole team of bots is better' }[m.bot_level] || '';
  $('teamsnote').replaceChildren((SPORT_NAME[m.sport] || m.sport) + (m.team_size ? ', ' + m.team_size + ' a side' : '') + '. Weekly match: ' + cal + (m.next_at ? ' (next ' : ''), m.next_at ? when(m.next_at) : '', m.next_at ? ').' : '.', ' Bots fill the free places: as good as the people in the match, at most ' + m.bot_most + alone + ' (' + m.bot_level + ').');
  const how = m.vs_bots ? 'Fewer players than two half teams: everyone plays together against a team of bots. Move somebody to make two teams.'
    : m.mode === 'split' ? 'Fixed teams: people stay where you put them. Somebody new joins the smaller team.'
    : 'Even teams: the server makes them from the players\\' stats before each match. Move somebody to fix the teams.';
  const teams = m.teams.map((t, i) => {
    const other = m.teams[1 - i];
    const sum = t.people.reduce((a, p) => a + p.overall, 0) + t.bots.reduce((a, b) => a + b.overall, 0);
    const n = t.people.length + t.bots.length;
    const dot = el('span', { class: 'dot' });
    dot.style.background = t.colour;
    const rows = t.people.map((p) => [el('span', {}, p.name, el('span', { class: 'stat', title: 'overall, from their activity' }, String(p.overall))),
      act('Move to ' + (other.bots_only && m.vs_bots ? 'a second team' : other.name), async () => { await api('teams', { person: p.id, team: other.id }); msg(p.name + ' is in ' + other.name + ' now'); load(); })]);
    return el('div', { class: 'team' }, el('h3', {}, dot, t.name, el('span', { class: 'sub' }, n ? 'strength ' + Math.round(sum / n) : '')),
      rows.length ? table(['Player', ''], rows) : el('p', { class: 'muted' }, 'No people: bots only.'),
      t.bots.length ? el('p', { class: 'muted' }, 'Bots: ' + t.bots.map((b) => b.name).join(', ')) : '');
  });
  const live = m.live ? el('p', {}, 'On now: ' + m.live.title + ', until ', when(m.live.ends_at), '.')
    : el('div', { class: 'inline' }, act('Play now', async () => { await api('playnow', {}); msg('The match is on. Watch it in the app.'); load(); }), el('span', { class: 'muted' }, 'The world\\'s match, now. It pays as a weekly match does.'));
  const played = m.played.length ? table(['When', 'Match', 'Player of the match'], m.played.map((x) => [when(x.at), x.title + (x.kind === 'practice' ? ' (practice)' : x.kind === 'now' ? ' (Play now)' : ''), x.best || '-']))
    : el('p', { class: 'muted' }, 'No match played yet.');
  // the Game Master's lines: the live match's so far (none ahead of the match), and the newest played ones'
  const said = (x, head) => el('details', { class: 'said' },
    el('summary', {}, head + x.commentary.lines.length + (x.commentary.lines.length === 1 ? ' line' : ' lines')
      + (x.commentary.by === 'ai' ? ', the template\\'s facts with the AI\\'s colour' : ', the template\\'s facts')),
    table(['When', 'Line'], x.commentary.lines.map((l) => [l.when, l.text])));
  const liveSaid = m.live && m.live.commentary && m.live.commentary.lines.length ? [said(m.live, 'Commentary so far: ')] : [];
  const playedSaid = m.played.filter((x) => x.commentary && x.commentary.lines.length).map((x) => said(x, 'Commentary of ' + x.title + ': '));
  $('teams').replaceChildren(el('p', { class: 'muted' }, how), el('div', { class: 'teams' }, ...teams),
    ...(m.mode === 'split' ? [el('div', { class: 'inline' }, act('Make even teams again', async () => { await api('teams', { mode: 'balance' }); msg('The server makes even teams again, before each match'); load(); }))] : []),
    live, ...liveSaid, el('h3', {}, 'Last matches'), played, ...playedSaid);
}
`;

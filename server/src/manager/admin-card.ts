// The admin page's AI card, in a world that counts real activity (spec/docs/board.md, The AI card): who reads proof
// photos and writes the Game Master's weekly summary now, and the admin's choice: Use my agent (the world's manager:
// an admin's own AI agent, with a token), Use my key (with server.ai_key_url), the server's AI service (when it has
// one), or No AI. It is at the top of the page until an admin chooses. It says whether match lines get colour, and
// from whom (a manager's only for a sport whose colour the server's owner turned on). With a manager: when it last
// called, what waits for it, Cancel the token and New token, and the steps that connect it. Undo: put the template
// back in the latest summary (older ones keep theirs), clear the colour (from every kept match's lines too). It reads
// state.ai and state.manager from /admin/api/state and sends `manager` and `ai`.
//
// A token is in the answer of the request that made it only: the card shows it once, in the steps (setup.ts), and
// keeps it in the page's memory until the admin hides them or leaves the page, and only while the state's manager is
// the one it was made for (another admin's New token or a cancel ends it); never in the page's address, its HTML from
// the server, or the browser's storage. The steps shown later have TOKEN_SHOWN in its place.
import type { Office } from '../office.ts';
import { activityOn } from '../activity/activity.ts';
import { say } from '../words.ts';
import { CODEX_TOKEN_ENV, managerPrompt, setupLines, TOKEN_SHOWN } from './setup.ts';
import { MANAGER_NAME_MAX } from './manager.ts';

/** Why an open admin page makes no token (http.ts). */
export const OPEN_PAGE = 'An open admin page (auth none with admin_open) gives out no agent tokens.';

/** The card's part of the admin state, or null where the world does not count real activity (no card). `base`: the
 *  world's address as the browser uses it. */
export function aiAdminState(o: Office, base: string, now = o.now()): Record<string, unknown> | null {
  if (!activityOn(o)) return null;
  const M = o.manager, cur = o.gm.current(), mcp = `${base}/mcp`, theme = o.cfg.world.theme;
  const refused = M.refusal() ?? (o.cfg.auth.type === 'none' && o.cfg.auth.admin_open ? OPEN_PAGE : null);
  return {
    choice: M.choice(), checker: M.checkerDoc(), service: M.hasService(), key_url: o.cfg.server.ai_key_url ?? null, refused,
    name_max: MANAGER_NAME_MAX,
    // the latest weekly summary, when the AI service or the manager wrote it (an admin may put the template back)
    summary: cur && (cur.summary === 'ai' || cur.summary === 'agent') ? { week: cur.week, by: cur.summary, agent: cur.agent ?? null } : null,
    colour: o.gm.commentary.colourState(now),
    // what the card calls the photos that AI reads, in the world's words (words.ts)
    photos: say(theme, 'proof photos'), news: say(theme, 'New proofs'),
    setup: { mcp, prompt: managerPrompt(o.cfg.office.name), token: TOKEN_SHOWN, token_env: CODEX_TOKEN_ENV, ...setupLines(mcp) },
  };
}

export const AI_CSS = `
#aicard .choices{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:0 0 12px}
#aicard .choice{border:1px solid var(--line);border-radius:12px;padding:12px;display:flex;flex-direction:column;align-items:flex-start;gap:8px}
#aicard .choice.on{border-color:var(--accent)}
#aicard .choice p{margin:0;color:var(--muted);font-size:14px}
#aicard .now{margin:0 0 10px}
#aicard .acts{margin:0 0 12px}
#aicard .namef{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px}
#aicard .namef input{flex:1 1 220px;min-width:0}
#aicard .undo{border-top:1px solid var(--line);padding-top:10px;margin-top:4px}
#aicard .undo p{margin:0 0 8px;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.aisteps{border:1px solid var(--line);border-radius:12px;padding:4px 14px 12px;margin:0 0 12px}
.aisteps h3{font-size:16px;margin:14px 0 6px}
.aisteps p{margin:0 0 6px}
.aisteps pre{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:4px 0 6px;max-height:360px;overflow:auto}
.aisteps details{margin:6px 0}
.aisteps summary{cursor:pointer;font-weight:600}
.aisteps .token{font-size:14px}
`;

export const AI_CARD = `<section class="card" id="aicard" hidden><h2>AI</h2><p class="muted" id="aiwhat"></p><div id="ai"></div></section>`;

export const AI_SCRIPT = `
// the steps with the token, from the answer that made it, and its manager's id: in this page's memory only, until
// hidden, and while the state's manager is that one
let aiShown = null, aiNaming = false, aiName = null, aiSteps = false, aiLast = null;
const aiCopy = (text) => { const b = el('button', { type: 'button', on: { click: async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Select and copy it'; } setTimeout(() => { b.textContent = 'Copy'; }, 1500); } } }, 'Copy'); return b; };
const aiPre = (text) => el('div', {}, el('pre', {}, text), aiCopy(text));
const aiMinutes = (iso) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m + (m === 1 ? ' minute' : ' minutes'); };
function aiAgo(iso) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)), h = Math.round(m / 60);
  return m < 1 ? 'just now' : m < 60 ? aiMinutes(iso) + ' ago' : h === 1 ? 'an hour ago' : h + ' hours ago';
}
// the steps that connect the agent: with its token right after it was made, else with the token's place
function aiStepsPanel(ai, shown) {
  const put = (t) => (shown ? t.split(ai.setup.token).join(shown.token) : t);
  return el('div', { class: 'aisteps' },
    el('h3', {}, '1. Connect it'),
    shown ? el('p', {}, el('b', {}, 'The token, shown this once: copy it now.'), " It goes in the agent's settings, never in the prompt. Keep it to yourself.")
      : el('p', {}, 'The token was shown once, when it was made: it goes where ' + ai.setup.token + " is below. If it is lost, make a new token."),
    shown ? el('div', { class: 'copy' }, el('code', { class: 'token' }, shown.token), aiCopy(shown.token)) : '',
    el('p', {}, 'The address: ', el('code', {}, ai.setup.mcp), ". Run the agent in a new, empty folder of its own, and give it nothing but this world's manager tools: a photo or a note may try to trick it, and the tools you leave it are what a trick could use."),
    el('details', { open: '' }, el('summary', {}, 'Claude Code'),
      el('p', {}, 'Sign it in once, in a config folder of its own (then quit with /exit):'), aiPre(ai.setup.claude.signin),
      el('p', {}, "Save this as world.json in the agent's folder:"), aiPre(put(ai.setup.claude.config))),
    el('details', {}, el('summary', {}, 'Codex'),
      el('p', {}, 'Sign it in once, in a home of its own:'), aiPre(ai.setup.codex.signin),
      el('p', {}, 'Save this as ~/.codex-world/config.toml. It holds no token: the loop (step 3) asks for it and keeps it in the environment variable ' + ai.setup.token_env + '.'), aiPre(ai.setup.codex.config)),
    el('h3', {}, '2. The prompt'),
    el('p', {}, "Save it as prompt.txt in the agent's folder. It holds no token."), aiPre(ai.setup.prompt),
    el('h3', {}, '3. Let it run every 5 minutes'),
    el('p', {}, "Each loop runs a round, waits 5 minutes and runs the next (Ctrl+C stops it), with only this world's tools. Each round starts fresh, so nothing a photo or a note says stays for the next one."),
    el('p', {}, "Do not use a loop that keeps one conversation going, such as Claude Code's /loop in an open session: it keeps every photo and note it has read, and they can reach its next summary or colour."),
    el('p', {}, 'Claude Code:'), aiPre(ai.setup.claude.loop),
    el('p', {}, 'Codex: it first asks for the token. Paste it and press Enter: it does not show, and it stays out of your shell history.'), aiPre(ai.setup.codex.loop),
    el('p', { class: 'muted' }, 'The server cannot see how you run the agent, so it cannot enforce this. It checks all the agent sends, and an admin can undo what it did.'),
    act(shown ? 'I saved it: hide the token' : 'Hide the steps', async () => { aiShown = null; aiSteps = false; aiCard(aiLast); }));
}
function aiCard(s) {
  aiLast = s;
  const ai = s.ai, card = $('aicard');
  card.hidden = !ai;
  if (!ai) return;
  $('aiwhat').textContent = 'AI reads ' + ai.photos + " and writes the Game Master's weekly summary; some ways also add colour to match lines (the card says which). Without AI, people approve photos and the Game Master uses templates.";
  // at the top of the page until an admin chooses
  if (!ai.choice) $('msg').after(card); else $('worldcard').after(card);
  const m = s.manager, c = ai.colour, out = [];
  if (m || !aiNaming) aiName = null;
  const typing = aiName && document.activeElement === aiName;
  // a token shows only while it is the manager's: another admin's New token, or a cancel, ended it
  if (aiShown && (!m || m.id !== aiShown.id)) aiShown = null;
  const make = async (name) => {
    const r = await api('manager', { name });
    aiShown = { token: r.token, id: r.id };
    aiNaming = false;
    msg('Made a token for ' + r.name + '. Copy it now: it shows this once.');
    load();
  };
  const ends = (then) => (m ? 'The token of ' + m.name + ' ends, and the photos that wait for it go to people. ' : '') + then;
  if (m) {
    // its state: "Dana's Claude called 3 minutes ago. 1 photo waits (6 minutes)."
    const waits = m.waiting ? ' ' + m.waiting + (m.waiting === 1 ? ' photo waits' : ' photos wait') + ' (' + aiMinutes(m.oldest_at) + ').' : '';
    // match lines: its colour only where the server's owner turned it on for the sport
    const lines = !c || !c.matches ? '' : c.agents ? ' It adds colour to match lines too.' : " Match lines use the templates: the server's owner has not turned on colour from agents.";
    out.push(el('p', { class: 'now' }, el('b', {}, m.name), ' reads ' + ai.photos + " and writes the Game Master's weekly summary: " + m.admin_name + "'s own AI agent, connected with " + m.admin_name + "'s token." + lines));
    out.push(m.asleep ? el('p', { class: 'note bad' }, 'No call from ' + m.name + ' since ', when(m.last_call_at || m.created_at), (m.last_call_at ? '' : ', when its token was made') + '. ' + ai.news + ' wait for people until it calls.' + waits)
      : el('p', { class: 'now' }, (m.last_call_at ? m.name + ' called ' + aiAgo(m.last_call_at) + '.' : m.name + ' has not called yet.') + (waits || ' No photo waits.')));
    const texts = [];
    if (m.summary_until) texts.push("The week's summary waits for it until ", when(m.summary_until), '. ');
    if (m.colour_until) texts.push("The day's colour waits for it.");
    if (texts.length) out.push(el('p', { class: 'muted' }, ...texts));
    out.push(el('div', { class: 'acts' },
      act('Cancel the token', async () => { if (!confirm('Cancel the token of ' + m.name + '? It stops at once, and the photos that wait for it go to people.')) return; await api('manager', { cancel: true }); aiShown = null; aiSteps = false; msg('The token of ' + m.name + ' ended.'); load(); }),
      act('New token', async () => { if (!confirm('Make a new token for ' + m.name + '? The one it has now ends at once: put the new one in its settings.')) return; await make(m.name); }),
      aiShown || aiSteps ? '' : act('Show the setup steps', async () => { aiSteps = true; aiCard(aiLast); })));
    if (aiShown || aiSteps) out.push(aiStepsPanel(ai, aiShown));
  } else {
    const who = ai.choice === 'none' ? null : ai.checker ? (ai.choice === 'key' ? "the world's own AI key" : "the server's AI service") : null;
    const lines = c && c.matches && c.by === 'ai' ? ', and adds colour to match lines.' : '.';
    out.push(el('p', { class: 'now' }, who ? 'Now ' + who + ' reads ' + ai.photos + " and writes the Game Master's weekly summary" + lines : 'Now no AI: people approve the photos, and the Game Master uses its templates.' + (ai.choice === 'key' ? ' The world has no AI key of its own yet.' : '')));
  }
  // the choices: Use my agent, Use my key (a hosting service's page), the server's AI service, No AI
  const choice = (on, title, text, button) => el('div', { class: 'choice' + (on ? ' on' : '') }, el('b', {}, title), el('p', {}, text), button);
  const cards = [];
  if (!m) {
    // the field for its name is the same one until the token is made: the page draws this card again whenever its state
    // comes in (an answer that was on its way), and what the admin typed stays, with the cursor in it (typing)
    if (aiNaming && !aiName) aiName = el('input', { placeholder: "Dana's Claude", maxlength: ai.name_max, autocomplete: 'off', spellcheck: 'false', dir: 'auto', 'aria-label': "Your agent's name" });
    const go = ai.refused ? el('p', { class: 'bad' }, ai.refused)
      : aiNaming ? el('div', { class: 'namef' }, aiName, act('Make its token', async () => { await make(aiName.value.trim()); }))
      : act('Use my agent', async () => { aiNaming = true; aiCard(aiLast); });
    const noColour = c && c.matches && !c.agents ? " Match lines then use the templates: the server's owner has not turned on colour from agents." : '';
    cards.push(choice(false, 'Use my agent', 'Your own AI agent, such as Claude Code or Codex, does the work. You run it and pay for it. Name it, and this page shows its token once, with the steps to connect it.' + noColour, go));
  }
  const key = ai.choice === 'key' && !m, service = !m && ai.service && ai.checker && ai.choice !== 'key';
  if (ai.key_url) cards.push(choice(key, 'Use my Anthropic key', 'You pay Anthropic; your limits there apply. The key is kept on your hosting service.',
    act(key ? "Open the key's page" : 'Use my Anthropic key', async () => { if (m && !confirm(ends('Use the key?'))) return; await api('ai', { choice: 'key' }); location.href = ai.key_url; })));
  if (ai.service) cards.push(choice(service, 'Use the AI service', 'The AI service of this server does the work.',
    service ? el('span', { class: 'tag' }, 'in use') : act('Use the AI service', async () => { if (m && !confirm(ends('Use the AI service?'))) return; await api('ai', { choice: 'service' }); msg('The AI service reads the photos now.'); load(); })));
  cards.push(choice(ai.choice === 'none', 'No AI', 'People approve the photos, and the Game Master uses its templates.',
    ai.choice === 'none' ? el('span', { class: 'tag' }, 'chosen') : act('No AI', async () => { if ((m || ai.checker) && !confirm(ends('No AI: people approve every photo, and the Game Master uses its templates.'))) return; await api('ai', { choice: 'none' }); msg('No AI: people approve the photos.'); load(); })));
  out.push(el('div', { class: 'choices' }, ...cards));
  // undo: the latest summary's text (older ones stay), the colour (of every kept match's lines too)
  const undo = [];
  if (ai.summary) undo.push(el('p', {}, 'The latest weekly summary was written by ' + (ai.summary.by === 'agent' ? ai.summary.agent : 'the AI service') + '. Only the latest one can be put back: older summaries keep their text.',
    act('Put the template back', async () => { if (!confirm("Put the template's text in the latest weekly summary? The text there now goes. Older summaries keep theirs.")) return; await api('ai', { summary: 'template' }); msg("The weekly summary has the template's text now."); load(); })));
  if (c && (c.has || c.lines)) undo.push(el('p', {}, 'Match lines may have colour sentences from AI.',
    act('Clear the colour', async () => { if (!confirm('Clear the colour sentences? They go from the lines of every match, also the ones running now, and until tomorrow matches get the template lines only.')) return; await api('ai', { colour: 'clear' }); msg('The colour is cleared: template lines only, until tomorrow.'); load(); })));
  if (undo.length) out.push(el('div', { class: 'undo' }, ...undo));
  $('ai').replaceChildren(...out);
  if (typing) aiName.focus();
}
// a tab that shows a token reads the state again when it comes back into view: another admin's New token or a cancel
// may have ended that token, and then the card no longer offers it. Only the AI card is drawn again (it has no field
// to type in while it shows a token), so nothing typed elsewhere on the page is lost
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !aiShown) return;
  try { aiCard(await api('state')); } catch { /* the next action says what failed */ }
});
`;

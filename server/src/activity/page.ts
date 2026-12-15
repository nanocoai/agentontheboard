// The board page's part for proof posts (board/page.ts): the proof on its thread (the photo, where its check stands, and
// Approve and Reject for who may press them), its tag, the form to post one with a photo, and that form's post.
// A chosen photo is made to fit in the browser (photo-fit.ts); a form that is refused comes back with what was typed.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { BoardDeps } from '../board/api.ts';
import { BoardError, type ThreadSummary, type ThreadView } from '../board/board.ts';
import type { Viewer } from '../types.ts';
import { HttpError, esc, nameHtml, safeEqual, sha256 } from '../web.ts';
import { say } from '../words.ts';
import { activityOn } from './activity.ts';
import { multipart, PROOF_BODY, readStart, readUpload, type Part } from './api.ts';
import { addDays, dayName, isKind, kindName, kindWords, kindsFrom, NOTE_EXAMPLES, type SportRules } from './sport.ts';
import { HELD, PROOF_LIMITS } from './proofs.ts';
import { megabytes, photoMost, photoMostWords } from '../runtime.ts';

interface ProofDoc {
  person: string; date: string; minutes: number; kind: string; source: 'photo' | 'peer'; state: string; counted_minutes?: number; image?: string;
  check?: { confidence: number; minutes: number | null; date: string | null; reasons?: string[] }; held_reason?: string; reused?: { thread: string; date: string };
  approved_by?: { name: string }; decided_at?: string; checked_by?: { by: 'ai' | 'agent'; agent?: string };
  waits_for?: { by: 'ai' | 'agent'; agent?: string; until?: string };
}
const WORDS: Record<string, [string, string]> = {
  checking: ['checking the photo', ''], held: ['waits for approval', 'wait'], approved: ['counts', 'ok'], rejected: ['rejected', 'wait'], deleted: ['deleted', ''],
};

export const PROOF_CSS = `
.proof p,.proof ul{margin:10px 0 0}
.proof img{display:block;max-width:100%;max-height:420px;border-radius:10px;border:1px solid var(--line);margin:12px 0 0;background:var(--bg)}
.proof ul{padding-left:20px;color:var(--muted)}
.proof .note{margin:12px 0 0}
.decide{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;margin:16px 0 2px}
.decide .yes{flex:3 1 230px}
.decide .no{flex:1 1 110px}
.decide .no[open]{flex-basis:100%}
.decide summary{display:block;list-style:none;text-align:center}
.decide summary::-webkit-details-marker{display:none}
.decide .no p{margin:12px 0}
details.prooff>summary{cursor:pointer;list-style:none}
details.prooff>summary::-webkit-details-marker{display:none}
details.prooff>summary h2{display:flex;align-items:center;margin:0}
details.prooff>summary h2::after{content:"+";margin-left:auto;font-weight:400;color:var(--muted)}
details.prooff[open]>summary h2::after{content:"\\2212"}
details.prooff[open]>summary{margin-bottom:12px}
.prooff .row{display:flex;flex-wrap:wrap;gap:10px 16px;margin:0 0 14px;align-items:flex-start}
.prooff .row label{flex:1 1 140px}
.prooff .row input,.prooff .row select{height:46px}
.prooff input[type=number]{display:block;width:100%;margin-top:6px;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg)}
.prooff input[type=file]{display:block;margin-top:6px;font:inherit;max-width:100%}
.prooff .state{min-height:1.5em;margin:0 0 10px;font-size:15px}
.prooff .state.no{color:var(--bad)}
.prooff button:disabled{opacity:.55;cursor:default}
`;

/** A proof's tag: in the thread lists, and (`page`) where the words around it say that it is a proof: next to the title
 *  on its own page, and under "Your proofs" (board/club.ts). `mine`: it waits for the viewer's own Approve. '' for a
 *  thread that is no proof. `theme`: the world's, for its words (words.ts). */
export function proofTag(theme: string, t: Pick<ThreadSummary, 'proof'>, mine: boolean, page = false): string {
  const p = t.proof as { state: string } | undefined;
  if (!p) return '';
  const [words, cls] = mine && p.state === 'held' ? ['waits for your approval', 'wait you'] : WORDS[p.state] || [p.state, ''];
  return `<span class="tag ${cls}">${esc(page ? words : say(theme, 'proof · {0}', words))}</span>`;
}
/** Whether a thread is a proof that still waits for its check or an Approve. Its thread's Resolve decides nothing of
 *  that, so the pages neither offer it nor call the thread resolved until then (as the apps do). */
export const proofWaits = (t: ThreadSummary): boolean => ['held', 'checking'].includes(String((t.proof as ProofDoc | undefined)?.state));

/** The proof on its thread's page, under the title and the author's words. `path`: the thread's page. `percent`: what a
 *  minute of each source counts for (the sport rules'): said next to the minutes, as its author's points say what counts
 *  of them. Who may approve it gets what to look for, and Approve next to an admin's Reject, after all that is known of
 *  it. A proof that waits for the world's manager says so, by the name its admin gave it (its `waits_for`). `theme`: the
 *  world's, for its words. */
export function proofCard(t: ThreadView, o: { path: string; csrf: string; admin: boolean; percent: SportRules['percent']; theme: string }): string {
  const p = t.proof as ProofDoc | undefined;
  if (!p) return '';
  // a deleted proof has nothing of the activity left to show (proofs.ts, deleteAll)
  if (p.state === 'deleted') return '<p>Its author deleted their activity.</p>';
  const rate = o.percent[p.source] ?? 100, at = rate === 100 ? '' : ` at ${rate} %`;
  const counted = p.state === 'approved' && p.counted_minutes != null
    ? `<p>Counts ${p.counted_minutes} min${at}${p.source === 'peer' ? ' as a teammate\'s word' : ' from the photo'}, ${p.approved_by ? `approved by ${nameHtml(p.approved_by.name)}` : 'approved by the photo check'}.</p>`
    : p.state === 'rejected' ? '<p>An admin rejected it: it does not count.</p>' : '';
  // the photo shows to its author, admins and teammates who may approve it now (proofs.ts, maySee)
  const photo = p.image ? `<a href="${o.path}/image"><img src="${o.path}/image" alt="${esc(say(o.theme, 'The photo of this proof'))}"></a>`
    : p.source === 'photo' && p.state !== 'deleted' ? '<p class="muted">The photo shows to its author, admins, and teammates while it waits for approval.</p>' : '';
  // who read it: the world's manager by its name (an admin's own AI), else the AI service's photo check
  const reader = p.checked_by?.by === 'agent' && p.checked_by.agent ? `Checked by ${nameHtml(p.checked_by.agent)}: it read` : 'The photo check read';
  const check = p.check ? `<p class="muted">${reader} ${p.check.minutes == null ? 'no minutes' : `${p.check.minutes} min`}${p.check.date ? ` on ${esc(dayName(p.check.date))}` : ''} (sure: ${Math.round(p.check.confidence * 100)} %).</p>${p.check.reasons?.length ? `<ul>${p.check.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}` : '';
  const agent = p.state === 'checking' && p.waits_for?.by === 'agent' ? p.waits_for.agent : null;
  const waits = agent ? `<p class="note">${nameHtml(agent)}, an admin's own AI, checks it, mostly within 30 minutes.</p>` : '';
  // a photo used before says so once, with a link to the earlier proof (its held reason says the same without it); who
  // may approve it reads what to do instead of a reason that says no more than that it waits for them
  const plain = t.can.approve && (p.held_reason === HELD.noChecker || p.held_reason === HELD.noPhoto);
  const held = p.state === 'held' && p.held_reason && !p.reused && !plain ? `<p class="note">${esc(p.held_reason)}</p>` : '';
  const reused = p.reused ? `<p class="note bad">${say(o.theme, 'The photo looks like the one of {0}an earlier proof{1} ({2})', `<a href="/board/t/${encodeURIComponent(p.reused.thread)}">`, '</a>', esc(dayName(p.reused.date)))}${p.state === 'held' ? ': it counts when an admin or a teammate approves it' : ''}.</p>` : '';
  const what = `${p.minutes} min of ${esc(kindWords(p.kind))} on ${esc(dayName(p.date))}`;
  const guide = !t.can.approve ? '' : p.image ? `<p><b>Does the photo show ${what}?</b> Then approve it: the minutes count${at}.</p>`
    : `<p><b>There is no photo to look at.</b> Approve it only if you know that it is right: the minutes then count${at}.</p>`;
  const csrf = `<input type="hidden" name="csrf" value="${esc(o.csrf)}">`;
  // Approve is the board's: a reply that approves. Reject cannot be taken back, so it asks once more
  const approve = t.can.approve ? `<form method="post" action="${o.path}/reply" class="yes">${csrf}<input type="hidden" name="approve" value="on"><button class="primary">Approve: ${p.minutes === 1 ? 'the minute counts' : `the ${p.minutes} minutes count`}</button></form>` : '';
  const reject = o.admin && ['checking', 'held', 'approved'].includes(p.state)
    ? `<details class="no"><summary class="button">Reject</summary><form method="post" action="${o.path}/reject">${csrf}<p>${p.state === 'approved' ? 'The minutes count no more. Points already paid stay.' : 'It will not count.'} Nobody can take that back.</p><button>Reject it</button></form></details>` : '';
  return `${counted}${photo}${waits}${check}${held}${reused}${guide}${approve || reject ? `<div class="decide">${approve}${reject}</div>` : ''}`;
}

/** What was typed in a proof form that was refused, and why. `photo`: it came with one, which a page cannot give back. */
export interface ProofAgain { status: number; error: string; minutes: string; kind: string; date: string; text: string; photo: boolean }

/** The form to post a proof, on the board's list page (worlds that count activity, people only), closed until it is
 *  pressed (`open`: from the start). `again`: a post that was refused, shown again as it was typed, with the reason. The
 *  photo is the form's last field: what was typed arrives before it, also when the photo is too large to read
 *  (proofFromPage). */
export function proofForm(d: BoardDeps, v: Viewer, csrf: string, again?: ProofAgain, open = false): string {
  if (!activityOn(d.office) || !v.person || !v.member || d.office.ids.people.get(v.person)?.kind !== 'human') return '';
  // today and the days before it that can still pay this person (a newcomer's start the day they joined)
  const A = d.office.activity, theme = d.office.cfg.world.theme, today = A.today(), from = A.paysFrom(v.person);
  const days = [today];
  for (let x = addDays(today, -1); x >= from.date; x = addDays(x, -1)) days.push(x);
  const limits = d.office.runtime.proofLimits, most = photoMost(limits), { photo, peer } = A.rules.percent;
  // who makes it count here: a photo check (the AI service's, or the world's manager's) and people, or people alone
  const who = `${d.office.manager.checkerDoc() ? 'A sure photo check counts it at once; else a teammate approves it. Without a photo, a' : 'A'} teammate's Approve makes it count.`;
  const at = photo !== peer ? ` The minutes count at ${photo} % with a photo, at ${peer} % without one.` : photo === 100 ? '' : ` ${say(theme, 'A proof\'s minutes count at {0} %.', photo)}`;
  const kinds = kindsFrom(theme), kind = isKind(again?.kind) ? again.kind : kinds[0];
  const option = (value: string, label: string, was?: string): string => `<option value="${value}"${value === was ? ' selected' : ''}>${esc(label)}</option>`;
  return `<details class="card prooff"${again || open ? ' open' : ''}><summary><h2>${say(theme, 'Post a proof')}</h2></summary>
<form method="post" action="/board/proof?t=${esc(proofToken(csrf))}" enctype="multipart/form-data" id="proof">
${again ? `<p class="note bad" role="alert">${esc(again.error)}</p>` : ''}
<p class="muted">${say(theme, 'For activity your phone did not record: a photo of a watch, a machine or a match sheet, and the minutes it shows.')} ${who}${at}</p>
<div class="row">
<label>Minutes<input type="number" name="minutes" min="1" max="${PROOF_LIMITS.minutes}" step="1" required value="${esc(again?.minutes || '')}"></label>
<label>Kind<select name="kind">${kinds.map((k) => option(k, kindName(k), again?.kind)).join('')}</select></label>
<label>Day<select name="date">${days.map((x, i) => option(x, i === 0 ? 'Today' : i === 1 ? 'Yesterday' : dayName(x), again?.date)).join('')}</select></label>
</div>${from.why ? `\n<p class="muted">${esc(from.why)}</p>` : ''}
<label for="ptext">A note<span class="hint">Optional.</span></label><textarea id="ptext" name="text" rows="2" maxlength="${PROOF_LIMITS.text}" placeholder="${NOTE_EXAMPLES[kind] ?? NOTE_EXAMPLES.other}">${esc(again?.text || '')}</textarea>
<p></p>${d.office.manager.current() ? `<p class="note">${say(theme, 'Here an admin\'s own AI reads proof photos and their text.')}</p>` : ''}
<label>Photo<span class="hint" id="photo-hint">A JPEG or PNG, ${photoMostWords(limits)}. The world keeps it without its location and camera details.</span><input type="file" name="image" accept="image/jpeg,image/png" data-bytes="${most.bytes}" data-side="${most.side}" data-pixels="${most.pixels}"></label>
<p class="state" id="photo-state" role="status">${again?.photo ? 'Choose the photo again: the page could not keep it.' : ''}</p>
<button class="primary">${say(theme, 'Post proof')}</button>
</form></details>`;
}

/** The proof form's token, in its address (a multipart body is read only after the token is checked): made from this
 *  browser's form token, so the form token itself never shows in an address. */
export const proofToken = (csrf: string): string => sha256(`${csrf}:proof-form`);

/** POST /board/proof?t=<token> (the form above): the new thread, or why not. `mine`: this browser's form token.
 *  The world, the person and the token are checked before the body is read; one post per person at a time. A post of
 *  this person's own form that is refused after that comes back as `again`, with what was typed in it: of a post that
 *  is not kept (too large, or past the day's limits), the start (readStart). */
export async function proofFromPage(d: BoardDeps, req: IncomingMessage, v: Viewer, base: string, url: URL, mine: string): Promise<{ thread: string } | { again: ProofAgain } | { status: number; error: string }> {
  const P = d.office.activity.proofs, tooLarge = `The photo is too large: at most ${megabytes(photoMost(d.office.runtime.proofLimits).bytes)} MB.`;
  let end: (() => void) | null = null, busy: BoardError | null = null;
  try {
    try { P.mayPost(v); } catch (e) { busy = later(e); }
    if (!mine || !safeEqual(proofToken(mine), url.searchParams.get('t') || '')) return { status: 403, error: 'This page is too old. Reload it and try again.' };
    const ct = String(req.headers['content-type'] || '');
    if (ct.split(';')[0].trim().toLowerCase() !== 'multipart/form-data') return { status: 415, error: 'Send the form again.' };
    if (!busy) { try { end = P.startUpload(v.person!); } catch (e) { busy = later(e); } }
    const length = Number(req.headers['content-length']), large = length > PROOF_BODY;
    const body = busy || large ? await readStart(req) : await readUpload(req);
    const typed = multipart(body, ct, true);
    const field = (n: string): string | undefined => typed.find((x) => x.name === n && x.filename === null)?.data.toString('utf8');
    // what was typed, up to what the fields take: a longer one (made by hand) would cost the world its length many times
    const again = (status: number, error: string): { again: ProofAgain } => ({ again: {
      status, error, minutes: (field('minutes') || '').slice(0, 10), kind: field('kind') || '', date: field('date') || '',
      text: (field('text') || '').replace(/\r\n?/g, '\n').slice(0, PROOF_LIMITS.text),
      photo: length > body.length || typed.some((x) => x.name === 'image' && x.data.length > 0),
    } });
    if (busy) return again(busy.status, busy.message);
    if (large) return again(413, tooLarge);
    let parts: Part[];
    try { parts = multipart(body, ct); } catch { return again(400, 'Send the form again.'); }
    const img = parts.find((x) => x.name === 'image');
    // a name and no bytes: the browser sent the form again (Reload) without the photo that the page had made
    if (img?.filename && !img.data.length) return again(400, 'The photo did not arrive. Choose it again.');
    try {
      const t = await P.post(d.board, { viewer: v, base }, { date: field('date'), minutes: field('minutes'), kind: field('kind'), text: field('text'), image: img && img.data.length ? img.data : null });
      return { thread: t.id };
    } catch (e) {
      if (e instanceof BoardError) return again(e.status, e.message);
      throw e;
    }
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, error: e.status === 413 ? tooLarge : e.message };
    if (e instanceof BoardError) return { status: e.status, error: e.message };
    throw e;
  } finally { end?.(); }
}
/** A refusal that passes with time (429: the day's limits, another proof on its way); any other is thrown. */
function later(e: unknown): BoardError {
  if (e instanceof BoardError && e.status === 429) return e;
  throw e;
}

/** GET /board/t/<id>/image: a proof's photo for who may see it (proofs.ts, maySee); no copy stays in the browser, as
 *  with the web API's (api.ts). */
export async function proofImage(d: BoardDeps, res: ServerResponse, v: Viewer, thread: string): Promise<boolean> {
  if (!d.board.canRead(v)) return false;
  const img = await d.office.activity.proofs.image(thread, v);
  if (!img || img === 'forbidden') return false;
  res.writeHead(200, { 'content-type': img.type, 'content-length': img.body.length, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" });
  res.end(img.body);
  return true;
}

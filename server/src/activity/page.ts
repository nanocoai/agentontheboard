// The board page's part for proof posts (board/page.ts): the proof on its thread (the photo, the minutes, where its
// check stands, and Reject for admins), its tag in the lists, the form to post one with a photo, and that form's post.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { BoardDeps } from '../board/api.ts';
import { BoardError, type ThreadSummary, type ThreadView } from '../board/board.ts';
import type { Viewer } from '../types.ts';
import { HttpError, esc, safeEqual, sha256 } from '../web.ts';
import { activityOn } from './activity.ts';
import { multipart, readUpload } from './api.ts';
import { KINDS, addDays, dayName, kindWords } from './sport.ts';
import { PROOF_LIMITS } from './proofs.ts';
import { megabytes, photoBytes } from '../runtime.ts';

interface ProofDoc {
  person: string; date: string; minutes: number; kind: string; source: 'photo' | 'peer'; state: string; counted_minutes?: number; image?: string;
  check?: { confidence: number; minutes: number | null; date: string | null; reasons?: string[] }; held_reason?: string; reused?: { thread: string; date: string };
  approved_by?: { name: string }; decided_at?: string; checked_by?: { by: 'ai' | 'agent'; agent?: string };
  waits_for?: { by: 'ai' | 'agent'; agent?: string; until?: string };
}
const WORDS: Record<string, [string, string]> = {
  checking: ['checking the photo', ''], held: ['waits for Approve', 'wait'], approved: ['counts', 'ok'], rejected: ['rejected', 'wait'], deleted: ['deleted', ''],
};

export const PROOF_CSS = `
.proof{display:grid;gap:4px}
.proof .facts{font-size:18px;font-weight:600;margin:0}
.proof img{display:block;max-width:100%;max-height:420px;border-radius:10px;border:1px solid var(--line);margin:6px 0;background:var(--bg)}
.proof ul{margin:2px 0 6px;padding-left:20px;color:var(--muted)}
.proof .note{margin:4px 0}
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
.prooff input[type=file]{display:block;margin-top:6px;font:inherit}
`;

/** A proof's tag in the thread lists. */
export function proofTag(t: ThreadSummary): string {
  const p = t.proof as { state: string } | undefined;
  if (!p) return '';
  const [words, cls] = WORDS[p.state] || [p.state, ''];
  return `<span class="tag ${cls}">proof · ${esc(words)}</span>`;
}

/** The proof on its thread's page. `path`: the thread's page. A proof that waits for the world's manager says so, by
 *  the name its admin gave it (its `waits_for`). */
export function proofCard(t: ThreadView, o: { path: string; csrf: string; admin: boolean }): string {
  const p = t.proof as ProofDoc | undefined;
  if (!p) return '';
  const [words, cls] = WORDS[p.state] || [p.state, ''];
  // a deleted proof has nothing of the activity left to show (proofs.ts, deleteAll)
  if (p.state === 'deleted') return `<section class="card proof"><p class="facts">Its author deleted their activity. <span class="tag ${cls}">${esc(words)}</span></p></section>`;
  const facts = `${p.minutes} min of ${esc(kindWords(p.kind))} · ${esc(dayName(p.date))}`;
  const counted = p.state === 'approved' && p.counted_minutes != null
    ? `<p>Counts ${p.counted_minutes} min${p.source === 'peer' ? ' as a teammate\'s word' : ' from the photo'}, ${p.approved_by ? `approved by ${esc(p.approved_by.name)}` : 'approved by the photo check'}.</p>` : '';
  // the photo shows to its author, admins and teammates who may approve it now (proofs.ts, maySee)
  const photo = p.image ? `<a href="${o.path}/image"><img src="${o.path}/image" alt="The photo of this proof"></a>`
    : p.source === 'photo' && p.state !== 'deleted' ? '<p class="muted">The photo shows to its author, admins, and teammates while it waits for Approve.</p>' : '';
  // who read it: the world's manager by its name (an admin's own AI), else the AI service's photo check
  const reader = p.checked_by?.by === 'agent' && p.checked_by.agent ? `Checked by ${esc(p.checked_by.agent)}: it read` : 'The photo check read';
  const check = p.check ? `<p class="muted">${reader} ${p.check.minutes == null ? 'no minutes' : `${p.check.minutes} min`}${p.check.date ? ` on ${esc(dayName(p.check.date))}` : ''} (sure: ${Math.round(p.check.confidence * 100)} %).</p>${p.check.reasons?.length ? `<ul>${p.check.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}` : '';
  const agent = p.state === 'checking' && p.waits_for?.by === 'agent' ? p.waits_for.agent : null;
  const waits = agent ? `<p class="note">${esc(agent)}, an admin's own AI, checks it, mostly within 30 minutes.</p>` : '';
  // a photo used before says so once, with a link to the earlier proof (its held reason says the same without it)
  const held = p.state === 'held' && p.held_reason && !p.reused ? `<p class="note">${esc(p.held_reason)}</p>` : '';
  const reused = p.reused ? `<p class="note bad">The photo looks like the one of <a href="/board/t/${encodeURIComponent(p.reused.thread)}">an earlier proof</a> (${esc(dayName(p.reused.date))})${p.state === 'held' ? ': it counts when an admin or a teammate approves it' : ''}.</p>` : '';
  const reject = o.admin && ['checking', 'held', 'approved'].includes(p.state)
    ? `<form method="post" action="${o.path}/reject" class="actions"><input type="hidden" name="csrf" value="${esc(o.csrf)}"><button>Reject</button><span class="muted">${p.state === 'approved' ? 'The minutes count no more. Points already paid stay.' : 'It will not count.'}</span></form>` : '';
  return `<section class="card proof"><p class="facts">${facts} <span class="tag ${cls}">${esc(words)}</span></p>${counted}${photo}${waits}${check}${held}${reused}${reject}</section>`;
}

/** The form to post a proof, on the board's list page (worlds that count activity, people only). */
export function proofForm(d: BoardDeps, v: Viewer, csrf: string): string {
  if (!activityOn(d.office) || !v.person || !v.member || d.office.ids.people.get(v.person)?.kind !== 'human') return '';
  const A = d.office.activity, today = A.today(), from = A.payFrom(today);
  const days = [] as string[];
  for (let x = today; x >= from; x = addDays(x, -1)) days.push(x);
  // closed until opened, so the threads stay in view; a link to #proof (after a failed post) opens it
  return `<details class="card prooff"><summary><h2>Post a proof</h2><span class="hint">Activity your phone did not record.</span></summary>
<form method="post" action="/board/proof?t=${esc(proofToken(csrf))}" enctype="multipart/form-data" id="proof">
<p class="muted">A photo of a watch, a machine or a match sheet, and the minutes it shows. A sure photo check counts it at once; else an admin or a teammate approves it. Without a photo, a teammate's Approve makes it count.</p>
<div class="row">
<label>Minutes<input type="number" name="minutes" min="1" max="${PROOF_LIMITS.minutes}" step="1" required></label>
<label>Kind<select name="kind">${KINDS.map((k) => `<option value="${k}">${esc(kindWords(k))}</option>`).join('')}</select></label>
<label>Day<select name="date">${days.map((x, i) => `<option value="${x}">${i === 0 ? 'Today' : i === 1 ? 'Yesterday' : esc(dayName(x))}</option>`).join('')}</select></label>
</div>
${d.office.manager.current() ? '<p class="note">Here an admin\'s own AI reads proof photos and their text.</p>' : ''}
<label>Photo<span class="hint">A JPEG or PNG, at most ${megabytes(photoBytes(d.office.runtime.proofLimits))} MB. The world keeps it without its location and camera details.</span><input type="file" name="image" accept="image/jpeg,image/png"></label>
<label for="ptext">Text<span class="hint">Optional.</span></label><textarea id="ptext" name="text" rows="2" maxlength="${PROOF_LIMITS.text}"></textarea>
<p></p><button class="primary">Post proof</button>
</form></details>`;
}

/** The proof form's token, in its address (a multipart body is read only after the token is checked): made from this
 *  browser's form token, so the form token itself never shows in an address. */
export const proofToken = (csrf: string): string => sha256(`${csrf}:proof-form`);

/** POST /board/proof?t=<token> (the form above): the new thread, or why not. `mine`: this browser's form token.
 *  The world, the person and the token are checked before the body is read; one post per person at a time. */
export async function proofFromPage(d: BoardDeps, req: IncomingMessage, v: Viewer, base: string, url: URL, mine: string): Promise<{ thread: string } | { status: number; error: string }> {
  const P = d.office.activity.proofs;
  let end: (() => void) | null = null;
  try {
    P.mayPost(v);
    if (!mine || !safeEqual(proofToken(mine), url.searchParams.get('t') || '')) return { status: 403, error: 'This page is too old. Reload it and try again.' };
    const ct = String(req.headers['content-type'] || '');
    if (ct.split(';')[0].trim().toLowerCase() !== 'multipart/form-data') return { status: 415, error: 'Send the form again.' };
    end = P.startUpload(v.person!);
    let parts;
    try { parts = multipart(await readUpload(req), ct); }
    catch (e) { return e instanceof HttpError ? { status: e.status, error: e.status === 413 ? `The photo is too large: at most ${megabytes(photoBytes(d.office.runtime.proofLimits))} MB.` : e.message } : { status: 400, error: 'Send the form again.' }; }
    const field = (n: string): string | undefined => parts.find((x) => x.name === n && x.filename === null)?.data.toString('utf8');
    const img = parts.find((x) => x.name === 'image');
    const t = await P.post(d.board, { viewer: v, base }, { date: field('date'), minutes: field('minutes'), kind: field('kind'), text: field('text'), image: img && img.data.length ? img.data : null });
    return { thread: t.id };
  } catch (e) {
    if (e instanceof BoardError) return { status: e.status, error: e.message };
    throw e;
  } finally { end?.(); }
}

/** GET /board/t/<id>/image: a proof's photo for who may see it (proofs.ts, maySee). */
export async function proofImage(d: BoardDeps, res: ServerResponse, v: Viewer, thread: string): Promise<boolean> {
  if (!d.board.canRead(v)) return false;
  const img = await d.office.activity.proofs.image(thread, v);
  if (!img || img === 'forbidden') return false;
  res.writeHead(200, { 'content-type': img.type, 'content-length': img.body.length, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" });
  res.end(img.body);
  return true;
}

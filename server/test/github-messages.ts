// GitHub's messages (webhooks) as GitHub writes them, with made-up names: for the tests of the source that reads them
// (github-hook.test.ts), of the hosted worlds and of the hub. Only the fields that say something are here, with a few that
// the office must never keep (a text, a comment).
import { createHmac, randomUUID } from 'node:crypto';

export interface Account { login: string; id: number; type?: string }
export interface Pull {
  number: number; title: string; by: Account; at: string; state?: 'open' | 'closed'; merged?: string; asked?: Account[]; labels?: string[]; draft?: boolean; opened?: string;
}
export interface Repo { id: number; full: string; private?: boolean; owner?: number }
export const TEXT = 'The words of a pull request that no office keeps';

const user = (a: Account): Record<string, unknown> => ({ login: a.login, id: a.id, type: a.type ?? (a.login.endsWith('[bot]') ? 'Bot' : 'User'), avatar_url: `https://avatars.example.com/u/${a.id}`, html_url: `https://code.example.com/${a.login}`, site_admin: false });
const repoDoc = (r: Repo): Record<string, unknown> => {
  const [owner, name] = r.full.split('/');
  return { id: r.id, node_id: `R_${r.id}`, name, full_name: r.full, private: r.private ?? false, owner: { login: owner, id: r.owner ?? 1000, type: 'Organization' }, html_url: `https://code.example.com/${r.full}`, description: TEXT, default_branch: 'main' };
};
const pullDoc = (r: Repo, p: Pull): Record<string, unknown> => ({
  id: 9_000_000 + p.number, number: p.number, title: p.title, state: p.merged ? 'closed' : p.state ?? 'open', html_url: `https://code.example.com/${r.full}/pull/${p.number}`, diff_url: `https://code.example.com/${r.full}/pull/${p.number}.diff`,
  user: user(p.by), body: TEXT, created_at: p.opened ?? '2026-12-01T08:00:00Z', updated_at: p.at, closed_at: p.merged ?? (p.state === 'closed' ? p.at : null), merged_at: p.merged ?? null,
  requested_reviewers: (p.asked ?? []).map(user), requested_teams: [], labels: (p.labels ?? []).map((name, i) => ({ id: i + 1, name, color: 'ededed' })), draft: p.draft ?? false, head: { ref: 'topic', sha: 'a'.repeat(40) }, base: { ref: 'main', sha: 'b'.repeat(40) },
});

/** A pull_request message. `asks`: the person of review_requested and review_request_removed. */
export const pullMessage = (action: string, r: Repo, p: Pull, asks?: Account): Record<string, unknown> => ({
  action, number: p.number, pull_request: { ...pullDoc(r, p), merged: !!p.merged, comments: 3, additions: 12, deletions: 4, changed_files: 2 }, repository: repoDoc(r), sender: user(p.by), ...(asks ? { requested_reviewer: user(asks) } : {}),
});
/** A pull_request_review message: GitHub writes the states in small letters here. */
export const reviewMessage = (r: Repo, p: Pull, review: { id: number; by: Account; state: string; at: string }, action = 'submitted'): Record<string, unknown> => ({
  action, review: { id: review.id, user: user(review.by), body: TEXT, state: review.state, submitted_at: review.at, html_url: `https://code.example.com/${r.full}/pull/${p.number}#r${review.id}` }, pull_request: pullDoc(r, p), repository: repoDoc(r), sender: user(review.by),
});
export const commentMessage = (r: Repo, p: Pull, c: { id: number; by: Account; at: string }, onIssue = false): Record<string, unknown> => ({
  action: 'created', issue: { number: p.number, title: p.title, user: user(p.by), ...(onIssue ? {} : { pull_request: { url: 'https://api.example.com/x' } }) }, comment: { id: c.id, user: user(c.by), created_at: c.at, body: TEXT, html_url: `https://code.example.com/${r.full}/pull/${p.number}#c${c.id}` }, repository: repoDoc(r), sender: user(c.by),
});
/** GitHub's hello to a new webhook of a repository, or of an organization. */
export const pingMessage = (o: { hook: number; repo?: Repo; org?: string; events?: string[] }): Record<string, unknown> => ({
  zen: 'Keep it logically awesome.', hook_id: o.hook, hook: { type: o.org ? 'Organization' : 'Repository', id: o.hook, name: 'web', active: true, events: o.events ?? ['pull_request', 'pull_request_review'], config: { content_type: 'json', insecure_ssl: '0', secret: '********', url: 'https://office.example.test/hooks/github' } },
  ...(o.repo ? { repository: repoDoc(o.repo) } : {}), ...(o.org ? { organization: { login: o.org, id: 1000 } } : {}), sender: user({ login: 'ana-codes', id: 41 }),
});

/** A message as GitHub posts it: its headers and its bytes. `form`: as a form's field, the default of GitHub's page. */
export function posted(secret: string | null, event: string, doc: unknown, o: { delivery?: string; form?: boolean } = {}): { headers: Record<string, string>; body: string } {
  const json = JSON.stringify(doc), body = o.form ? new URLSearchParams({ payload: json }).toString() : json;
  return { body, headers: {
    'content-type': o.form ? 'application/x-www-form-urlencoded' : 'application/json', 'user-agent': 'GitHub-Hookshot/f00d', 'x-github-event': event, 'x-github-delivery': o.delivery ?? randomUUID(), 'x-github-hook-id': '7001',
    ...(secret ? { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(body).digest('hex') } : {}),
  } };
}

// What an admin types at GitHub so that it tells an office of its pull requests (connectors/github-hook.ts): the events,
// the page of GitHub that has the form, and one line for a terminal that fills it in (gh, GitHub's own tool). The admin
// page and the hub's page of an office say the same. Checked in GitHub's documentation (Webhooks; REST API: repository
// webhooks and organization webhooks): a webhook for the web has the name "web", `config` holds the address, the content
// type and the secret, and only an organization's owner may make one for all of it.

/** The two events a webhook has to send. One that sends everything works too: the rest is not read. */
export const HOOK_EVENTS = ['pull_request', 'pull_request_review'] as const;
/** All that an office reads: those two, GitHub's hello, and comments and a repository's own changes where they come too. */
export const HOOK_READS: readonly string[] = [...HOOK_EVENTS, 'ping', 'issue_comment', 'repository'];
/** What GitHub's form calls each of them. */
export const EVENT_NAMES: Record<(typeof HOOK_EVENTS)[number], string> = { pull_request: 'Pull requests', pull_request_review: 'Pull request reviews' };

/** Where the webhook is made, in gh's line and in GitHub's page: `{at}` is repos/<owner>/<repository> or orgs/<name>. */
export const AT = '{at}';
/** The line for a terminal. The secret and the address are the office's own (no quote is in either). */
export const ghLine = (address: string, secret: string, at = AT): string =>
  `gh api ${at}/hooks -f name=web -F active=true ${HOOK_EVENTS.map((e) => `-f 'events[]=${e}'`).join(' ')} -f 'config[url]=${address}' -f 'config[content_type]=json' -f 'config[secret]=${secret}'`;
/** For an organization gh needs one more right, once. */
export const GH_ORG_FIRST = 'gh auth refresh -h github.com -s admin:org_hook';

/** The script both pages use: what somebody typed or pasted ("acme/app", "acme", an address on github.com) as an owner
 *  and a repository ('' for a whole organization), or null when it is neither. */
export const WHERE_SCRIPT = `const whereOf = (v) => {
  const at = v.trim().replace(/^(https?:\\/\\/)?(www\\.)?github\\.com\\//i, '').split(/[?#]/)[0], org = /^(orgs|organizations)\\//i;
  const p = at.replace(org, '').split('/').filter(Boolean);
  if (!p[0] || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/.test(p[0])) return null;
  const repo = org.test(at) ? '' : (p[1] || '').replace(/\\.git$/, '');
  return !repo ? { owner: p[0], repo: '' } : /^[A-Za-z0-9_.-]{1,100}$/.test(repo) ? { owner: p[0], repo } : null;
};
const hookAt = (w) => w.repo ? 'repos/' + w.owner + '/' + w.repo : 'orgs/' + w.owner;
const hookForm = (w) => 'https://github.com/' + (w.repo ? w.owner + '/' + w.repo : 'organizations/' + w.owner) + '/settings/hooks/new';`;

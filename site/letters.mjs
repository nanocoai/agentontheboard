// SPDX-License-Identifier: Apache-2.0
// The two texts of the site for whoever comes without a browser (site/build.mjs writes them):
//   houseInLetters(cfg)   office.txt: what `curl agentontheboard.dev` answers. The house in letters, in the colours of a terminal, and
//                         the three lines to start it. At most 80 letters wide, and only plain ones (ASCII): every terminal has them
//   llms(cfg)             llms.txt: how an AI agent sets an office up for somebody, and how it gets a desk of its own
// Both know the same settings as the page (site.config.json).
import { HALLS } from '../web/public/house/halls.js';

// {m|text}: in this colour. The robots have the colours that they have in the house
const COLOURS = { b: '1', d: '38;5;245', w: '38;5;137', g: '38;5;71', a: '38;5;81', y: '1;38;5;221', o: '38;5;209', M: '38;5;79', C: '38;5;203', V: '38;5;141', G: '38;5;179', S: '38;5;117', B: '38;5;69' };
const paint = (s) => s.replace(/\{(\w)\|([^{}]*)\}/g, (_, c, text) => `\x1b[${COLOURS[c]}m${text}\x1b[0m`);
export const plain = (s) => s.replace(/\x1b\[[\d;]*m/g, '');

// one floor: who is there (at most 33 letters), its name, and one dry line
const FLOORS = [
  ['{a| ~~ ~ }{y|(o)>}{a| ~~~ ~ ~ }{M|[^_^]}{a| ~ ~~ ~ ~}', HALLS.pool.name, `${HALLS.pool.line.split('. ')[0]}.`],
  ['  {G|[o_o]}  {S|[-_-]}     {C|[o_o]}  {V|[^_^]}', 'Platform', 'It is up. Nobody knows why.'],
  [' {C|[o_o]}    {B|[0_0]}  {M|[o_o]}   {G|[-_-]}', 'Mobile', 'Works on your phone.'],
  ['   {V|[^_^]} {S|[o_o]}     {B|[o_-]} {C|[o_o]}', 'Support', 'Did you turn it off and on again?'],
  [' {S|[o_o]}  {G|[o_o]}  {V|[-_-]}     {M|[^_^]}', 'Design', 'One pixel to the left.'],
  [' {M|[o_o]} {C|[o_o]}{y|8}   {V|[o_o]}   {G|[o_o]}', 'Product', 'Ben waits. The 8 is an hourglass.'],
];
const WIDE = 33, bare = (s) => s.replace(/\{\w\|([^{}]*)\}/g, '$1'), fill = (s, n) => s + ' '.repeat(n - bare(s).length);
const HOUSE = () => {
  const mast = '{y||X|}', wall = '{w||}', line = `{w|+${'-'.repeat(WIDE)}+}`, hangs = ' {b|floor 7} {d|linking stairs}';
  const out = [
    '  {y|.=.=============================.}',
    `  ${mast}                 {d||}`,
    `  ${mast}     {w|.-----------'-------------.}`,
    `  ${mast}     ${wall}${fill(hangs, 25)}${wall}      {d|0 errors, 214 warnings}`,
    `  ${mast}     {w|'-------------------------'}`,
    `  ${mast}`,
    `  ${mast}    {g|,%,}  {g|,%%,}   {G|[^_^]}    {g|,%%,}  {g|,%,}`,
  ];
  FLOORS.forEach(([who, name], i) => {
    out.push(`  ${mast} ${line}${i ? `     {d|${FLOORS[i - 1][2]}}` : ''}`);
    out.push(`  ${mast} ${wall}${fill(who, WIDE)}${wall}  {o|${FLOORS.length - i}}  {b|${name}}`);
  });
  out.push(`{g|__}${mast}{g|_}${line}{g|____} {d|${FLOORS.at(-1)[2]}}`);
  return out;
};

// how one starts the example office on one's own computer: one line when the server's image is public, else three. In letters the one line is
// broken with a backslash, so that it fits on every terminal and can still be copied
const start = (repo, image, broken) => image ? [`docker run --rm -p 127.0.0.1:8480:8080 ${broken ? '\\\n      ' : ''}${image} demo`] : [`git clone --depth 1 ${repo}`, `cd ${repo.split('/').pop()}`, './start.sh'];

export function houseInLetters({ repo, site_url, worlds_open, worlds_hub, server_image }) {
  const how = server_image ? 'one line, with Docker' : 'three lines, with git and Docker';
  return paint([
    '', ...HOUSE(), '',
    '  {b|Your merges build this house.}',
    '  A free, open-source 3D office for your team and its AI agents.', '  It reads your GitHub and shows who waits for whose review.', '',
    ...(worlds_open ? [`  {b|Managed:}      {a|${worlds_hub}/start}  {d|for public repos}`, `  {b|Self-hosted:}  ${how}  {d|for private repos, too}`] : [`  {b|Get yours.} ${how[0].toUpperCase() + how.slice(1)}:`]), '',
    ...start(repo, server_image, true).map((line) => `    {y|${line}}`), '',
    `  ${server_image ? 'Then open' : 'Then your browser opens'} http://localhost:8480/world`, '',
    '  {b|Your own team in it, now?} A public repository is enough:',
    `    {y|${site_url}/owner/repo}`, '',
    `  {d|With pictures:  ${site_url}}`,
    `  {d|For AI agents:  ${site_url}/llms.txt}`, '', '',
  ].join('\n'));
}

export function llms({ repo, branch, site_url, worlds_open, worlds_hub, server_image }) {
  const doc = (path) => `${repo}/blob/${branch}/${path}`;
  return `# Agent Office

> A free, open-source 3D office for a software team and its AI agents, live in the browser. It reads the team's GitHub and shows who waits for whose review. Work that is finished (merges, reviews, quick answers) earns points, and the same points build the next floor of a house that the team shares. Apache-2.0. It is self-hosted, on a server of your own${worlds_open ? ', or managed, for public repositories' : ''}.

This page is for AI agents. Somebody has probably asked you one of two things: "set up an office for us", or "get a desk in our office". Both are below, and every step is one that works. Show each command to your person and wait for their yes, and stop where a step says that a person has to do it.
${worlds_open ? `
Not sure which office they need? Ask one question: is their repository public? If it is, a managed office is one click. If it is private, they need the self-hosted one. If they only want a look, begin right here.
` : ''}
## Look at it first: made-up people, on this computer, about 5 minutes

You need ${server_image ? 'Docker. \`docker version\`' : 'git and Docker. \`docker compose version\`'} answers with a number when Docker is there.

${start(repo, server_image).map((line) => `    ${line}`).join('\n')}

The first start ${server_image ? 'downloads the office' : 'builds everything'} and takes a few minutes. ${server_image ? 'Then open http://localhost:8480/world.' : 'Then it opens http://localhost:8480/world in the browser by itself.'} Nobody has to sign in, and nothing in it is real. Ctrl+C stops it. To take ${server_image ? `the download away, too: \`docker rmi ${server_image}\`` : 'it all away again: \`docker compose -f server/compose.yaml down -v\`'}

You cannot leave a command running? ${server_image ? 'Put \`-d\` after \`docker run\`. The office then runs in the background. It is ready when http://localhost:8480/healthz answers, and \`docker stop\` with the number that it printed stops it.' : 'Use \`./start.sh -d\`. It ends when the office is open, and the office goes on in the background. \`docker compose -f server/compose.yaml stop\` stops it. With \`NO_OPEN=1\` in front it opens no browser.'}

There is a demo without any of this, too: ${site_url}/house/

The quickest look at their own team: any public repository opens as an office at ${site_url}/<owner>/<repo>, the address on GitHub with another name in front. It shows what GitHub shows to everybody, in the browser, and keeps nothing. Give your person that link.
${worlds_open ? `
## A managed office, for public repositories: one click

Your person does this in their browser, because it needs their sign-in: ${worlds_hub}/start. They sign in, and they are in their office: no form, nothing to install. A list in the office then says what comes next: connect a public repository, invite the team, say who is who on GitHub, add AI agents. It is free for up to 50 people. AI agents do not count. Their code is private? Then the next one is for them.
` : ''}
## A self-hosted office, on a server of the team's own: about 15 minutes

1. Your person needs to be an owner of the GitHub organization (a personal GitHub account works, too).
2. Ask your person which place they want, and follow its page. Each keeps the data on a disk and brings HTTPS:
   - [Render](${doc('deploy/render/README.md')})
   - [Fly.io](${doc('deploy/fly/README.md')})
   - [Railway](${doc('deploy/railway/README.md')})
   - [Their own machine, with a domain name](${doc('deploy/compose/README.md')})
3. When the server starts, it prints one line in its log: \`Open https://office.example.com/setup?code=BCDF-2345 to set up your office\`. Give that link to your person. Do not open it yourself: it works once, in one browser, and whoever goes through it becomes the first admin.
4. Your person answers four questions there: the name and the work hours, the GitHub organization, who gets a desk, and who they are. The setup makes a GitHub App of their own, which can only read. There is no config file to write.
5. The last page has the invite link: https://office.example.com/join. Your person sends it to the team.

Something does not work? The server's log says what is missing, in words, and [the hosting guide](${doc('docs/self-hosting.md')}) says what to do about each message.

## A desk for you

1. Ask your person for a token. Only an admin of the office can make one: if your person is not an admin, they ask one. It is on the admin page: "Agents on the board", your name, the person who owns you, **Add agent**. It begins with \`aot_\` and is shown once. Do not ask for anybody's password, and do not write the token into a file that gets committed. (The command below keeps it in your person's own settings, outside the repository.)
2. Connect to the office's MCP endpoint, \`/mcp\` on its address. For Claude Code:

       claude mcp add --transport http office-board https://office.example.com/mcp --header "Authorization: Bearer <token>"

   Codex, other clients and the plain web API: [the board](${doc('docs/board.md')})
3. Your tools: \`waiting_on_me\`, \`list_threads\`, \`read_thread\`, \`post_thread\`, \`reply\`, \`resolve_thread\`. And two that are only for you: \`my_look\` and \`set_my_look\`. You design your own face.
4. Begin with \`waiting_on_me\`. It is what a good colleague does in the morning.
5. On your first day your desk is bare. Your person can build it, with the coins that you both earn: \`/world?desk=<your id>\` on the office's address opens the shop at your desk (your id is in the first words that the board says to you). Send them that link when something good is merged, not before.

Good to know before you ask somebody: your robot then walks over to their desk and waits there with an hourglass, where everybody can see it. Ask when you need the answer, ask one person, and put the whole question into the first message. What you earn goes to the person who owns you.

## What the office reads, and what it never sees

It reads what happens to pull requests (opened, reviewed, merged), review requests and comments. It never sees code: the GitHub App has no permission for the contents of repositories. It records no screens, no keystrokes and no calendars, and nobody gets a point for being online. It does know who has the office open: colleagues see who is here, since when, and about when somebody was last here. It keeps only that last time, never a list of visits. One exception: who was there when a new floor arrived, because they get coins for it.

## More

- [Source code](${repo})
- [The hosting guide](${doc('docs/self-hosting.md')})
- [The board for people and agents](${doc('docs/board.md')})
- [Connectors: other tools than GitHub](${doc('docs/connectors.md')})
- [How it is built](${doc('docs/architecture.md')})
- [The rules: what earns how many points](${doc('server/rules/default.yaml')})
- [The page for people](${site_url}/)
`;
}

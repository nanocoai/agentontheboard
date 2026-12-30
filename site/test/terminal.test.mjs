// SPDX-License-Identifier: Apache-2.0
// The terminal of the page: its story goes from the first command to the crane and on, its numbers and its words are the ones of the
// office, and each scene that it asks for is one that the office beside it can play (web/demo/stage.js).
//   node --test site/test/terminal.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { choicesFor as theirs } from '../../web/demo/builds.js';
import { officeNow } from '../office.mjs';
import { POINTS, Shell, TEAMS, choicesFor, logOf, repoIn, repoOf, toneOf, wayTo } from '../src/shell.js';
import { repoIn as repoIn2, wayTo as wayTo2 } from '../../web/demo/github.js';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), read = (...path) => readFileSync(join(REPO, ...path), 'utf8');
const shell = (more = {}) => new Shell({ ...officeNow(), day: 2, ...more }), text = (a) => [...a.say.map((l) => l[1]), ...(a.slow ?? []), ...(a.after ?? []).map((l) => l[1])].join('\n');
const STAGE = read('web', 'demo', 'stage.js'), DOES = [...STAGE.slice(STAGE.indexOf('  does = {')).matchAll(/^    (\w+): async/gm)].map((m) => m[1]);

test('Enter alone tells the whole story: review, merge, the full bar, a floor, and then whoever lets you wait', () => {
  const s = shell(), did = []; let built = null;
  for (let i = 0; i < 40 && s.next !== 'help'; i++) { const line = s.next, a = s.run(line); did.push(line); if (a.slow) built = a; }
  assert.deepEqual(did.slice(0, 4), ['git push', 'approve', 'merge', 'build']);
  assert.match(did[4], /^build \w+$/);
  assert.ok(built && built.after[0][1].endsWith(`It is floor ${TEAMS.length + officeNow().built.length + 1}.`));
  assert.ok(did.includes('ping ben') && did.includes('ping -f ben'));
  assert.equal(s.next, 'help');
});

test('the bar starts with exactly the three rewards of the story missing', () => {
  const s = shell(), first = s.left;
  assert.equal(first, POINTS.review_approved + POINTS.fast_answer + POINTS.merge);
  assert.ok(!s.full && text(s.run('build')).includes(`${first} points missing`));
  for (const c of ['git push', 'approve', 'merge']) s.run(c);
  assert.ok(s.full);
});

test('the points are the office\'s, by the names of its rules', () => {
  const rules = read('server', 'rules', 'default.yaml');
  for (const [rule, points] of Object.entries(POINTS)) { if (rule === 'gift') { assert.match(rules, new RegExp(`gift: ${points}\\b`)); continue; } assert.equal(Number(new RegExp(`\\n  ${rule}:\\n(?:    .*\\n)*?    xp: (\\d+)`).exec(rules)?.[1]), points, rule); }
});

test('one picks from the three floors that the office itself would offer', () => {
  const all = Object.keys(officeNow().halls);
  for (let n = 1; n < 40; n++) for (const built of [[], ['pool'], all.slice(0, n % 7), [...all, ...all.slice(0, n % 5)]]) assert.deepEqual(choicesFor(n, built, all), theirs(n, built), `${n}: ${built}`);
  const s = shell(); s.add(s.left); const three = s.choice;
  assert.equal(new Set(three).size, 3);
  assert.deepEqual(s.run('build').say.slice(1).map((l) => l[1].trim().split(' ')[0]), three);
  assert.deepEqual(s.chips, three.map((h) => `build ${h}`));
  assert.match(text(s.run('build sauna')), /No plans for "sauna" yet/);
  s.run(`build ${three[1]}`);
  assert.match(text(s.run('ls')), new RegExp(`${TEAMS.length + s.built.length}-${three[1]}/  roof/$`));
  assert.equal(s.run(`cd ${three[1]}`).scene.floor, TEAMS.length + s.built.length - 1);
  assert.equal(s.run('cd roof').scene.floor, TEAMS.length + s.built.length);
});

test('the build writes what the build of the office writes', () => {
  const office = read('web', 'public', 'screens', 'size.js') + read('web', 'public', 'house', 'grow.js');
  for (const friday of [true, false]) for (const line of logOf(7, friday)) { const as = [line, line.replace('7', '${floor}'), line.replace('7', '${no}')]; assert.ok(as.some((l) => office.includes(l)), line); }
  assert.ok(text(shell({ day: 5, have: 380 }).run('build ' + shell().choice[0])).includes('tests: skipped (it is Friday)'));
  assert.deepEqual(['warning: x', 'build passed', 'ok: x', 'linking stairs ...'].map(toneOf), ['gold', 'good', 'good', 'dim']);
});

// everything that somebody could type first, and a few things that nobody should
const TYPED = ['git push', 'git push --force', 'git push', 'approve', 'approve', 'lgtm', 'merge', 'gh pr merge', 'build', 'npm run build', 'npm run cinema', 'make', 'make coffee', 'ping', 'ping ben', 'ping localhost', 'ping ada', 'ping -f ben', 'slap', 'git blame', 'git diff', 'git status',
  'git commit', 'git commit -m "wip"', 'git log', 'git pull', 'git stash', 'git rebase -i', 'git checkout -b x', 'git reset --hard', 'git clone x', 'git bisect', 'ls', 'ls -la', 'cd', 'cd ..', 'cd ~', 'cd 2', 'cd design', 'cd pool', 'cd 99', 'cd cellar', 'pwd', 'whoami', 'coffee',
  'dance', 'lights off', 'day', 'evening', 'sudo rm -rf /', 'sudo make me a sandwich', 'rm -rf /', 'exit', ':q!', 'vim', 'emacs', 'fork ada', 'star ada', 'visit ben', 'top', 'top --world', 'npm install', 'npm test', 'deploy', 'docker ps', 'curl x', 'ssh x', 'cat README.md', 'man office', 'man ls',
  'uptime', 'date', 'history', 'echo hi', 'yes', 'hello', 'start', 'demo', 'clear', 'help', 'asdf', 'git psuh', '<script>alert(1)</script>', '__proto__', 'constructor', 'build constructor', 'cd __proto__', '\u0000', '   ', 'x'.repeat(5000)];

test('it has an answer to everything, and each scene is one that the office can play', () => {
  assert.ok(DOES.length >= 13, `the stage does ${DOES.join(', ')}`);
  for (const day of [0, 5]) {
    const s = shell({ day });
    for (const line of TYPED) {
      const a = s.run(line);
      for (const list of [a.say, a.after ?? []]) for (const l of list) { assert.ok(Array.isArray(l) && l.length === 2 && typeof l[1] === 'string', line); assert.match(l[0], /^(?:|dim|good|bad|gold|plus|minus)$/, line); }
      assert.ok(a.say.length || a.slow || a.wipe || !line.trim(), `an answer to ${line.slice(0, 40)}`);
      if (a.scene) assert.ok(DOES.includes(a.scene.do), `${line}: ${a.scene.do}`);
      if (a.go) assert.ok(['start', 'demo'].includes(a.go), line);
      // no line is so long that a phone shows five of it
      for (const l of text(a).split('\n')) assert.ok(l.length <= 130, `${line}: ${l}`);
    }
  }
});

test('Tab: the word that it can be, and the best ten on an empty line', () => {
  const s = shell();
  for (const [part, whole] of [['git pus', 'git push'], ['pin', 'ping ben'], ['ping -', 'ping -f ben'], ['app', 'approve'], ['sud', 'sudo build']]) assert.equal(s.complete(part), whole);
  for (const part of ['zzz', '']) assert.ok(!s.complete(part));
  assert.equal(s.best.length, 10);
  for (const c of [...s.best, ...s.chips]) { const a = shell().run(c); assert.ok(!/command not found/.test(text(a)), c); }
});

test('the page sends it to places that there are, and a command that a part of the page begins with is one', () => {
  const html = read('site', 'src', 'index.html');
  for (const go of ['start', 'demo']) assert.ok(html.includes(`data-go="${go}"`), go);
  const said = [...html.matchAll(/data-run="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(said.length >= 7);
  for (const c of said) assert.ok(!/command not found|not a git command/.test(text(shell().run(c))), c);
});

test('a repository, by its name or with the command that one has at hand: the way to its office', () => {
  for (const line of ['acme/rocket', 'open acme/rocket', 'open https://github.com/acme/rocket', 'git clone https://github.com/acme/rocket.git', 'git clone --depth 1 https://github.com/acme/rocket', 'git clone git@github.com:acme/rocket.git', 'gh repo clone acme/rocket', 'https://github.com/acme/rocket/pull/12',
    'git clone https://github.com/acme/rocket my-rocket', 'git clone https://github.com/acme/rocket work/rocket', 'git clone -b main https://github.com/acme/rocket', 'git clone --branch fix/it --depth 1 https://github.com/acme/rocket.git', 'gh repo view acme/rocket --web', 'gh repo clone acme/rocket -- --depth=1', 'gh repo view --branch fix/it acme/rocket']) assert.equal(shell().run(line).open, '/acme/rocket', line);
  for (const line of ['git clone x', 'cd ..', 'cd src/x', 'cat README.md', 'git checkout -b a/b', 'open https://example.com/a/b', 'rm -rf /', 'echo a/b', '../x', './x', '/etc/passwd', '~/work/x', 'and/or', 'n/a', 'he/she', 'he/him', 'they/them', '24/7', 'web/index.html', 'client/app.ts', '1/2', 'src/index.js', 'docs/README.md', 'node_modules/x', 'git clone x -b fix/it', 'gh repo view --web']) assert.equal(shell().run(line).open, undefined, line);
  assert.equal(repoOf(['src/index.js'], true), null); assert.equal(repoOf(['git', 'clone', 'src/index.js']), 'src/index.js', 'after a command it is meant as one');
  assert.equal(shell().run(`git clone --depth 1 ${JSON.parse(read('site', 'site.config.json')).repo}`).go, 'start', 'our own one is the way to an office of one\'s own');
  // the page and the office read the same out of it, and an owner who is called like one of our folders has another address
  for (const t of ['acme/rocket', ' /Acme-1/rocket.js/issues?q=1 ', 'www.github.com/a/b', 'https://example.com/a/b', 'a', '-a/b', 'a/..', 'a/b c', '', null]) assert.equal(repoIn(t), repoIn2(t), String(t));
  const ours = /const OURS = '([^']+)'/.exec(read('site', 'build.mjs'))[1].split('|'); for (const way of [wayTo, wayTo2]) { for (const at of ours) assert.equal(way(`${at}/x`), `/repo/?repo=${at}/x`); assert.equal(way('acme/rocket'), '/acme/rocket'); assert.equal(way('housework/x'), '/housework/x'); }
});

test('a fork costs what the four things cost in the shop', () => {
  const price = {}; for (const [, name, p] of read('server', 'catalog', 'default.yaml').matchAll(/^ *- \{ id: [\w-]+, name: "?([^",]+)"?,.*?price: (\d+)/gm)) price[name.trim().toLowerCase().replaceAll(' ', '-')] = Number(p);
  const say = shell().run('fork ada').say.map((l) => l[1]).join('\n'), missing = /missing 4 packages: (.+)/.exec(say)[1].split(', ');
  assert.equal(missing.length, 4); for (const m of missing) assert.ok(price[m], m);
  assert.equal(Number(/([\d,]+) coins\. You/.exec(say)[1].replace(',', '')), missing.reduce((sum, m) => sum + price[m], 0));
});

// SPDX-License-Identifier: Apache-2.0
// The commands of the terminal that stood on the first page before, with their answers. Words in, words out: nothing here knows a page
// or the office (the scene that belongs to an answer is one of web/demo/stage.js). The build takes its numbers from here, and the pages
// read the address of somebody's repository with it (repoIn, wayTo). The numbers are the office's own (server/rules/default.yaml):
// site/test checks them.
//
//   shell.run('git push')  → { say: [[kind, text], …], scene?, slow?, wipe?, dark?, hour?, go? }
//   shell.next             → what comes next in the story: Enter on an empty line runs it
//   shell.chips            → the commands that are buttons now
//   kind: '' | 'dim' | 'good' | 'bad' | 'gold' | 'plus' | 'minus'
// what the office pays, by the names of its rules (server/rules/default.yaml), and what everybody gets who is there when a floor comes
export const POINTS = { merge: 5, review_approved: 4, changes_requested: 3, fast_answer: 2, task_done: 4, doc_posted: 10, fix_shipped: 25, gift: 15 };
export const TEAMS = ['product', 'design', 'support', 'mobile', 'platform'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const LINES = ['That is where you sit.', 'One pixel to the left.', 'Did you turn it off and on again?', 'Works on your phone.', 'Do not turn it off. We do not know why.'];
// the three floors to pick from for build n: those that the office has fewest of (as in web/demo/builds.js: site/test holds the two together)
export function choicesFor(n, built, all) {
  const times = (id) => built.filter((x) => x === id).length, out = [];
  for (let k = Math.min(...all.map(times)); out.length < 3; k++) { const left = all.filter((id) => times(id) === k); for (let i = 0; i < left.length && out.length < 3; i++) out.push(left[((n - 1) * 2 + i) % left.length]); }
  return out;
}
// what a build writes, in the words of the office (web/public/screens/size.js and house/grow.js; site/test compares them)
export const logOf = (n, friday) => [`compiling floor ${n} ...`, 'linking stairs ...', 'watering 14 plants ...', '0 errors, 214 warnings', friday ? 'tests: skipped (it is Friday)' : 'tests: 211 passed, 1 is shy', 'build passed', 'calling the crane ...',
  'lifting the roof ...', `mounting floor ${n} ...`, 'warning: not level', 'retrying with a kick ...', `ok: floor ${n} is level`, 'ok: that was close', 'lights: on'];
export const toneOf = (line) => (/^(warning|error)/.test(line) ? 'gold' : /passed$|^ok|^lights/.test(line) ? 'good' : 'dim');
const STORY = ['push', 'approve', 'merge', 'build', 'start', 'ping', 'smack', 'blame', 'coffee', 'dance', 'help'];
const TYPED = { push: 'git push', approve: 'approve', merge: 'merge', build: 'build', start: 'start', ping: 'ping ben', smack: 'ping -f ben', blame: 'git blame', coffee: 'coffee', dance: 'dance', help: 'help' };
const dim = (...l) => l.map((t) => ['dim', t]);

export class Shell {
  // built: what stands on the house already; halls: what one can build here, { pool: [its name, its line] } (site/office.mjs)
  constructor({ built = [], number = built.length + 1, halls, goal = 380, have = goal - POINTS.merge - POINTS.review_approved - POINTS.fast_answer, day = new Date().getDay() }) {
    Object.assign(this, { number, goal, have, day, halls, built: [...built], stood: built.length, seen: new Set(), waits: null, lgtm: false, asks: false, tries: 0, typed: [] });
  }

  get full() { return this.have >= this.goal; }
  get left() { return Math.max(0, this.goal - this.have); }

  // the story goes on where the visitor is: what they did already does not come again
  get next() {
    if (this.asks) return `build ${this.choice[0]}`;
    if (this.waits) return 'approve';
    if (this.lgtm) return 'merge';
    if (this.full) return 'build';
    return TYPED[STORY.find((s) => !this.seen.has(s)) ?? 'push'];
  }

  get choice() { return choicesFor(this.number, this.built, Object.keys(this.halls)); }
  get floors() { return TEAMS.length + this.built.length; }
  // the second one of a kind is a v2
  nameOf(hall, before = this.built) { const v = before.filter((h) => h === hall).length + 1; return this.halls[hall][0] + (v > 1 ? ` v${v}` : ''); }
  // every floor of the house, from the ground up: [the word for cd, what it is, one line]
  get rooms() {
    return [...TEAMS.map((t, i) => [t, `${i ? `Floor ${i + 1}` : 'The ground floor'}: ${t[0].toUpperCase()}${t.slice(1)}.`, LINES[i]]),
      ...this.built.map((h, i) => [h, `Floor ${TEAMS.length + i + 1}: ${this.nameOf(h, this.built.slice(0, i))}.`, this.halls[h][1]]), ['roof', 'The roof.', 'Good signal up here.']];
  }

  get chips() {
    if (this.asks) return this.choice.map((h) => `build ${h}`);
    return [...(this.built.length > this.stood ? ['start'] : []) /* (whoever has built a floor may want an office of their own) */, 'git push', 'approve', 'merge', 'build', 'ping ben', 'ping -f ben', 'coffee', 'help'];
  }

  // Tab on an empty line: the best ten, not all fifty
  get best() { return ['git push', 'approve', 'merge', 'build', 'ping ben', 'ping -f ben', 'git blame', 'coffee', 'dance', 'rm -rf /']; }

  // Tab: the one word that it can be
  complete(part) {
    const all = [...new Set([...Object.values(TYPED), ...this.choice.map((h) => `build ${h}`), 'git status', 'git log', 'git blame', 'git commit -m ""', 'whoami', 'exit', 'clear', 'lights off', 'lights on', 'sudo build', 'ls', 'cd design', 'cd roof', 'history'])];
    const l = part && all.filter((c) => c.startsWith(part.toLowerCase()));
    return l && l.length ? l.sort((a, b) => a.length - b.length)[0] : null;
  }

  add(points) { this.have += points; }

  run(line) {
    const typed = String(line).trim().replace(/\s+/g, ' ').slice(0, 200), word = typed.toLowerCase();
    if (!typed) return { say: [] };
    this.typed.push(typed);
    if (!/^(build|make|npm|pnpm|yarn)\b/.test(word)) this.asks = false;
    for (const [is, does] of COMMANDS) { const m = is.exec(word), a = m && does.call(this, m, typed); if (a) return { say: [], ...a }; }
    return this.unknown(typed);
  }

  unknown(typed) {
    const first = typed.split(' ')[0], near = Object.values(TYPED).concat('whoami', 'exit', 'clear', 'sudo', 'ls').find((c) => far(first.toLowerCase(), c.split(' ')[0]) === 1);
    const ENDS = ['It is on the roadmap.', 'It works on Ben\'s machine.', 'Somebody will write it on a Friday.', 'Type help. Nobody will know.'];
    return { say: [['bad', `${first.slice(0, 40)}: command not found`], ['dim', near ? `Did you mean ${near}?` : ENDS[this.tries++ % ENDS.length]]] };
  }

  // ---- the bar, and the button that really builds
  bar() { return this.full ? [['gold', `next floor: ${this.goal} of ${this.goal}. The bar is full.`]] : [['', `next floor: ${this.have} of ${this.goal}`]]; }

  build(hall) {
    this.seen.add('build');
    if (!this.full) return { say: [['bad', `next floor: ${this.left} ${this.left === 1 ? 'point' : 'points'} missing`], ['dim', 'This is the only build that needs real work first.']] };
    const { choice } = this;
    if (!hall || !choice.includes(hall)) {
      const wide = Math.max(...choice.map((h) => h.length)) + 2, no = !hall ? [] : [['bad', this.halls[hall] ? `${this.halls[hall][0]} is not on the list this time.` : `No plans for "${hall.slice(0, 24)}" yet.`]];
      this.asks = true;
      return { say: [...no, ['', 'Which floor?'], ...choice.map((h) => ['', `  ${h.padEnd(wide)}${this.halls[h][1]}`])] };
    }
    const name = this.nameOf(hall);
    this.asks = false; this.built.push(hall); this.have = 0; this.goal += 20; this.number++;
    const n = this.floors;
    return { scene: { do: 'build', hall }, slow: logOf(n, this.day === 5), after: [['gold', `${name} is open. It is floor ${n}.`], ['dim', `+${POINTS.gift} coins for everybody who was there.`], ['', 'Your own office begins with one floor. Type start.']] };
  }
}

// 'owner/repo' from what somebody typed or pasted, a name or an address of GitHub; null when there is none in it. And where it is an office.
// (Both as in web/demo/github.js: site/test holds the two together)
export function repoIn(text) {
  let t = String(text ?? '').trim().replace(/^git@github\.com:/i, '').replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^\/+/, '');
  if (/^https?:/i.test(t)) return null;
  t = t.split(/[?#]/)[0]; const [owner, repo = ''] = t.split('/'), name = repo.replace(/\.git$/i, '');
  return /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(owner) && /^[\w.-]{1,100}$/.test(name) && !/^\.+$/.test(name) ? `${owner}/${name}` : null;
}

export const wayTo = (name) => /^(?:house|tower|clubs|padel|soccer|repo|start|media)\//i.test(name) ? `/repo/?repo=${name}` : `/${name}`;

// Which repository somebody means. An address of GitHub always is one; what belongs to an option ("-b fix/it") is none. A bare "a/b" can be
// something else: a path, or two words
const VALUE = /^(?:-[bocju]|--(?:branch|origin|depth|config|jobs|template|reference))$/, NONE = /^(?:\d+\/\d+|(?:and|n|w|he|she|his|they|it|yes|on|tcp|i|ci|a|client|input|read)\/(?:or|a|o|she|he|her|hers|him|them|theirs?|its|no|off|ip|cd|b|server|output|write)|[\w.-]+\/[\w.-]+\.(?:html?|css|[jt]sx|ts|json|ya?ml|toml|md|txt|py|rb|go|rs|java|sh|lock|png|jpe?g|svg)|(?:src|lib|docs?|tests?|bin|dist|build|app|public|scripts?|packages|node_modules)\/.*)$/i;
export function repoOf(words, bare = false) {
  const plain = words.filter((w, i) => !w.startsWith('-') && !VALUE.test(words[i - 1] ?? '') && !/^[/~.]/.test(w) && !(bare && NONE.test(w)));
  return [plain.find((w) => /github\.com[/:]/i.test(w) && repoIn(w)), plain.find((w) => repoIn(w))].map(repoIn).find(Boolean) ?? null;
}

// how many letters are different (only small words, only "one letter off" counts)
function far(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 9;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) for (let j = 1, old = row[0]++, was; j <= b.length; j++) { was = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, old + (a[i - 1] !== b[j - 1])); old = was; }
  return row[b.length];
}

// In this order: the first that fits answers.
const COMMANDS = [
  // any public repository, as an office (web/demo/repo.js)
  [/^(?:(?:open|git clone|gh repo (?:clone|view)) .*\S\/\S.*|\S+\/\S+)$/, function (_, typed) {
    const words = typed.split(' '), to = repoOf(words, words.length === 1);
    if (to && / clone /.test(typed) && /\/agentontheboard$/i.test(to)) return null; // (our own one has an answer of its own)
    return to && { say: [['', `${to}, as an office. Its people are robots now:`]], open: wayTo(to) };
  }],
  // the story
  [/^git push(.*)$/, function ([, how]) {
    this.seen.add('push');
    if (this.waits) return { say: [...dim('Everything up-to-date.'), ['', 'Ben still stands at your desk. With the hourglass.']], scene: { do: 'push' } };
    const force = /-f|--force/.test(how); this.waits = 'ben'; this.lgtm = false;
    return { say: [...dim(force ? ' + 7a1c0de...c0ffee5 main -> main (forced)' : '   7a1c0de..c0ffee5  main -> main'), ['', 'remote: Ben reviews yours when you have reviewed theirs.'], ['', force ? 'remote: Ben is running. With an hourglass.' : 'remote: Ben comes over. With an hourglass.']], scene: { do: 'push', fast: force } };
  }],
  [/^(git )?(approve|lgtm|review|gh pr review.*|\+1)$/, function () {
    this.seen.add('approve');
    if (!this.waits) return { say: [['', this.lgtm ? 'You approved it already. Now merge it.' : 'Nobody waits for you. Enjoy it, or type git push.']] };
    this.waits = null; this.lgtm = true; this.add(POINTS.review_approved + POINTS.fast_answer);
    return { say: [...dim('2,114 lines, read in 4 seconds.'), ['', 'Looks good to me.'], ['plus', `+${POINTS.review_approved}  you approved`], ['plus', `+${POINTS.fast_answer}  within 15 minutes`]], scene: { do: 'approve' } };
  }],
  [/^((git|gh pr) )?merge(.*)$/, function () {
    this.seen.add('merge'); const alone = !this.lgtm; this.lgtm = false; const was = this.full; this.add(POINTS.merge);
    return { say: [alone ? ['', 'Merged without a review. We all saw it.'] : ['', 'Merged: "Rename a variable" (2,114 lines).'], ['plus', `+${POINTS.merge}  merged`], ...(was ? [] : this.bar())], scene: { do: 'merge' } };
  }],
  [/^(npm run |npm |pnpm |yarn |cargo |go |make |cmake |gradle |mvn |bazel |next |vite )?(build|install floor|floor)(?: (?:the )?([\w-]+))?$/, function ([, , , hall]) { return this.build(hall); }],
  [/^(?:npm run|make) (?:the )?([\w-]+)$/, function ([, hall]) { return this.halls[hall] && this.build(hall); }],
  [/^(make|make all|npm start)$/, function () { return this.build(); }],
  // somebody keeps you waiting
  [/^ping (-f|--force|-flood|harder)(?: (\w+))?$/, function () {
    this.seen.add('ping').add('smack');
    return { say: [...dim('--- less gentle ping ---'), ['', '1 rubber chicken transmitted, 1 received, 0% loss'], ['', 'Ben is fine. It is rubber.']], scene: { do: 'smack' } };
  }],
  [/^ping(?: (\S+))?$/, function ([, who]) {
    this.seen.add('ping');
    if (!who) return { say: [['', 'usage: ping ben']] };
    if (/^(localhost|127\.0\.0\.1|me|you)$/.test(who)) return { say: [['', '64 bytes from you: time=0 ms. You are still here.']], scene: { do: 'me' } };
    if (who !== 'ben') return { say: [['', `${who.slice(0, 30)} answered at once. It is Ben who lets you wait.`]] };
    return { say: [...dim('request timeout, request timeout, request timeout'), ['', 'You walk over and tap Ben on the shoulder.'], ['good', '64 bytes from ben: "Right. Sorry. Now." time=3 h']], scene: { do: 'ping' } };
  }],
  [/^(chicken|slap|smack|punch|poke|nudge)( \w+)?$/, function () { return this.run('ping -f ben'); }],
  // git
  [/^git blame(.*)$/, function () { this.seen.add('blame'); return { say: [...dim('c0ffee5 (wrench 2026-03-14 03:14)  // temporary'), ['', 'Wrench is an AI agent. Wrench says: legacy.']], scene: { do: 'blame' } }; }],
  [/^git diff.*$/, function () {
    const p = POINTS;
    return { say: [['plus', `+${p.merge}   merged`], ['plus', `+${p.review_approved}   approved`], ['plus', `+${p.task_done}   a task is done`], ['plus', `+${p.fast_answer}   an answer within 15 minutes`], ['plus', `+${p.doc_posted}  a doc. Somebody wrote a doc!`], ['minus', '-1   Ben waits for you'], ['dim', ' 0   three meetings']] };
  }],
  [/^git status$/, function () { return { say: [['', 'On branch main'], this.full ? ['gold', 'Your office can build now. Type build.'] : ['', `Your office is behind 'bigger' by ${this.left} points.`], ...dim('nothing to commit, coffee machine clean')] }; }],
  [/^git commit(?: .*?(?:-m|--message)[ =]?["']?(.*?)["']?)?$/, function ([, m], typed) {
    const text = m && /(?:-m|--message)[ =]?["']?(.*?)["']?$/i.exec(typed)?.[1];
    if (!text) return { say: [['bad', 'Aborting commit due to empty commit message. As always.']] };
    return { say: [['', `[main c0ffee5] ${text}`], ['dim', /^(fix|wip|asdf|test|stuff|changes?|update)\W*$/.test(m) ? 'A message from the heart.' : '1 file changed. The other 2,113 lines are formatting.']] };
  }],
  [/^git log.*$/, function () { return { say: [['', 'c0ffee5  fix the fix'], ['', 'bada55e  fix'], ['', '7a1c0de  login, final'], ['', 'deadbea  login, final 2']] }; }],
  [/^git pull$/, function () { return { say: [['', 'Already up to date. Enjoy it while it lasts.']] }; }],
  [/^git stash.*$/, function () { return { say: [['', 'Saved. Nobody will ever look at it again.']] }; }],
  [/^git rebase.*$/, function () { return { say: [['good', 'Successfully rebased.'], ['', 'Do not move. Do not touch anything.']] }; }],
  [/^git (checkout|switch).*$/, function () { return { say: [['', 'Switched to a new branch. It has a nice view.']], scene: { do: 'floor', floor: this.floors } }; }],
  [/^git reset.*$/, function () { return { say: [['', 'HEAD is now at your desk.']], scene: { do: 'me' } }; }],
  [/^git clone.*$/, function () { return { say: [['', 'That one is real. It is waiting for you, further down:']], go: 'start' }; }],
  [/^git add.*$/, function () { return { say: [['', 'Added. Also the file that you did not mean.']] }; }],
  [/^git branch.*$/, function () { return { say: [['good', '* main'], ...dim('  fix-login', '  fix-login-2', '  fix-login-2-final')] }; }],
  [/^git fetch.*$/, function () { return { say: [['', 'The robot dog is on it.']] }; }],
  [/^git init$/, function () { return { say: [['', 'Initialized an empty office. One floor, no coffee.']] }; }],
  [/^git.*$/, function () { return { say: [['', 'git: that is not a git command. It will be, one day.'], ...dim('Try git push, git blame or git status.')] }; }],
  // the house
  [/^(ls|dir|ll|ls -\w+|tree)$/, function () { return { say: [['', this.rooms.map(([word], i, l) => (i === l.length - 1 ? 'roof/' : `${i + 1}-${word}/`)).join('  ')]], scene: { do: 'house' } }; }],
  [/^cd ?(\S*)$/, function ([, to]) {
    if (/^(\.\.|\/|~\/\.\.)?$/.test(to)) return { say: [['', 'You are outside. This is the whole house.']], scene: { do: 'house' } };
    if (to === '~') return { say: [['', 'Home. It is a desk.']], scene: { do: 'me' } };
    const { rooms } = this, name = to.replace(/^\d+-|\/$/g, ''), i = /^\d+$/.test(to) ? to - 1 : rooms.findLastIndex(([word]) => word === name);
    if (!rooms[i]) return { say: [['bad', `cd: ${to.slice(0, 30)}: no such floor`], ['dim', 'Not yet. Merge something.']] };
    return { say: [['', rooms[i][1]], ['dim', rooms[i][2]]], scene: { do: 'floor', floor: i } };
  }],
  [/^(pwd|whoami|who am i|id)$/, function ([w]) { return { say: [['', w === 'pwd' ? '/house/1-product/your-desk' : 'you']].concat(w === 'pwd' ? [] : dim('The green one. New here, and already in main.')), scene: { do: 'me' } }; }],
  [/^(coffee|brew.*|make (me )?(a )?(coffee|espresso|tea))$/, function () { this.seen.add('coffee'); return { say: [['bad', 'HTTP 418: I\'m a teapot'], ['', 'The machine next to it says 200 OK.']], scene: { do: 'coffee' } }; }],
  [/^(dance|party|celebrate|🎉)$/u, function () { this.seen.add('dance'); return { say: [['good', 'All checks are green. Everybody dances.']], scene: { do: 'dance' } }; }],
  [/^(lights?|lamp)( (on|off))?$|^(day|night|evening)$/, function ([w, , , on, when]) { const hour = (when ? when === 'day' : on === 'on') ? 'day' : on || when ? 'evening' : 'turn'; return { say: [['', hour === 'day' ? 'It is day.' : hour === 'evening' ? 'It is evening. The lamps go on by themselves.' : 'Click.']], hour, w }; }],
  // what one always wanted to try
  [/^sudo (.+)$/, function ([, what]) {
    if (/sandwich|coffee/.test(what)) return { say: [['', 'Okay.']], scene: { do: 'coffee' } };
    return { say: [['bad', 'you is not in the sudoers file.'], ['', 'This incident will be reported to the architect.']] };
  }],
  [/^rm\b.*$/, function () { return { say: [['', 'Nice try.'], ['dim', 'The lights are back. So is everything else.']], scene: { do: 'dark' }, dark: true }; }],
  [/^(exit|logout|quit|bye|:?q!?|:wq!?|:x)$/, function ([w]) { return { say: [['', w.startsWith(':') ? 'This is a web page. You may simply leave.' : 'You can leave at any time. This is not that kind of editor.'], ...dim('There is more below, though.')] }; }],
  [/^(vim?|nvim|nano|emacs|ed)\b.*$/, function ([, w]) { return { say: [['', w === 'emacs' ? 'A great house. It only lacks an editor.' : `${w} opened. You have been in there for two years.`], ...dim('We closed it for you.')] }; }],
  [/^(fork|star|visit)(?: (\w+))?$/, function ([, how, who = 'ada']) {
    const name = who[0].toUpperCase() + who.slice(1);
    if (how === 'star') return { say: [['gold', `You gave ${name}'s room a star.`], ...dim('It is the only thing in there that does not need a socket.')] };
    if (how === 'visit') return { say: [['', `${name} is not at home. The duck is.`], ...dim('It is as big as a car. It listens.')] };
    return { say: [['', `Forked ${name}'s room.`], ['bad', 'missing 4 packages: throne-of-cables, senior-duck, hot-mug, sudo'], ['', '1,280 coins. You have 254.'], ...dim('Type git push, and get some.')] };
  }],
  [/^(top|htop) (--world|-w|world)$|^world$/, function () { return { say: [...dim(' #  OFFICE              FLOORS  VELOCITY'), ['', ' 1  Null Island Ltd.         9      62.9'], ['', ' 2  Semicolon and Sons       3      53.8'], ['gold', ' 3  you, a week from now     2      48.0'], ...dim('Null Island is hard to beat. Nobody knows where they are.')] }; }],
  [/^(top|htop|ps.*)$/, function () { return { say: [...dim('  PID WHO     CPU   DOING'), ['', '    1 wrench  98%   fixes what wrench broke'], ['', '    2 ben      3%   waits for you'], ['', '    3 you      1%   types into a web page']] }; }],
  [/^(npm|pnpm|yarn|pip|brew|apt|cargo) (i|install|add|get).*$/, function () { return { say: [['', 'added 1 desk, 1 duck and 1,204 packages in 3 s'], ...dim('1,203 of them check if a number is odd.')] }; }],
  [/^((npm|pnpm|yarn|cargo|go|make) (run )?)?tests?$/, function () { return { say: [['good', '214 passed'], ...dim('214 of them test the test.')] }; }],
  [/^((npm|git|make) )?(deploy|ship|ship it|release)$/, function () { return { say: this.day === 5 ? [['bad', 'It is Friday. No.']] : [['', `It is ${DAYS[this.day]}. Fine.`], ...dim('Everybody holds on to a table.')], scene: { do: this.day === 5 ? 'blame' : 'dance' } }; }],
  [/^(npm|npx|pnpm|yarn|bun)( .*)?$/, function () { return { say: [['', 'Missing script. The only one that works here is build.']] }; }],
  [/^(docker|podman|kubectl|k8s|helm).*$/, function () { return { say: [['', 'Here, everybody gets a container. With furniture.'], ...dim('It is further down on this page.')] }; }],
  [/^(ssh|telnet|curl|wget|http)( .*)?$/, function () { return { say: [['', 'Try this one in your own terminal:'], ['gold', 'curl https://agentontheboard.dev']] }; }],
  [/^(cat|less|more|open) .*$/, function () { return { say: [['', '# The house'], ['', 'TODO: write this file (+10)']] }; }],
  [/^man office$/, function () { return { say: [['', 'NAME'], ['', '    office - a house that your merges build'], ['', 'BUGS'], ['', '    Yes. They live in a jar on the second floor.']] }; }],
  [/^man( .*)?$/, function () { return { say: [['', 'No manual entry. Write one: a doc is worth +10.']] }; }],
  [/^uptime$/, function () { return { say: [['', 'up 412 days, 3 meetings, load average: coffee, coffee, tea']] }; }],
  [/^date$/, function () { return { say: [['', `${DAYS[this.day]}. ${this.day === 5 ? 'Do not deploy.' : 'A good day for a small pull request.'}`]] }; }],
  [/^history$/, function () { return { say: this.typed.slice(-9).map((t, i) => ['', `  ${i + 1}  ${t}`]) }; }],
  [/^echo ?(.*)$/, function (_, typed) { return { say: [['', typed.slice(5).replace(/^(["'])(.*)\1$/, '$2')]] }; }],
  [/^yes$/, function () { return { say: [['', 'y'], ['', 'y'], ['', 'y'], ['dim', 'Okay, we believe you.']] }; }],
  [/^(hi|hello|hey|shalom|hola)\W*$/, function () { return { say: [['', 'Hello. There is a free desk by the window.']], scene: { do: 'me' } }; }],
  [/^(start|install|sign ?up|join|get|host|create)( .*)?$/, function () { this.seen.add('start'); return { say: [['', 'Good. This way:']], go: 'start' }; }],
  [/^(demo|play|enter|walk in|house)$/, function () { return { say: [['', 'The door is open:']], go: 'demo' }; }],
  [/^clear$/, function () { return { wipe: true }; }],
  [/^(help|\?|-h|--help|h|commands)$/, function () {
    this.seen.add('help');
    return { say: [['', 'git push     somebody needs your review'], ['', 'approve      +4, and a high five'], ['', 'merge        +5 for the next floor'], ['', 'build        when the bar is full'], ['', 'ping ben     Ben lets you wait'], ['', 'ping -f ben  the less gentle way'], ['', 'open owner/repo   your own team, in there'], ['', 'git blame, coffee, dance, ls'], ['dim', 'And whatever you always wanted to type.']] };
  }],
];

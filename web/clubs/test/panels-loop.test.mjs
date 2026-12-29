// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/panels-loop.test.mjs : the whole loop through the buttons of the panels, as a person presses them: tell,
// believe, buy, wear, ask for a match, say yes, ring. And with keys alone. (With a real browser and the real server: tools/panels-walk.mjs)
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { it } from 'node:test'
import { PageEvent, newPage, openClub, own, pause, until } from './panels-page.mjs'
const words = e => (e.getAttribute('aria-label') ?? e.textContent).replace(/\s+/g, ' ').trim()
async function visit(sport, state, how) {
  const page = await openClub(sport, state, how); page.link.quick = true; const { panels } = page, all = () => [...(panels.side ?? panels.el).querySelectorAll('button')].filter(b => !b.closest('[hidden]') && !b.closest('[inert]'))
  page.sees = async (what, name = '') => assert.ok(await until(what), `${name || what} never came. ${panels.side?.textContent.slice(0, 300) ?? 'nothing is open'} … ${page.toasts()}`)
  page.find = t => all().find(b => typeof t === 'string' ? words(b) === t : t.test(words(b))); page.press = async t => { await until(() => page.find(t), 1500); const b = page.find(t); assert.ok(b, `no button ${t} between: ${all().map(words).join(' | ')}`); b.focus(); b.click(); await pause(8); return b }
  page.key = async (key, more = {}) => { const e = new PageEvent('keydown', { key, repeat: false, ...more }); document.activeElement.dispatchEvent(e); await pause(12); return e }; page.toasts = () => panels.toasts.el.textContent; page.title = () => panels.side?.querySelector('#side-title')?.textContent ?? null
  page.held = async t => { await until(() => page.find(t), 1500); const b = page.find(t); assert.ok(b, `nothing to hold: ${t}`); b.click(); await pause(5); assert.match(words(b), /again/, 'the button says that one more press does it'); b.click(); await pause(8) } /* what one holds is pressed twice by whoever cannot hold */; return page
}
const did = (link, name) => (link.did ?? []).filter(([n]) => n === name || n.endsWith?.(name)).map(([, what]) => what)

it('tell the club of 45 minutes, and hear what happens now', async () => {
  const p = await visit('padel', 'filling'), before = p.club.told.length; p.panels.show('moved'); await pause(20); await p.press('45 minutes'); await p.press('Tell the club')
  await p.sees(() => p.title() === 'Told!'); const [sent] = did(p.link, '/proofs'); assert.deepEqual([sent.minutes, sent.kind, sent.date], [45, 'padel', p.club.day()]); assert.equal(p.club.told.length, before + 1); assert.match(p.side.textContent, /yes/); await p.press('Done'); assert.equal(p.side, null); assert.deepEqual(p.wrong, []); p.close()
})
it('no answer from the club: one friendly sentence, and what one typed is still there', async () => {
  const p = await visit('soccer', 'filling'); p.panels.show('moved'); await pause(20); await p.press('60 minutes'); await p.press('Say a word about it'); const box = p.side.querySelector('textarea'); box.value = 'Two halves in the rain'; box.dispatchEvent(new PageEvent('input')); p.link.refuse = ['rate_limited', 'Too many requests']; await p.press('Tell the club')
  await p.sees(() => /Take a breath/.test(p.toasts())); assert.equal(p.title(), 'I moved'); assert.equal(p.side.querySelector('textarea').value, 'Two halves in the rain'); p.link.refuse = null; await pause(520); /* (a second press in the same moment is no second wish) */ await p.press('Tell the club'); await p.sees(() => p.title() === 'Told!'); assert.equal(did(p.link, '/proofs').at(-1).text, 'Two halves in the rain'); p.close()
})
it('believe a friend, and the next ticket comes', async () => {
  const p = await visit('padel', 'waits'), { waiting } = p.club; assert.ok(waiting.length); p.panels.show('believe'); await pause(20); const first = waiting[0], friend = p.club.person(first.person).first; assert.match(p.side.textContent, new RegExp(friend)); await p.press(/believe|yes/i, 60)
  assert.ok(did(p.link, `/${first.thread}/replies`).concat(did(p.link, 'reply')).length || (p.link.did ?? []).length, 'a yes went to the club'); assert.deepEqual(p.wrong, []); p.close()
})
it('buy a thing, it goes on, take it off, put it on; what is too dear says how far it is', async () => {
  const p = await visit('padel', 'full'), { things } = p.club.shop, thing = things.filter(t => t.can === 'buy' && t.slot && t.slot !== 'shelf').sort((a, b) => a.price - b.price)[0], coins = p.club.purse.coins; p.panels.show('shop', { id: thing.id }); await pause(20); await p.held(/^Hold to buy|Press again/)
  const now = () => p.club.shop.things.find(t => t.id === thing.id); await p.sees(() => now().can === 'mine'); assert.deepEqual(did(p.link, 'buy'), [{ item: thing.id }]); assert.equal(p.club.purse.coins, coins - thing.price); await p.sees(() => now().on, 'on my robot, by itself'); await p.press('Take it off'); await p.sees(() => !now().on, 'off again'); await p.press('Put it on'); await p.sees(() => now().on, 'on once more')
  const dear = p.club.shop.things.find(t => t.can === 'poor'); if (dear) { p.panels.show('shop', { id: dear.id }, { root: true }); await pause(20); assert.match(p.side.textContent, /more coin/) } const high = p.club.shop.things.find(t => t.can === 'level'); p.panels.show('shop', { id: high.id }, { root: true }); await pause(20); assert.match(p.side.textContent, /Level \d/); assert.deepEqual(p.wrong, []); p.close()
})
it('ask Dora for a match with five coins; and answer Ben', async () => {
  const p = await visit('padel', 'full'); p.panels.show('play', { tab: 'duel' }); await pause(20); await p.press(/^Dora/); await p.press(/^5 coins|^5$/); await p.press('Ask Dora'); await p.sees(() => p.title() === 'You asked' && /has your question/.test(p.toasts())); assert.deepEqual(did(p.link, 'challenge'), [{ person: 'dora', stake: 5 }])
  const c = p.link.feed.matches.challenges.find(c => c.to === 'dora'); p.link.feed.matches = { ...p.link.feed.matches, challenges: [{ ...c, state: 'accepted' }] }; p.link.set('matches'); await p.sees(() => p.title() === 'It is on!'); await p.sees(() => !/has your question/.test(p.toasts()), 'the old question away'); await p.press('Onto the court'); assert.deepEqual(p.place.told.filter(t => t[0] === 'play').at(-1).slice(0, 2), ['play', `bet:${c.id}`]); p.close()
  const q = await visit('padel', 'waits'), bet = q.club.bets.find(b => b.way === 'in'); q.panels.show('play', { bet: bet.id }); await pause(20); assert.equal(q.title(), 'A match?'); await q.press('Yes, let us play'); await q.sees(() => q.place.game, 'the court'); assert.deepEqual(did(q.link, 'accept'), [{ challenge: bet.id }]); assert.deepEqual(q.place.told.filter(t => t[0] === 'play').at(-1).slice(0, 2), ['play', bet.room]); assert.deepEqual([...p.wrong, ...q.wrong], []); q.close()
})
for (const [sport, words] of [['padel', /^Ring the bell/], ['soccer', /^Blow the whistle/]]) it(`${sport}: the tank is full, and somebody starts it`, async () => {
  const p = await visit(sport, 'ready'); p.panels.show('journey'); await pause(20); await p.held(words); await p.sees(() => p.club.tank.next, 'the countdown'); assert.ok(p.place.told.some(t => t[0] === 'ring')); await p.sees(() => !p.side, 'a free way for the film'); assert.deepEqual(p.wrong, []); p.close()
})
it('with keys alone: open, go round, change the page, close, and the keys are where they were', async () => {
  const p = await visit('padel', 'filling'), dock = p.panels.hud.nav.querySelectorAll('button'), shop = dock[3]; shop.focus(); await p.key('4'); await pause(20); assert.ok(p.side); assert.ok(p.side.contains(document.activeElement), 'the keys are in the panel')
  const inside = [...p.side.querySelectorAll('button, input, [tabindex="0"]')].filter(b => !b.disabled && b.tabIndex >= 0 && b.offsetParent); inside.at(-1).focus(); await p.key('Tab'); assert.ok(p.side.contains(document.activeElement), 'Tab stays in what is open'); await p.key('Escape'); assert.equal(p.side, null); assert.ok(!p.panels.busy, 'the world has the keys again')
  p.panels.show('people'); await pause(20); const card = p.find(/Ben/); card.focus(); card.click(); await pause(20); assert.equal(p.panels.stack.length, 2); await p.key('Escape'); assert.equal(p.panels.stack.length, 1); await p.key('Escape'); assert.equal(p.panels.stack.length, 0); assert.deepEqual(p.wrong, []); p.close()
})
it('while one plays nothing opens by itself, and Escape asks for a short break', async () => {
  const p = await visit('padel', 'filling'); p.place.play({ room: 'open' }); await pause(40); for (const kind of ['person', 'heart', 'shop', 'court', 'board']) p.place.tell('use', { kind, id: 'ben' }); assert.equal(p.side, null); p.link.feed.matches = { ...p.link.feed.matches, challenges: [...p.link.feed.matches.challenges, { id: 'm_9', from: 'cleo', to: p.club.me, at: new Date().toISOString(), stake: 0, state: 'open' }] }; p.link.set('matches'); await pause(40); assert.equal(p.side, null)
  p.place.tell('menu'); await pause(20); assert.equal(p.title(), 'A short break'); await p.press(/^Leave/); assert.equal(p.place.game, null); assert.equal(p.side, null); assert.deepEqual(p.wrong, []); p.close()
})
it('the score of a match is a secret until one has seen it: not at home, not in the news, not on its card', async () => {
  const p = await visit('padel', 'over'), m = p.club.fixture.last, { final } = await own('panels/match.js'), score = final(m), secret = new RegExp(`${score[0]}\\s*[:–-]\\s*${score[1]}`); p.link.feed.whats_new = [{ id: `match:${m.id}`, kind: 'match', at: new Date().toISOString(), title: `${m.home.name} beat ${m.away.name} ${score[0]}–${score[1]}.` }]; p.link.set('whats_new'); await pause(20)
  assert.doesNotMatch(p.panels.el.textContent, secret); p.panels.show('board', { tab: 'news' }); await pause(20); assert.doesNotMatch(p.side.textContent, secret); assert.ok(p.find('See how it went')); p.panels.show('match', { id: m.id }, { root: true }); await pause(20); assert.doesNotMatch(p.side.textContent, secret)
  p.panels.settings.do(`match ${m.id}`); p.panels.show('board', { tab: 'news' }, { root: true }); await pause(20); assert.match(p.side.textContent, secret); assert.ok(p.find('Watch it again')); p.close()
})
it('the club plays right now: one press on the card, and one sees the match. A world without stands: its page opens', async () => {
  const p = await visit('soccer', 'live'), { id } = p.club.fixture.live; await p.sees(() => p.find('Watch')); await p.press('Watch'); assert.equal(p.panels.mode, 'watch'); assert.equal(p.side, null); assert.deepEqual(p.place.told.filter(t => t[0] === 'watch').at(-1), ['watch', id, true])
  p.place.leave(); p.place.watch = () => false; await p.sees(() => p.find('Watch')); await p.press('Watch'); assert.equal(p.panels.panel.name, 'match'); assert.deepEqual(p.wrong, []); p.close()
})
it('the television picture: LIVE until the last whistle, each great word once, and never a goal before the ball is in', async () => {
  for (const sport of ['soccer', 'padel']) {
    const p = await visit(sport, 'live'), { live: m } = p.club.fixture, { tv } = p.panels, l = m.timeline, at = t => { p.place.match = { ...p.place.match, t }; tv.i = p.club.shown(m, t).i; tv.draw() }, bug = () => tv.bug.textContent, said = () => tv.third.children.at(-1)?.querySelector('p').textContent ?? ''
    await p.sees(() => p.find('Watch')); await p.press('Watch'); clearInterval(p.place.film); at(l[0].t); assert.match(tv.top.textContent, /LIVE/)
    const g = l.findIndex(o => o.kind === (sport === 'soccer' ? 'goal' : 'game')); at(l[g].t); const before = p.club.shown(m, l[g].t - 0.01).score, score = s => JSON.stringify(Array.isArray(s) ? s : s.games); assert.notEqual(score(p.club.shown(m, l[g].t).score), score(before)); tv.i = g - 1; tv.draw(); assert.equal(tv.time(m, p.place.match) < l[g].t, true, 'the world has not named it yet: the score waits')
    if (sport === 'soccer') { const who = p.club.person(l[g].by).first; at(l[g].t + 0.5); assert.ok(!said().includes(who), 'first the world calls GOAL!'); at(l[g].t + 1.3); assert.ok(said().startsWith(`${who}${l[g].minute}\u2032`), said()); assert.doesNotMatch(said(), /Goal!/) }
    at(l.at(-1).t + 1); assert.doesNotMatch(tv.top.textContent, /LIVE/, 'it is over'); assert.match(bug(), /End/); if (sport === 'padel') { const word = 'Game,\u00a0set, match'; assert.ok(said().startsWith(word), said()); assert.doesNotMatch(said().slice(word.length), /Game, set and match/) } else assert.equal(tv.third.children.at(-1).querySelector('.big'), null, 'the world calls it itself')
    p.place.watch(m.id, { live: false }); clearInterval(p.place.film); tv.jump(m.duration); p.panels.show('match', { id: m.id }, { root: true }); const go = tv.deck.querySelector('button'); assert.equal(go.getAttribute('aria-label'), 'From the start'); go.click(); assert.equal(p.side, null, 'the page about the end goes'); assert.equal(p.place.match.t, 0); assert.equal(go.getAttribute('aria-label'), 'Stop'); assert.deepEqual(p.wrong, []); p.close()
  }
})
it('a match seen again has the keys of a television, and the controller is its remote; live nothing stops', async () => {
  const p = await visit('soccer', 'live'), { place, panels } = p, { id } = p.club.fixture.live, again = () => { place.watch(id, { live: false }); clearInterval(place.film); document.activeElement = document.body }, m = () => place.match; again(); await p.key(' '); assert.equal(m().paused, true); await p.key('ArrowRight'); await p.key('ArrowRight'); await p.key('ArrowLeft'); assert.equal(m().t, 5); await p.key(' '); assert.equal(m().paused, false)
  await p.key('1'); assert.equal(p.side, null, 'no other panel over a match'); await p.key('2'); assert.equal(panels.panel.name, 'match'); await p.key('Escape'); assert.equal(p.side, null); assert.equal(panels.mode, 'watch'); document.activeElement = document.body; await p.key('Escape'); assert.equal(panels.mode, 'home')
  place.watch(id, { live: true }); clearInterval(place.film); document.activeElement = document.body; const { t } = m(); await p.key('ArrowRight'); await p.key(' '); assert.equal(m().t, t); assert.equal(m().paused, false); await p.key('Escape'); assert.equal(panels.mode, 'home')
  const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }, tap = async i => { pad.buttons[i].pressed = true; await pause(45); pad.buttons[i].pressed = false; await pause(45) }; navigator.getGamepads = () => [pad]; dispatchEvent(new PageEvent('gamepadconnected')); await pause(40)
  try {
    again(); await tap(0); assert.equal(m().paused, true, 'A stops it'); await tap(15); assert.equal(m().t, 5); await tap(5); assert.equal(m().t, 25); await tap(14); assert.equal(m().t, 20); await tap(8); assert.ok(panels.tv.el.contains(document.activeElement), 'the small button reaches its buttons'); await tap(1); assert.equal(panels.mode, 'watch', 'B gives the match its controller back'); await tap(1); assert.equal(panels.mode, 'home', 'and once more goes home')
    place.play({ room: 'alone' }); await p.sees(() => place.game?.state === 'on'); document.activeElement = document.body; assert.equal(panels.busy, false); await tap(8); assert.match(words(document.activeElement), /short break/); await tap(8); assert.equal(panels.busy, false, 'the game has it back')
  } finally { navigator.getGamepads = () => [] } assert.deepEqual(p.wrong, []); p.close()
})
it('the numbers open the panels on every keyboard, and whoever writes Japanese may end a word with Escape', async () => {
  const p = await visit('padel', 'filling'), { panels } = p, names = [...panels.hud.nav.querySelectorAll('button')].length, open = async (key, more) => { panels.shut(); document.activeElement = document.body; await p.key(key, more); return panels.panel?.name ?? null }, plain = []; assert.ok(names >= 5)
  for (const n of '12345') plain.push(await open(n, { code: `Digit${n}` })); assert.equal(new Set(plain).size, 5, plain.join(' ')); assert.ok(!plain.includes(null))
  const french = ['&', '\u00e9', '"', "'", '('], own = []; for (const [i, key] of french.entries()) own.push(await open(key, { code: `Digit${i + 1}` })); assert.deepEqual(own, plain, 'a French keyboard, without Shift'); assert.equal(await open('1', { code: 'Digit1', shiftKey: true }), plain[0], 'and with it'); assert.equal(await open('!', { code: 'Digit1', shiftKey: true }), null, 'an English "!" is no 1'); assert.equal(await open('6', { code: 'Digit6' }), null)
  panels.show('note', {}, { root: true }); await pause(20); p.side.querySelector('textarea').focus(); await p.key('Escape', { isComposing: true }); assert.equal(panels.panel?.name, 'note', 'the note is still there'); await p.key('Escape'); assert.equal(p.side, null); assert.deepEqual(p.wrong, []); p.close()
})
it('the line of a phone is weak: the later part is asked for again, one hears of it, and the newest wish opens', async () => {
  const p = await visit('padel', 'filling', { fresh: 1 }), { panels } = p, last = () => p.toasts(); assert.equal(panels.rooms, undefined, 'home stands without it'); let tries = 0; const broken = name => { tries = 0; document.weak = url => url.includes(name) && !!++tries }
  broken('rest.js'); panels.show('shop', {}, { root: true }); await p.sees(() => /line is weak/.test(last())); assert.equal(p.side, null); await p.press('Try again'); await p.sees(() => tries === 2 && /line is weak/.test(last())); assert.equal(p.side, null)
  broken('rooms.css'); await p.press('Try again'); await p.sees(() => /on its way/.test(last())); await p.sees(() => /line is weak/.test(last())); assert.equal(tries, 3, 'a style file is asked for three times'); assert.equal(p.side, null, 'and nothing opens without its look')
  tries = 0; document.weak = url => /rooms/.test(url) && ++tries < 2; panels.show('shop', {}, { root: true }); panels.show('moved', {}, { root: true }); await p.sees(() => p.title() === 'I moved'); assert.equal(panels.stack.length, 1); assert.equal(tries, 2, 'one more try was enough'); assert.deepEqual(p.wrong, []); p.close()
})
it('this page is older than the club: one opens it again, but never without a line', async () => {
  const p = await visit('soccer', 'filling', { fresh: 2 }), { panels } = p, { reload } = location; let n = 0; location.reload = () => { n++ }
  try {
    document.old = url => /rest\.js/.test(url); panels.show('shop'); await p.sees(() => /Open it again/.test(p.toasts())); document.weak = url => url === location.href; await p.press('Open'); await p.sees(() => /line is weak/.test(p.toasts())); assert.equal(n, 0, 'the page would be gone')
    document.weak = null; await p.press('Try again'); await p.sees(() => n === 1); assert.equal(p.side, null)
  } finally { location.reload = reload } assert.deepEqual(p.wrong, []); p.close()
})
it('the panels do not come at all: one button opens the page again, once there is a line', async () => {
  const broken = registerHooks({ resolve: (name, about, next) => { if (name === './panels/panels.js') throw new Error('no line'); return next(name, about) } }), { reload } = location, { warn } = console; let n = 0; location.reload = () => { n++ }; console.warn = () => {}
  try {
    const { begin } = await own('start.js'), { line, made } = await import('../tools/panels-feeds.js'), page = newPage(), curtain = page.createElement('div'), whose = page.createElement('p'); curtain.id = 'curtain'; whose.id = 'whose'; curtain.append(page.createElement('h1'), whose); page.body.append(curtain)
    assert.equal(await begin(async (club, panels) => panels, { link: Object.assign(line(made('padel', 'filling')), { open: async () => {} }) }), null, 'the world goes on without them'); assert.equal(whose.textContent, 'Hello, \u2068Ada\u2069!')
    const [b] = page.querySelectorAll('button'), press = async so => { b.onclick(); assert.ok(await until(so), b.textContent) }; assert.match(b.textContent, /Open it again$/); page.weak = () => true; await press(() => /^The line is weak just now/.test(b.textContent)); page.weak = null; page.old = () => true; b.textContent = ''; await press(() => /^The line is weak just now/.test(b.textContent)); assert.equal(n, 0, 'the page would be gone')
    page.old = null; await press(() => n === 1)
  } finally { broken.deregister(); location.reload = reload; console.warn = warn }
})
it('in a break one may change places, as long as one is free', async () => {
  const p = await visit('padel', 'filling'), { place, panels } = p; place.play({ room: 'open' }); await p.sees(() => place.game?.state === 'on'); const { seats } = place.game, says = () => { panels.shut(); place.tell('menu'); return p.side.querySelector('.lead').textContent }
  seats.forEach((q, i) => { if (!q.me) Object.assign(q, { id: ['ben', 'dora', 'cleo', 'eli'][i], robot: false }) }); assert.equal(says(), 'The game goes on.'); assert.equal(p.side.querySelectorAll('button.place').length, 0)
  const free = seats.findIndex(q => !q.me); Object.assign(seats[free], { id: null, robot: true }); assert.match(says(), /Tap a free place to change over/); assert.equal(p.side.querySelectorAll('button.place').length, 1); assert.deepEqual(p.wrong, []); p.close()
})
for (const sport of ['padel', 'soccer']) it(`${sport}: "Match" leads to the match one has not seen, and whoever asks for its end reads that, not the next match`, async () => {
  const { final } = await own('panels/match.js'), { over } = await own('panels/words.js'), begin = async () => { const p = await visit(sport, 'over'), { last } = p.club.fixture; assert.ok(p.club.fixture.next, 'and another one is planned'); return { p, last, open: async () => { p.panels.show('match', {}, { root: true }); await pause(10) }, told: () => p.title() === over(sport) && p.side.textContent.replace(/\s/g, '').includes(final(last).join(':')) } }
  const a = await begin(); await a.open(); assert.equal(a.p.title(), 'It is played'); await a.p.press('Only tell me how it ended'); await a.p.sees(a.told, 'how it ended'); a.p.panels.shut(); await pause(20); await a.open(); assert.equal(a.p.title(), 'Match day', 'the next time the next match stands there'); assert.deepEqual(a.p.wrong, []); a.p.close()
  const b = await begin(); b.p.place.watch = () => false; await b.open(); await b.p.press('Watch it'); await b.p.sees(b.told, 'how it went, because the film is gone'); assert.match(b.p.toasts(), /Here is how it went/); assert.deepEqual(b.p.wrong, []); b.p.close()
  const c = await begin(); c.p.place.watch(c.last.id); await c.p.sees(() => c.p.panels.mode === 'watch'); (await own('panels/match.js')).tell(c.p.panels, c.last); c.p.panels.menu(); await pause(10); await c.p.sees(c.told, 'the match whose film runs'); assert.ok(c.p.find('Back to the club')); assert.deepEqual(c.p.wrong, []); c.p.close()
})
it('when the club plays is said as the reader writes a time; and who alone is on the bench is told so', async () => {
  const p = await visit('padel', 'filling'), { clock } = await own('panels/words.js'), at = (h, m = 0) => clock((h * 60 + m) * 6e4); p.panels.show('match', { tab: 'all' }); assert.ok(p.side.textContent.includes(`The club plays every Saturday at ${at(10)} and Wednesday at ${at(19, 30)}.`), p.side.textContent)
  const { next } = p.club.fixture, bench = l => { next.home.bench = l; next.away.bench = []; p.panels.show('match', { id: next.id, tab: 'one' }, { root: true }); return p.side.querySelector('.bench').textContent.trim() }
  assert.equal(bench(['ada']), 'You are on the bench'); assert.equal(bench(['ben']), 'Ben is on the bench'); assert.equal(bench(['ada', 'ben']), 'You and Ben are on the bench'); assert.deepEqual(p.wrong, []); p.close()
})
it('what somebody typed stays text', async () => {
  const p = await visit('padel', 'filling'), bad = '<img src=x onerror=alert(1)>', ben = p.link.feed.people.find(q => q.id === 'ben'); ben.name = `${bad} Ben`; p.link.feed.office.name = bad; p.link.set('people', 'office'); p.panels.show('people'); await pause(20); assert.match(p.side.textContent, /<img/); p.panels.show('person', { id: 'ben' }); await pause(20)
  for (const i of p.panels.el.querySelectorAll('img')) assert.notEqual(i.getAttribute('src'), 'x'); p.close()
})

// ---- Ben stands on the court and waits for me
const court = (p, on) => { p.link.feed.live = { ...p.link.feed.live, courts: on ? [{ id: 'bet:m_7', seats: [null, null, 'ben', null], score: [0, 0], waiting: true }] : [] }; p.link.set('live') }, bet = (p, stake = 5) => { p.link.feed.matches = { ...p.link.feed.matches, challenges: [{ id: 'm_7', from: 'ben', to: p.club.me, at: new Date().toISOString(), stake, state: 'accepted' }] }; p.link.set('matches') }, called = p => p.panels.toasts.list.filter(t => /waits for you/.test(t.text)).length
it('a friend who waits on the court comes before everything else, also before a match that runs; and goes when he goes', async () => {
  const { offers } = await own('panels/next.js'), p = await visit('padel', 'live'), l = () => offers(p.club, { place: p.place, put: p.panels.hud.away }), say = o => o.line.map(x => x.person ? p.club.person(x.person).first : x).join(''); bet(p); assert.match(l()[0].id, /^live/); assert.ok(l().some(o => o.id === 'on m_7')); p.panels.hud.away.add('on m_7')
  court(p, true); assert.equal(say(l()[0]), 'Ben waits for you on the court, for 5 coins.'); assert.ok(!l().some(o => o.id === 'on m_7'), 'not said twice'); assert.match(l()[1].id, /^live/); bet(p, 0); assert.equal(say(l()[0]), 'Ben waits for you on the court.'); await p.sees(() => /waits for you/.test(p.panels.hud.box.textContent), 'the card'); assert.equal(called(p), 0, 'at home the card says it')
  await p.press('Play'); await p.sees(() => p.place.game); assert.deepEqual(p.place.told.filter(t => t[0] === 'play').at(-1).slice(0, 2), ['play', 'bet:m_7']); assert.ok(!l().some(o => /^calls/.test(o.id)), 'I am there'); p.place.leave(); court(p, false); assert.ok(!l().some(o => /^calls/.test(o.id))); assert.deepEqual(p.wrong, []); p.close()
})
it('with something open one hears once that he waits, with the way there; and the words go when he goes', async () => {
  const p = await visit('padel', 'filling'); bet(p); p.panels.show('shop'); court(p, true); await p.sees(() => /Ben waits for you on the court, for 5 coins\./.test(p.toasts())); for (let i = 0; i < 3; i++) court(p, true); assert.equal(called(p), 1); court(p, false); assert.equal(called(p), 0, 'gone at once'); court(p, true); assert.equal(called(p), 0, 'a line that broke for a moment is no second call')
  p.panels.hud.gone = null; court(p, false); p.panels.hud.gone = null; court(p, true); await p.sees(() => called(p) === 1); p.panels.shut(); await p.sees(() => called(p) === 0 && /waits for you/.test(p.panels.hud.box.textContent), 'only the card')
  // I asked, he says yes, and a moment later he stands there: one message for one match
  const mine = state => { p.link.feed.matches = { ...p.link.feed.matches, challenges: [{ id: 'm_7', from: p.club.me, to: 'ben', at: new Date().toISOString(), stake: 5, state }] }; p.link.set('matches') }
  p.panels.show('shop'); court(p, false); mine('open'); mine('accepted'); await p.sees(() => /Ben says yes!/.test(p.toasts())); p.panels.hud.gone = null; court(p, true); await p.sees(() => called(p) === 1 && !/says yes/.test(p.toasts())); p.find = t => [...p.panels.toasts.el.querySelectorAll('button')].find(b => words(b) === t); await p.press('Go'); await p.sees(() => p.place.game?.room === 'bet:m_7'); assert.equal(p.side, null); assert.deepEqual(p.wrong, []); p.close()
})
it('on another court the line beside the way out says it, and leads there; in a film nobody hears it', async () => {
  const p = await visit('padel', 'filling'), line = () => p.panels.hud.way.el.textContent; bet(p); p.place.play({ room: 'alone' }); await p.sees(() => /ready for your match/.test(line()), 'the quiet line'); court(p, true); assert.match(line(), /Ben waits for you on the court, for 5 coins\.Go$/); assert.equal(called(p), 0); [...p.panels.hud.way.el.querySelectorAll('button')].at(-1).click(); await p.sees(() => p.place.game?.room === 'bet:m_7'); p.close()
  const q = await visit('padel', 'filling'); bet(q); q.place.be('film'); court(q, true); await pause(30); assert.equal(called(q), 0); q.place.be('home'); await q.sees(() => /waits for you/.test(q.panels.hud.box.textContent), 'the card after the film'); assert.deepEqual([...p.wrong, ...q.wrong], []); q.close()
})

it('why there is no game any more: the other one of a match did not come, or I did nothing for minutes, on the open court or after our match', async () => {
  const { Way } = await own('panels/way.js'), p = await visit('padel', 'waits'), says = (room, why) => { const { line } = new Way({ club: p.club, place: { game: { room, state: 'alone', why } } }); return [line.text].flat().map(t => t.textContent ?? t).join('') }
  assert.match(says('bet:m_1', 'nobody'), /did not come\. Your match stays open/); for (const room of ['open', 'open-2', 'bet:m_1']) { assert.match(says(room, 'idle'), /^You were away for a while/); assert.doesNotMatch(says(room, 'idle'), /match/) } assert.match(says('bet:m_1', 'missed'), /missed each other/); assert.match(says('bet:m_1', 'gone'), /You keep your coins/); p.close()
})
// ---- the club answers a moment later, and one has gone on already
it('an answer that comes late: what is open now stays open, nothing opens by itself, and one hears how it went', async () => {
  const late = async ([sport, state], name, data, go, what, says = null) => { for (const next of [null, 'prefs']) {
    const p = await visit(sport, state); p.panels.show(name, data, { root: true }); await pause(30); Object.assign(p.link, { quick: false, slow: 60, did: undefined }); await go(p); if (next) p.panels.show(next, {}, { root: true }); else p.panels.shut(); const now = p.panels.panel, told = p.place.told.length
    await p.sees(() => did(p.link, what).length, what); await pause(40); assert.ok(p.panels.panel === now, `${name}: ${p.panels.panel?.name ?? 'nothing'} stands there, not ${next ?? 'nothing'}`); if (says) await p.sees(() => says.test(p.toasts()), says); assert.ok(!p.place.told.slice(told).some(t => ['watch', 'play'].includes(t[0])), 'the world goes nowhere by itself'); assert.deepEqual(p.wrong, [], `${name}, then ${next}`); p.close()
  } }
  await late(['padel', 'filling'], 'moved', {}, p => p.press('Tell the club'), '/proofs', /Told! The club has it\./); await late(['padel', 'waits'], 'believe', {}, p => p.press('Yes, I believe it'), 'reply', /has your yes/)
  await late(['soccer', 'filling'], 'note', {}, async p => { const a = p.side.querySelector('textarea'); a.value = 'Who brings the ball?'; a.dispatchEvent(new PageEvent('input')); await p.press('Pin it up') }, 'post', /Your note is on the board/); await late(['padel', 'waits'], 'play', { tab: 'duel' }, p => p.press('Not today'), 'decline', /not today/)
  await late(['soccer', 'filling'], 'match', { tab: 'all' }, p => p.press('Start'), 'practice'); await late(['padel', 'filling'], 'person', { id: 'ben' }, p => p.press(/^Clap/), 'say')
})
it('the button at the bottom did its work: the keys are on the one that stands there now, not at the top again', async () => {
  const p = await visit('padel', 'full'), thing = p.club.shop.things.filter(t => t.can === 'buy' && t.slot && t.slot !== 'shelf')[0], at = () => words(document.activeElement); p.panels.show('shop', { id: thing.id }); await pause(20); p.find(/^Hold to buy/).focus(); await p.held(/^Hold to buy|Press again/)
  await p.sees(() => at() === 'Take it off'); document.activeElement.click(); await p.sees(() => at() === 'Put it on'); document.activeElement.click(); await p.sees(() => at() === 'Take it off')
  p.panels.show('play', { tab: 'all' }, { root: true }); await pause(20); await p.press('Take place 3, on the other side'); await p.sees(() => at() === 'Onto the court'); assert.deepEqual(p.wrong, []); p.close()
})
// ---- the short messages
const news = (p, kind, actor, text, more = {}) => p.panels.toasts.happened({ id: `${kind} ${Math.random()}`, kind, actor, text, at: new Date(p.club.now).toISOString(), targets: [], ...more })
it('what asks me something stands before the news of others, and comes back after an answer', async () => {
  const p = await visit('padel', 'filling', { w: 390, h: 844 }), { panels } = p; panels.toast({ who: 'ben', text: 'waits for you on the court.', long: 20_000, act: ['Go', () => {}] }); await p.sees(() => /waits for you/.test(p.toasts()))
  news(p, 'purchase', 'cleo', 'Cleo bought the wings.'); await pause(320); assert.match(p.toasts(), /waits for you/); assert.doesNotMatch(p.toasts(), /wings/); panels.toast({ sign: 'bulb', text: 'That did not work.', long: 200 }); await p.sees(() => /did not work/.test(p.toasts()) && !/waits for you/.test(p.toasts()), 'the answer'); await p.sees(() => /waits for you/.test(p.toasts()) && !/did not work/.test(p.toasts()), 'the question again'); assert.deepEqual(p.wrong, []); p.close()
})
it('while a ball is in play nobody hears of others; whoever said hello to me is told after it', async () => {
  const p = await visit('padel', 'filling'), { club, place } = p; await place.play({ room: 'alone' }); await p.sees(() => place.game?.state === 'on'); news(p, 'purchase', 'cleo', 'Cleo bought the wings.'); news(p, 'hello', 'ben', 'Ben says hello to Ada', { targets: [club.me], data: { coins: 5 } }); await pause(320); assert.equal(p.toasts(), '')
  place.leave(); await p.sees(() => /Ben says hello!/.test(p.toasts()), 'the hello after the game'); assert.doesNotMatch(p.toasts(), /wings/); assert.deepEqual(p.wrong, []); p.close()
})
it('a ticket of a friend: "today" in the middle of the line, and "Sunday" as one writes it', async () => {
  const p = await visit('padel', 'filling'), { ticket } = await own('panels/ticket.js'), DAY = 864e5, says = d => ticket(p.club, { minutes: 40, kind: 'padel', date: p.club.day(p.club.now - d * DAY), person: 'ben' }).querySelector('small').textContent
  assert.equal(says(0), 'Ben, today'); assert.equal(says(1), 'Ben, yesterday'); assert.match(says(3), /^Ben, [A-Z][a-z]+day$/); assert.match(says(9), /^Ben, \d+ [A-Z][a-z]+$/); p.close()
})
// ---- somebody whom the club does not know
it('a guest looks around: the bar leads to what there is to see, and a game is always one with robots', async () => {
  for (const sport of ['padel', 'soccer']) {
    const p = await visit(sport, 'filling', { guest: true }), { hud } = p.panels, bar = () => [...hud.nav.querySelectorAll('button')].map(words), games = () => p.place.told.filter(t => t[0] === 'play').map(t => t[1]); assert.deepEqual(bar(), ['Journey', 'Match', 'Play', 'Shop', 'Club']); assert.match(hud.top.textContent, /Guest/); assert.match(hud.box.textContent, /You are a guest here/)
    for (const [i, name] of ['journey', 'match', 'play', 'shop', 'people'].entries()) { await p.key(String(i + 1)); await p.sees(() => p.panels.panel?.name === name, name); if (name === 'shop') for (const t of p.side.querySelectorAll('.thing')) { t.click(); await pause(4); assert.match(p.side.querySelector('.counter p').textContent, /^(Moving pays for it\.|Opens at level \d, [\w-]+\.|[^\d]+)$/, 'never a price in minutes: a friend\'s yes counts for less than the phone') } } assert.match(p.side.textContent, /News/); p.panels.shut(); await pause(20)
    p.place.tell('use', { kind: 'court' }); await p.sees(() => p.title() === 'Play'); assert.equal(p.side.querySelector('[role="tab"]'), null, 'no pages that are not for a guest'); assert.match(p.side.textContent, /Only the people of this club play together\./); await p.press(/^Fair/); await p.sees(() => p.place.game); assert.deepEqual(games(), ['alone'])
    p.place.game.result = { won: true, score: [5, 2], coins: 0, best: 0 }; p.place.tell('game'); await p.sees(() => p.title() === 'You won!'); await p.press('Once more'); assert.deepEqual(games(), ['alone', 'alone']); p.place.leave(); await p.sees(() => /robots look for/.test(hud.box.textContent), 'whoever has played knows it')
    const { Way, start } = await own('panels/way.js'); await start(p.panels, { room: 'open' }); assert.equal(games().at(-1), 'alone', 'whatever way leads there'); p.place.leave(); const { line } = new Way({ club: p.club, place: { game: { room: 'open', state: 'lost', why: 'forbidden' } } }); assert.match(line.text, /^Only the people of this club play together\./)
    assert.equal(p.link.did, undefined, 'the server was asked for nothing'); assert.deepEqual(p.wrong, []); p.close()
  }
})
// ---- a brand-new club with one person in it
it('the first one here: how friends get in, and who says yes to my minutes when nobody else is there yet', async () => {
  const { made } = await import('../tools/panels-feeds.js'); for (const sport of ['padel', 'soccer']) {
    const feed = made(sport, 'fresh'); feed.people = feed.people.filter(p => p.id === feed.viewer.person); const p = await visit(sport, feed), { hud } = p.panels, link = () => hud.box.querySelector('a.go'), out = a => ['href', 'target', 'rel'].map(k => a.getAttribute(k)), door = ['/join', '_blank', 'noopener noreferrer']
    for (const step of ['look', 'moved', 'played']) { assert.doesNotMatch(hud.box.textContent, /A club needs friends/, 'first the first steps'); p.panels.settings.do(step); hud.draw() }
    await p.sees(() => /You are the first one here\. A club needs friends\./.test(hud.box.textContent), 'the card'); assert.deepEqual(out(link()), door, 'a page beside this one'); link().click(); await p.sees(() => !/A club needs friends/.test(hud.box.textContent), 'the next thing')
    p.panels.show('people'); await pause(20); assert.deepEqual(out(p.side.querySelector('a.go')), door); p.panels.show('moved', {}, { root: true }); await pause(20); assert.match(p.side.textContent, /The first friend who joins can say yes to it\./); assert.doesNotMatch(p.side.textContent, /teammate/)
    await p.press('30 minutes'); await p.press('Tell the club'); await p.sees(() => p.title() === 'Told!'); assert.match(p.side.textContent, /You are the first one here\. The first friend who joins can say yes, then 21 coins are yours\./)
    p.link.admin = false; hud.away.clear(); p.panels.shut(); await pause(20); assert.doesNotMatch(hud.box.textContent, /A club needs friends/, 'only an admin has the door'); p.panels.show('people'); await pause(20); assert.equal(p.side.querySelector('a.go'), null)
    p.link.about = { ...p.link.about, invite: 'https://hub.example/w/harbour#invite' }; p.panels.shut(); await pause(20); p.panels.show('people'); await pause(20); assert.equal(p.side.querySelector('a.go').getAttribute('href'), 'https://hub.example/w/harbour#invite', 'friends of a hosted club get in at its hub'); assert.deepEqual(p.wrong, []); p.close()
  }
})

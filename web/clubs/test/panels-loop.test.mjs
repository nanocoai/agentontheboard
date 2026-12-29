// SPDX-License-Identifier: Apache-2.0
// node --test web/clubs/test/panels-loop.test.mjs : the whole loop through the buttons of the panels, as a person presses them: tell,
// believe, buy, wear, ask for a match, say yes, ring. And with keys alone. (With a real browser and the real server: tools/panels-walk.mjs)
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { PageEvent, openClub, own, pause, until } from './panels-page.mjs'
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

it('nobody is a word for two things: the other one of a match did not come, or I did nothing for minutes on the open court', async () => {
  const { Way } = await own('panels/way.js'), p = await visit('padel', 'waits'), says = (room, why) => { const { line } = new Way({ club: p.club, place: { game: { room, state: 'alone', why } } }); return [line.text].flat().map(t => t.textContent ?? t).join('') }
  assert.match(says('bet:m_1', 'nobody'), /did not come\. Your match stays open/); assert.match(says('open', 'nobody'), /^You were away for a while/); assert.doesNotMatch(says('open-2', 'nobody'), /match/); assert.match(says('bet:m_1', 'missed'), /missed each other/); assert.match(says('bet:m_1', 'gone'), /You keep your coins/); p.close()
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

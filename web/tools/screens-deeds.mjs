// SPDX-License-Identifier: Apache-2.0
// The deeds of tools/screens-walk.sh <as> <w> <h> deeds: buys, wears, gives, rents, asks, answers, writes and asks why with a real
// mouse and real keys, and looks in the office's own books each time whether it happened. For somebody with coins, in a test office.
import { as, click, end, h, is, key, none, now, page, phone, step, turn, type, w } from './screens-hands.mjs'
// what must be true in the office's books, in words when it is not
const book = (code, no) => () => page(`return (${code})?null:${JSON.stringify(no)}+' '+JSON.stringify(document.querySelector('.side .error, .item-card .error, .wait-card .error')?.textContent ?? '')`)
const both = (...l) => r => l.reduce((no, f) => no ?? f(r) ?? null, null), start = page('return{coins:L.coins,name:L.person(L.me)?.name,level:L.score()?.level?.n,has:Object.fromEntries(["shop","collectibles","focus_rooms","ask_why","whats_new","hello"].map(f=>[f,L.has(f)])),waits:game.office.waits.mine.filter(w=>w.choices.length).map(w=>({id:w.id,title:w.title,choices:w.choices}))}')
console.log(`as ${as}, ${w} x ${h}: ${start.name}, ${start.coins} coins, level ${start.level}, ${start.waits.length} wait for an answer`); const only = process.env.ONLY, part = name => !only || only.split(',').includes(name)

// ---- who waits: a few words with the mouse, then yes and no with one key each
if (part('waits') && start.waits.length) {
  await step('who waits', () => click('.waiter'), r => r.wait ? null : 'no card'); const there = () => page('return S.waitCard.wait&&{id:S.waitCard.wait.id,choices:S.waitCard.wait.choices}')
  for (const [name, go] of [['a few words', async () => { await click('.wait-card .acts .dark', 'Write'); await type('Take the small one first.'); await click('.wait-card .send') }], ['the key Y', () => key('y')], ['the key N', () => key('n')]]) { const q = there(); if (q?.choices.includes('yes')) await step(name, go, () => page(`return game.office.waits.mine.some(w=>w.id===${JSON.stringify(q.id)})||S.waitCard.kept||S.waitCard.leaving?'they still wait ('+(S.waitCard.error??'')+')':null`)) }
  for (let q; (q = there())?.choices.includes('yes');) await step('and the next: yes', () => click('.wait-card .good'), () => page(`return game.office.waits.mine.some(w=>w.id===${JSON.stringify(q.id)})||S.waitCard.kept||S.waitCard.leaving?'they still wait':null`))
  if (page('return game.office.waits.mine.length')) await step('put the rest away', () => key('Escape'), r => r.wait ? 'the card is still there' : null); else await step('the card is gone', () => 0, r => r.wait ? 'the card is still there' : null)
}
// ---- one thing of the shop: on, off, bought, worn, seen in my card
if (part('shop') && start.has.shop) {
  const i = page('const g=S.goods;return L.feed.shop.catalog.filter(i=>["hat","back","neck","shirt","hands","feet"].includes(i.slot)&&g.stand(i).is==="buy").sort((a,b)=>a.price-b.price).map(i=>({id:i.id,name:i.name,price:i.price}))[0]')
  if (!i) console.log('  nothing to buy for this money'); else {
    const had = page('return L.coins'), q = JSON.stringify(i.id), mine = `L.feed.shop.inventory?.[L.me]?.owned?.includes(${q})`, on = `S.goods.stand(S.goods.of(${q})).on`, trying = `(game.office.trying?.id??game.office.trying??null)`
    await step('market', () => click('.dock .market'), is('market')); await step(`${i.name}, ${i.price}`, () => click(`.p-market .ware[data-id=${q}]`), both(is('ware'), book(`${trying}===${q}`, 'the robot does not try it on'))); await step('take it off', () => click('.p-ware .acts .dark'), book(`${trying}===null`, 'it is still on')); await step('try it on', () => click('.p-ware .acts .dark'), book(`${trying}===${q}`, 'it is not on'))
    await step('buy it', () => click('.p-ware .acts .gold'), both(none, book(mine, 'it is not mine'), book(`L.coins<${had}&&L.coins>=${had - i.price}`, 'the coins do not fit'), book(on, 'it is not on'))); await step('the coins roll down', () => turn(40), book('document.querySelector(".hud .me .roll .vh")?.textContent.replace(/\\D/g,"")===String(L.coins)', 'the head says something else'))
    await step('my card', () => { for (let n = 0; n < 40 && page('return game.game.me.mode==="show"'); n++) turn(30); return click('.hud .me') }, is('person')); await step('off, in my things', () => click('.p-person .thing', i.name), book(`!${on}`, 'it is still on')); await step('and on again', () => click('.p-person .thing', i.name), book(on, 'it is not on')); await step('close', () => click('.side .shut'), none)
  }
}
// ---- for everybody, a card, a room
if (part('give') && start.has.shop && page('return !!L.feed.shop.upgrades?.some(u=>!u.done)&&L.coins>=10')) {
  await step('for everybody', async () => { await click('.dock .market'); await click('.p-market [role=tab]', 'For everybody') }, both(is('market'), book('document.querySelector(".p-market .fund")', 'nothing to give for'))); const u = page('const e=all(".p-market .fund:not(.done)")[0],u=L.feed.shop.upgrades.find(u=>u.id===e.dataset.id);return{id:u.id,funded:u.funded,mine:u.donors?.[L.me]??0,coins:L.coins}'), of = `L.feed.shop.upgrades.find(u=>u.id===${JSON.stringify(u.id)})`
  await step('give 10', () => click(`.p-market .fund[data-id=${JSON.stringify(u.id)}] .give .btn`, '10'), both(book(`${of}.funded>=${u.funded + 10}&&${of}.donors?.[L.me]===${u.mine + 10}`, 'it did not arrive'), book(`L.coins<${u.coins}&&L.coins>=${u.coins - 10}`, 'the coins do not fit'))); await step('close it', () => click('.side .shut'), none)
}
if (part('card') && start.has.collectibles) {
  const c = page('return L.feed.collectibles.cards.filter(c=>!c.owner&&!c.locked&&c.price<=L.coins).sort((a,b)=>a.price-b.price).map(c=>({id:c.id,name:c.name,price:c.price,coins:L.coins}))[0]'); if (!c) console.log('  no card for this money'); else {
    const of = `L.feed.collectibles.cards.find(c=>c.id===${JSON.stringify(c.id)})`; await step('cards', async () => { await click('.dock .market'); await click('.p-market [role=tab]', 'Cards') }, both(is('market'), book('document.querySelector(".p-market .tcard")', 'no cards'))); await step(`${c.name}, ${c.price}`, () => click(`.p-market .tcard[data-id=${JSON.stringify(c.id)}]`), is('card'))
    await step('one press asks', () => click('.p-card .gold'), book(`document.querySelector('.p-card .gold')?.textContent.includes('it is mine')&&!${of}.owner`, 'it does not ask')); await step('the second one buys', () => click('.p-card .gold'), both(none, book(`${of}.owner===L.me`, 'it is not mine'), book(`L.coins<${c.coins}&&L.coins>=${c.coins - c.price}`, 'the coins do not fit')))
  }
}
if (part('room') && start.has.focus_rooms) {
  const r = page('const l=L.score()?.level?.n??1;return L.feed.rooms.filter(r=>!r.holder&&!r.queue?.length&&(r.level_min??1)<=l&&r.price_per_day<=L.coins).map(r=>({id:r.id,price:r.price_per_day,coins:L.coins}))[0]'); if (!r || page('return L.feed.rooms.some(r=>r.holder===L.me)')) console.log('  no quiet room for this level or this money'); else {
    await step('quiet rooms', async () => { await click('.dock .market'); await click('.p-market [role=tab]', 'Quiet rooms') }, both(is('market'), book('document.querySelector(".p-market .quiet")', 'no rooms'))); await step('rent one for a day', () => click('.p-market .quiet.free .give .gold'), both(book('L.feed.rooms.some(r=>r.holder===L.me)', 'no room is mine'), book(`L.coins<${r.coins}&&L.coins>=${r.coins - r.price}`, 'the coins do not fit'))); await step('close the rooms', () => click('.side .shut'), none)
  }
}
// ---- hello with a few coins, to somebody new
if (part('hello') && start.has.hello) {
  const p = page('return L.feed.people.filter(p=>p.id!==L.me&&p.kind!=="agent"&&S.folk.fresh(p)&&!S.folk.greeted(p)).map(p=>({id:p.id,name:p.name,coins:L.coins}))[0]'); if (!p) console.log('  nobody is new here, or I said hello to all of them'); else {
    await step(`card of ${p.name}`, () => page(`S.show('person',{id:${JSON.stringify(p.id)}});return 1`), is('person')); await step('say hello', () => click('.p-person .deed', 'Say hello'), book('document.querySelector(".p-person .gift")', 'no place for a gift')); await step('with five coins', async () => { await click('.gift .coins button', '5'); await click('.gift .good') }, both(book(`L.coins<${p.coins}&&L.coins>=${p.coins - 5}`, 'the coins do not fit'), book('!document.querySelector(".p-person .gift")', 'the gift is still open'))); await step('close the card', () => click('.side .shut'), none)
  }
}
// ---- ask somebody, follow the question, answer in it, close it, open it, close it
if (part('ask')) {
  const title = `May the test of ${new Date().toISOString().slice(11, 19)} go on?`, to = page('return L.feed.people.filter(p=>p.id!==L.me&&p.kind!=="agent").map(p=>p.name)[0]')
  await step('board', () => click('.dock .board'), is('board')); await step('ask somebody', () => click('.p-board .foot .btn'), is('ask')); if (to) await step('whom', () => click('.p-ask .picker'), book('S.panel.d.to.length===1', 'nobody is chosen')); await step('what', async () => { await click('.p-ask .title'); await type(title); await key('Enter'); await type('Only a test: **please** say nothing.') }, book(`S.panel.d.title===${JSON.stringify(title)}&&S.panel.d.body.length>30`, 'letters are missing'))
  await step('send it', () => click('.p-ask .foot .btn'), none); await step('the line leads to it', () => click('.toast', 'question is on its way'), is('thread', r => r.title === title ? null : `it is "${r.title}"`)); const posts = () => page('return S.panel.t.posts?.length??0'), was = posts()
  await step('write in it', async () => { await click('.p-thread .write textarea'); await type('One word more.'); await click('.p-thread .write .btn') }, () => posts() === was + 1 && !page('return S.panel.draft') ? null : `${posts()} posts, ${was} before`); for (const [name, word, state] of [['it is done', 'It is done', 'resolved'], ['open it again', 'Open it again', 'open'], ['done for good', 'It is done', 'resolved']]) await step(name, () => click('.p-thread .acts .dark', word), book(`S.panel.t.state===${JSON.stringify(state)}`, 'its state did not change')); await step('close the thread', () => click('.side .shut'), none)
}
// ---- an idea for the people who build the office, and a question about my score
if (part('news') && start.has.whats_new) { const text = `A test idea of ${new Date().toISOString().slice(11, 19)}`; await step('what is new', async () => { await click('.dock .settings'); await click('.p-settings .row', 'What’s new') }, is('news')); await step('an idea', async () => { await click('.p-news .write textarea'); await type(text); await click('.p-news .write .btn') }, both(book(`L.feed.whats_new.some(i=>i.mine&&(i.title+i.body).includes(${JSON.stringify(text)}))`, 'it is not in the list'), book('!S.panel.d.text', 'the text is still there'))); await step('close the news', () => click('.side .shut'), none) }
if (part('why') && start.has.ask_why && page('return L.can("ask_why")')) { const n = page('return L.score()?.asks?.length??0'); await step('ask why', async () => { await click('.dock .score'); await click('.p-score .foot .btn') }, is('why')); if (page('return L.score()?.asks_left??1')) await step('a question', async () => { await click('.p-why .write textarea'); await type('Why did my last merge pay less?'); await click('.p-why .write .btn') }, both(book(`L.score()?.asks?.length>=${Math.max(1, n)}&&L.score().asks.some(a=>a.text?.includes('my last merge')||a.question?.includes('my last merge'))`, 'the office did not take it'), book('!S.panel.text', 'the text is still there'))); await step('close the score', () => click('.side .shut'), none) }
console.log(`  now ${now().coins} coins, ${start.coins} before`); if (!phone) await step('nothing is open', () => 0, none); end()

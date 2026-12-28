// SPDX-License-Identifier: Apache-2.0
// What once went wrong, again and again: WORLD=0 SERVE=<port> tools/screens-walk.sh <as> <w> <h> cases. Without the tower, on the real
// line to a test office. It asks on the board, gives ten coins and answers. ONLY=names,twice runs some of them.
import { as, base, click, end, h, key, page, pause, step, type, w } from './screens-hands.mjs'
const only = process.env.ONLY?.split(','), part = async (name, go) => { if (!only || only.includes(name)) await go() }
const board = async (who, path, body = {}) => (await fetch(`${base}/v0/board${path}`, { method: 'POST', headers: { 'x-office-as': who, 'content-type': 'application/json' }, body: JSON.stringify(body) })).json(), ask = async (who, title) => { const r = await board(who, '/threads', { title, body: '', ask: [as] }); return (r.thread ?? r).id }, done = (who, id) => board(who, `/threads/${id}/resolve`)
const other = page(`return L.feed.people.filter(p=>p.kind!=='agent'&&p.id!==L.me).map(p=>p.id)`), has = (what, text = what) => () => page(`return ${what}`) ? null : `not so: ${text}`, until = async (code, ms = 6000) => { for (let i = 0; i < ms / 200; i++) { if (page(`return !!(${code})`)) return true; await pause(200) } throw Error(`it never came: ${code}`) }
// the office takes its time, and everything that goes out is written down
const slow = ms => page(`globalThis.sent=[];globalThis.real??=L.fetch;L.fetch=(u,o)=>{const go=()=>real(u,o);if(o?.method!=='POST')return go();sent.push(JSON.parse(o.body));return new Promise(r=>setTimeout(r,${ms})).then(go)};return 1`), quick = () => page('if(globalThis.real)L.fetch=real;return 1')
// two presses, so many milliseconds apart, with the page drawn anew between them
const press = (a, gap, b) => page(`const go=q=>document.querySelector(q).click();go('${a}');S.soon();await new Promise(r=>setTimeout(r,${gap}));go('${b}');await new Promise(r=>setTimeout(r,150));return{busy:!!document.querySelector('${a}')?.classList.contains('busy'),sent:sent.length,first:sent[0]}`)
// events as the office sends them: [seconds ago, more]
const events = (n, ago, more = '{}') => `L.take({cursor:L.feed.cursor,replace:{},events:Array.from({length:${n}},(_,i)=>({id:'case-'+Math.random(),at:new Date(L.now-(${ago})*1000-i).toISOString(),kind:'merged',actor:'${other[1]}',text:'Merged web#'+i,visibility:'public',score:{person:'${other[1]}',xp:5,coins:0,rule:'merged'},...${more}}))})`
console.log(`as ${as}, ${w} x ${h}: what once went wrong`)

await part('names', async () => {
  const id = await ask(other[0], 'A case: whom do we ask?'); await step('open the thread', async () => { page(`S.show('thread',{id:'${id}'},{root:true});return 1`); await until(`document.querySelector('.foot textarea')`) })
  await step('a name with @, and on', async () => { await click('.foot textarea'); await type(`Hi @${other[1]} and @${other[2]}, shall we? wasd`) }, has(`S.typing&&document.activeElement.value==='Hi @${other[1]} and @${other[2]}, shall we? wasd'&&S.panel?.name==='thread'`, 'all letters are in the box, and it has the keys'))
  const first = other[2].slice(0, 2), empty = () => page(`const e=document.querySelector('.foot textarea');e.focus();e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));return 1`), chosen = has(`/^@\\S+ $/.test(document.querySelector('.foot textarea').value)&&document.activeElement.localName==='textarea'&&!document.querySelector('.names')`, 'the name stands in the text, and one can go on')
  await step('@ and Enter: a name', async () => { empty(); await type(`@${first}`); await until(`document.querySelector('.names button')`); await key('Enter') }, chosen)
  await step('@ and a click: a name', async () => { empty(); await type(`@${first}`); await click('.names button') }, chosen)
  page('document.activeElement.value="";S.drafts={};S.shut();return 1'); await done(other[0], id)
})
await part('two', async () => {
  const a = await ask(other[0], 'A case: the first question'), b = await ask(other[1], 'A case: the second question'); await until(`game.office.waits.mine.filter(w=>['${a}','${b}'].includes(w.thread)).length===2`)
  await step('two wait, one writes', async () => { page(`S.waitCard.show(game.office.waits.mine.find(w=>w.thread==='${a}').id);return 1`); await pause(500); await click('.wait-card .acts .dark'); await type('I think we') }, has(`S.typing&&!!document.querySelector('.wait-card .pages')`))
  await step('one goes meanwhile', async () => { await done(other[1], b); page('return game.office.waits.look().then(()=>1)'); await until(`!game.office.waits.mine.some(w=>w.thread==='${b}')`); await pause(400); await type(' should wait') }, has(`S.typing&&document.activeElement.value==='I think we should wait'`, 'the words go on'))
  await step('the button with the keys goes', async () => { page('S.waitCard.writing=false;S.waitCard.draw();return 1'); page(`document.querySelector('.wait-card .shut').focus();return 1`); await done(other[0], a); page('return game.office.waits.look().then(()=>1)'); await until(`!S.waitCard.shown`); await pause(300) }, has(`!S.busy&&document.activeElement.id==='view'||document.activeElement===document.body`, 'the world has the keys again'))
})
await part('twice', async () => {
  if (page(`return L.feed.shop?.upgrades?.some(u=>u.funded<u.goal)&&L.coins>=30`)) {
    page(`S.show('market',{tab:'upgrades'},{root:true});return 1`); await pause(700); const had = page('return L.coins'); slow(0); await step('a double click gives once', async () => { press('.give .btn', 130, '.give .btn'); await pause(900) }, has(`sent.length===1&&L.coins===${had}-10`, 'ten coins, once')); slow(1200); await step('two sums, one deed', async () => { press('.give .btn', 400, '.give .btn:nth-child(2)'); await pause(2200) }, has('sent.length===1', 'one deed')); quick(); page('S.shut();return 1')
  }
  const id = await ask(other[0], 'A case: yes or no?'); await until(`game.office.waits.mine.some(w=>w.thread==='${id}')`); page(`S.waitCard.show(game.office.waits.mine.find(w=>w.thread==='${id}').id);return 1`); await pause(600); slow(1500)
  await step('yes, then no', async () => { globalThis.busy = press('.wait-card .good', 250, '.wait-card .bad') }, () => busy.busy && busy.sent === 1 && busy.first.approve === true ? null : `only the yes goes, and its button shows it: ${JSON.stringify(busy)}`)
  await pause(3600); quick(); await step('and it is a yes', async () => {}, has(`!game.office.waits.mine.some(w=>w.thread==='${id}')&&S.waitCard.id!=='${id}'`)); page('S.waitCard.hide();return 1'); await done(other[0], id)
  const next = await ask(other[0], 'A case: closed on the way'); await until(`game.office.waits.mine.some(w=>w.thread==='${next}')`); page(`S.waitCard.show(game.office.waits.mine.find(w=>w.thread==='${next}').id);return 1`); await pause(600); slow(900); await step('closed while it goes', async () => { await click('.wait-card .good'); await key('Escape'); await pause(1600) }, has(`!S.waitCard.shown&&/You answered/.test(document.querySelector('.toasts').textContent)`, 'it goes on alone, and says so')); quick(); await done(other[0], next)
})
await part('card', async () => {
  for (const gap of [40, 90, 140, 200]) await step(`the next thing after ${gap} ms`, async () => { page(`const l=L.feed.shop.catalog.filter(i=>i.slot==='hat');game.office.stand({kind:'item',id:l[0].id});await new Promise(r=>setTimeout(r,700));game.office.stand(null);await new Promise(r=>setTimeout(r,${gap}));game.office.stand({kind:'item',id:l[1].id});await new Promise(r=>setTimeout(r,900));return 1`) }, has(`(c=>c&&seen(c)&&c.querySelector('h3').textContent===L.feed.shop.catalog.filter(i=>i.slot==='hat')[1].name)(document.querySelector('.item-card .card'))&&document.querySelectorAll('.item-card .card').length===1`, 'its card is there')); page('game.office.stand(null);return 1'); await pause(400)
})
await part('slept', async () => {
  await pause(5500); const took = page(`const t=performance.now();${events(500, '3600+i*60')};const ms=performance.now()-t;await new Promise(r=>setTimeout(r,900));return{ms,toasts:all('.toast').map(e=>e.textContent),flying:all('.fx > *').length}`)
  await step('500 old events are one line', async () => {}, () => took.toasts.length === 1 && /500 things happened, \+2,500 for the tank/.test(took.toasts[0]) && took.flying < 12 && took.ms < 250 ? null : JSON.stringify(took)); await pause(9500)
  const storm = page(`${events(200, 0, "{actor:L.feed.people[i%9].id,kind:['merged','approved','task_done','doc_posted'][i%4]}")};await new Promise(r=>setTimeout(r,500));return{toasts:all('.toast').length,flying:all('.fx > *').length}`); await step('200 new ones are three', async () => {}, () => storm.toasts <= 3 && storm.flying < 12 ? null : JSON.stringify(storm)); await pause(6500)
  const hidden = page(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});S.moment({id:'case',title:'A great moment'});for(let i=0;i<10;i++){${events(5, 0)};S.toast({text:'number '+i});await new Promise(r=>setTimeout(r,300))}return{toasts:all('.toast').length,flying:all('.fx > *').length}`); await step('a hidden tab gathers nothing', async () => {}, () => hidden.toasts <= 3 && hidden.flying === 0 ? null : JSON.stringify(hidden)); await pause(6000)
  await step('who comes back reads one line', async () => { page(`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));return 1`); await pause(900) }, has(`all('.toast').length===1&&/50 things happened/.test(document.querySelector('.toast').textContent)&&/A great moment/.test(document.querySelector('.moment')?.textContent)`, 'one line for fifty, and the great moment')); page('S.moments.skip();return 1'); await pause(1000)
})
await part('line', async () => {
  const id = await ask(other[0], 'A case: no line'); page(`S.show('thread',{id:'${id}'},{root:true});return 1`); await until(`document.querySelector('.foot textarea')`); await click('.foot textarea'); await type('Do you hear me?'); page(`globalThis.real??=L.fetch;L.fetch=()=>Promise.reject(new TypeError('Failed to fetch'));return 1`)
  await step('no line: words for people', async () => { await key('Control+Enter'); await until(`document.querySelector('.side .error')`, 14_000) }, () => { const [error, mine] = page(`return[document.querySelector('.side .error')?.textContent,document.querySelector('.foot textarea').value]`); return /in a moment/.test(error) && !/fetch/.test(error) && mine === 'Do you hear me?' ? null : `${error} | ${mine}` }); quick(); page('S.drafts={};S.shut();return 1'); await done(other[0], id)
})
await part('wave', async () => {
  await step('somebody waves', async () => { page(`globalThis.waved=null;game.office.wave=p=>{waved=p};game.office.tell('toast',{icon:'hello',who:'${other[1]}',text:'waves at you',tone:'good'});return 1`); await click('.toast .btn', 'Wave back') }, has(`waved==='${other[1]}'&&!all('.toast .btn').some(seen)`, 'it goes to them, and the line is gone'))
})
await part('film', async () => {
  const r = page(`const o=game.office,fly=()=>all('.fly').length,wait=ms=>new Promise(r=>setTimeout(r,ms)),s=L.score();Object.defineProperty(o,'flight',{configurable:true,get:()=>({phase:'film',left:0,number:1,fuel:9,goal:9,by:null,crew:[]})});S.show('market');o.tell('flight',o.flight);await wait(500);L.take({cursor:L.feed.cursor,replace:{scores:{...L.feed.scores,[L.me]:{...s,coins:s.coins+15}}},events:[]});await wait(400);const during=fly(),open=S.panel?.name;delete o.flight;o.tell('flight',o.flight);await wait(250);return{during,after:fly(),open}`)
  await step('no coins over the film', async () => {}, () => r.during || r.open ? JSON.stringify(r) : null); await step('they fly when it is over', async () => {}, () => r.after ? null : JSON.stringify(r))
})
// last, because this test browser goes on with a space bar that no page takes, and would write into the text fields of the others
await part('jump', async () => {
  page(`document.getElementById('view').focus();globalThis.pressed=0;globalThis.was=[game.office.press,L.feed.flight];game.office.press=async()=>{pressed++;return{ok:true}};const f={...L.feed.flight,next:null};globalThis.full=f;L.take({cursor:L.feed.cursor,replace:{flight:{...f,ready:false,fuel:f.goal-3}},events:[]});return 1`); await pause(700)
  await step('the tank is full', async () => { page(`L.take({cursor:L.feed.cursor,replace:{flight:{...full,ready:true,fuel:full.goal}},events:[]});return 1`); await until(`document.querySelector('.moment button')`); page('clearTimeout(S.moments.timer);return 1') }, has(`document.activeElement.id==='view'&&!S.busy`, 'whoever walks keeps the keys'))
  await step('three jumps', async () => { for (let i = 0; i < 3; i++) await key('Space') }, has('pressed===0&&!S.panel', 'nothing starts')); await step('Tab goes to its button', () => key('Tab'), has(`document.activeElement.closest('.moment')`)); await step('and one press opens it', () => key('Enter'), has(`S.panel?.name==='flight'&&!document.activeElement.classList.contains('dome')`, 'the red button does not have the keys'))
  await step('once more: nothing', () => key('Enter'), has('pressed===0')); page('S.shut();game.office.press=was[0];L.take({cursor:L.feed.cursor,replace:{flight:was[1]},events:[]});return 1')
})
end()

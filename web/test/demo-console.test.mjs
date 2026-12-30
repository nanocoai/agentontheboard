// SPDX-License-Identifier: Apache-2.0
// What one can type into the browser's console of the demo (web/demo/console.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { commands } from '../demo/console.js'

const quiet = f => { const said = [], { log, table } = console; console.log = (...a) => said.push(a.join(' ')); console.table = t => said.push(JSON.stringify(t)); try { return [f(), said.join('\n')] } finally { Object.assign(console, { log, table }) } }
function made() {
  const did = [], ben = { id: 'ben', name: 'Ben', title: 'Engineer', doing: 'Two lines', state: 'working' }, you = { id: 'you', name: 'You', title: '', state: 'working', books: { coins: 254 } }
  const office = { people: [you, ben], by: new Map([['you', you], ['ben', ben]]), flight: { fuel: 200, goal: 380 }, gift: (id, n) => { did.push(['gift', id, n]); you.books.coins += n }, tell: l => did.push(['tell', ...l]) }
  const stage = { office: { ping: id => did.push(['ping', id]), smack: id => did.push(['smack', id]) }, house: { hour: h => did.push(['hour', h]) } }
  return { did, office, you, words: commands(stage, office) }
}
test('help names each command, and each of them answers', () => {
  const { words } = made(), [, help] = quiet(() => words.help()), named = [...help.matchAll(/office\.(\w+)\((?:'(\w+)')?\)/g)]; assert.deepEqual([...new Set(named.map(m => m[1]))].sort(), Object.keys(words).filter(k => k !== 'help').sort())
  for (const [, name, arg] of named) { const [answer] = quiet(() => words[name](...arg ? [arg] : [])); assert.equal(typeof answer, 'string', name); assert.ok(answer.length > 5, name) } assert.match(help, /nothing is saved/i)
})
test('somebody who is not here is answered, too, and nobody taps their own shoulder', () => {
  const { words, did } = made(); for (const id of ['nobody', '<b>x</b>', 'x'.repeat(300), 'you']) for (const what of ['ping', 'smack']) { const [answer] = quiet(() => words[what](id)); assert.match(answer, /There is no ".*" here/); assert.ok(answer.length < 90) } assert.deepEqual(did, [])
  quiet(() => words.ping('BEN')); quiet(() => words.smack()); assert.deepEqual(did, [['ping', 'ben'], ['smack', 'ben']])
})
test('the two cheats do what they say, and say that they are cheats', () => {
  const { words, office, you } = made(), [, help] = quiet(() => words.help()); quiet(() => words.raise()); assert.equal(you.books.coins, 1254); quiet(() => words.cheat()); assert.equal(office.flight.fuel, office.flight.goal)
  for (const c of ['raise', 'cheat']) assert.match(help, new RegExp(`office\\.${c}\\(\\) +cheat: `)); office.flight.next = { id: 'x' }; office.flight.fuel = 0; quiet(() => words.cheat()); assert.equal(office.flight.fuel, 0, 'not while the crane is there')
})
test('it is day or evening', () => { const { words, did } = made(); quiet(() => words.hour('night')); assert.deepEqual(did, []); quiet(() => words.hour('evening')); assert.deepEqual(did, [['hour', 'evening']]) })

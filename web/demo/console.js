// SPDX-License-Identifier: Apache-2.0
// The console of the demo, for whoever looks under the floor first: a greeting, and a few words that the made-up office understands
// (office.help()). They do what one can do in the house, too, but for two small cheats, and those say that they are.
//   commands(stage, office)   the words (web/test/demo.test.mjs)     greet(stage, office)   puts them there and says hello
const HOUSE = String.raw`
     ,%,    [^_^]    ,%%,
   +-----------------------+
   |  [o_o]  [-_-]  [o_o]  |   Hello. You look under the floor first. Good.
   +-----------------------+
   |  [o_o]8 [^_^]  [o_o]  |   office.help()
  _+-----------------------+_`
const HELP = [
  ["office.people()", 'who is here, and what they say they do'], ["office.ping('ben')", 'he lets you wait. Tap him on the shoulder'], ["office.smack('ben')", 'the less gentle way. It is rubber'],
  ["office.hour('evening')", "the lamps go on by themselves. Or 'day'"], ["office.blame()", 'whose fault it is'], ["office.raise()", 'cheat: 1,000 coins, for the shop'], ["office.cheat()", 'cheat: the bar is full. Press Build']]
export function commands(stage, office) {
  const who = id => office.people.find(p => [p.id, p.name.toLowerCase()].includes(String(id ?? 'ben').toLowerCase()) && p.id !== 'you'), nobody = id => `There is no "${String(id).slice(0, 30)}" here. There is Ben, though.`
  return {
    help: () => { console.log(`${HELP.map(([say, does]) => `  ${say.padEnd(25)}${does}`).join('\n')}\n\n  Nothing in here is real, and nothing is saved. A real one, with your team in it: ${globalThis.document?.querySelector('#madeup .go')?.href ?? '/start/'}`) },
    people: () => { console.table?.(office.people.filter(p => p.id !== 'you').map(p => ({ name: p.name, job: p.title, does: p.doing ?? '', is: p.state }))); return `${office.people.length - 1} people and agents. All of them are made up.` },
    ping: id => { const p = who(id), { office: o } = stage; if (!p) return nobody(id); (o?.ping ?? o?.smack)?.call(o, p.id); return `64 bytes from ${p.id}: "Right. Sorry. Now."` },
    smack: id => { const p = who(id); if (!p) return nobody(id); stage.office?.smack?.(p.id); return `1 rubber chicken transmitted, 1 received, 0% loss. ${p.name} is fine.` },
    hour: h => { const { house } = stage; if (!['day', 'evening'].includes(h) || !house?.hour) return "It is 'day' or 'evening' here. Nobody works at night."; (house.change ?? house.hour).call(house, h, house.change ? 0.9 : 1); return h === 'day' ? 'It is day.' : 'It is evening.' },
    blame: () => 'c0ffee5 (wrench 2026-03-14 03:14)  // temporary',
    raise: () => { office.gift('you', 1000, 'A raise. Nobody asked'); office.tell(['scores']); return `You have ${office.by.get('you').books.coins.toLocaleString('en')} coins. We tell nobody.` },
    cheat: () => { const f = office.flight; if (f.next) return 'It builds already. Look out of the window.'; f.fuel = Math.max(f.fuel, f.goal); office.tell(['flight']); return 'The bar is full. That was no work at all, and wrench saw it. Now press Build.' }
  }
}
export function greet(stage, office) { globalThis.office = Object.freeze(commands(stage, office)); console.log(`%c${HOUSE}`, 'color:#c9803f;font:12px/1.25 ui-monospace,Menlo,Consolas,monospace') }

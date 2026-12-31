// SPDX-License-Identifier: Apache-2.0
// A public repository as an office: the first thing its page runs (page.mjs, repo: true). Its address is the one of GitHub with our name in it.
//   /acme/rocket, and whatever stands behind it there, or /repo/?repo=acme/rocket       ?as=ada   the visitor is one of them, and sees who waits for them
//   ?calm, ?peek   as in the demo (start.js). The page itself is at /repo/ (web/tools/serve.mjs: only there, with ?repo=)
import { Link } from '../link/link.js'
import { name, open, sorry } from '../opening.js'
import { goesOn, look, repoIn, wayTo } from './github.js'
import { RepoOffice } from './repo-office.js'
import { Sign } from './sign.js'
const ask = new URLSearchParams(location.search), $ = id => document.getElementById(id), own = location.pathname.startsWith('/repo/'), wanted = repoIn(own ? ask.get('repo') : location.pathname) // (at its own address a repository is the one in the address, whatever stands behind the question mark)
const clock = t => new Date(t).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const WHY = {
  'not-public': () => 'There is no public repository with this name. Is it spelled right? A private one needs an office of your own: then it stays between you and GitHub.',
  'used-up': ({ resets, soon }) => `GitHub answers only so many questions for one internet connection, and yours has none left.${soon ? ' Try it again in a minute.' : goesOn({ resets }) ? ` It goes on at ${clock(goesOn({ resets }))}.` : ''}`,
  unreachable: () => 'GitHub does not answer just now. Try it again in a moment.',
  broken: () => 'Something went wrong while this office opened. Try it again, or open another repository.'
}
const closed = (why, more = {}) => { document.body.classList.add('no-repo', why === 'broken' ? 'unreachable' : why); sorry(WHY[why](more)) }
// another repository: a name, or an address of GitHub, however one has it
for (const form of document.querySelectorAll('[data-repo]')) form.addEventListener('submit', e => { e.preventDefault(); const to = repoIn(form.repo.value), no = form.querySelector('.no'); no.textContent = to ? '' : 'Write it like this: owner/repo'; if (to) location.assign(own && ask.has('repo') ? `?repo=${to}` : wayTo(to)); else form.repo.focus() })
async function begin() {
  if (!wanted) { name('Your repository, as an office'); document.body.classList.add('no-repo'); return sorry('') }
  document.title = `${wanted} as an office`; name(wanted); let data; try { data = await look(wanted) } catch (e) { if (!WHY[e.why]) throw e; return closed(e.why, e) }
  const office = new RepoOffice(data, { as: ask.get('as'), calm: ask.has('calm') }), link = new Link({ fetch: office.fetch, WebSocket: office.WebSocket, origin: location.origin }); if (ask.has('peek')) globalThis.repoOffice = office
  try { if (!sessionStorage.getItem('tower.at')) localStorage.removeItem('tower.came') } catch { /* a browser that keeps nothing: it plays anyway */ }
  name(data.name); await link.open(); const stage = await open(link); if (stage) { called(data); who(data); part(data); new Sign(stage) } // (this order: the sign keeps the keys that are pressed on it to itself, and its words)
}
// which repository this is: on the sign, and on its card
function called({ name }) { const line = $('madeup-what').children[1], text = $('madeup-text'); line.replaceChildren(name, document.createElement('br'), line.textContent.split('. ').at(-1).trim()); line.title = name; text.textContent = text.textContent.replace('this repository', name) }
// GitHub has not said everything: the sign says so, and until when, if it is because of the sixty questions
function part({ part, left, resets }) {
  if (!part) return; const on = goesOn({ left, resets }), till = on ? clock(on) : '', p = $('repo-part'), again = document.createElement('a'); again.href = ''; again.textContent = till ? `Open it again after ${till}.` : 'Open it again.'
  p.append(`This is only a part. ${till ? `GitHub has no more answers for your internet connection until ${till}.` : 'GitHub did not answer everything.'} Who waits for whom is missing. `, again); p.hidden = false; const [tag, line] = $('madeup-what').children; tag.textContent = 'Not all'; line.textContent = till ? `GitHub answers again at ${till}.` : 'GitHub did not answer everything.'
}
// "Are you one of them?": then the page opens again, with their own desk (the answers of GitHub are still here)
function who(data) {
  const pick = $('repo-me'), l = data.people.filter(p => !p.agent).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1), me = ask.get('as')?.toLowerCase() ?? ''; if (!l.length) return
  pick.append(new Option('No, just a guest', ''), ...l.map(p => new Option(p.name, p.id))); pick.value = l.some(p => p.id === me) ? me : ''; pick.closest('p').hidden = false
  // (typing a name in a closed list chooses another one with each letter: it goes there at Enter, or when one stops. Esc, or going to another field, takes it back)
  let key = -9e9, soon = 0; const is = pick.value, wait = () => { clearTimeout(soon); soon = setTimeout(go, 1200) }, back = () => { clearTimeout(soon); soon = 0; pick.value = is }
  addEventListener('keydown', e => { if (e.target !== pick) return; key = e.timeStamp; if (soon) ({ Enter: go, Escape: back }[e.key] ?? wait)() }, true)
  pick.addEventListener('change', e => { if (e.timeStamp - key < 1500) wait(); else go() }); pick.addEventListener('blur', () => { if (soon) back() })
  function go() { clearTimeout(soon); const u = new URL(location.href); if (pick.value) u.searchParams.set('as', pick.value); else u.searchParams.delete('as'); location.assign(u) }
}
begin().catch(e => { console.error(e); if (!document.body.classList.contains('open')) closed('broken') })

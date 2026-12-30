// SPDX-License-Identifier: Apache-2.0
// A public repository as an office: the first thing its page runs (page.mjs, repo: true). Its address is the one of GitHub with our name in it.
//   /acme/rocket, and whatever stands behind it there, or /repo/?repo=acme/rocket       ?as=ada   the visitor is one of them, and sees who waits for them
//   ?calm, ?peek   as in the demo (start.js). The page itself is at /repo/ (web/tools/serve.mjs: only there, with ?repo=)
import { Link } from '../link/link.js'
import { name, open, sorry } from '../opening.js'
import { look, repoIn, wayTo } from './github.js'
import { RepoOffice } from './repo-office.js'
import { Sign } from './sign.js'
const ask = new URLSearchParams(location.search), $ = id => document.getElementById(id), own = location.pathname.startsWith('/repo/'), wanted = repoIn(own ? ask.get('repo') : location.pathname) // (at its own address a repository is the one in the address, whatever stands behind the question mark)
const clock = t => new Date(t).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const WHY = {
  'not-public': () => 'GitHub does not show a repository with this name to everybody. Is it private? Then an office of your own is the way: it stays between you and GitHub.',
  'used-up': ({ resets }) => `GitHub answers only so many questions an hour for one internet connection, and yours has none left.${resets > Date.now() ? ` It goes on at ${clock(resets)}.` : ''}`,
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
  name(data.name); await link.open(); const stage = await open(link); if (stage) { new Sign(stage); who(data) }
}
// "Are you one of them?": then the page opens again, with their own desk (the answers of GitHub are still here)
function who(data) {
  const pick = $('repo-me'), l = data.people.filter(p => !p.agent).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1), me = ask.get('as')?.toLowerCase() ?? ''; if (!l.length) return
  pick.append(new Option('No, just a guest', ''), ...l.map(p => new Option(p.name, p.id))); pick.value = l.some(p => p.id === me) ? me : ''; pick.closest('p').hidden = false
  // (typing a name in a closed list chooses another one with each letter: it goes there when one stops)
  let key = -9e9, soon; pick.addEventListener('keydown', e => { key = e.timeStamp; if (e.key === 'Enter' && soon) { clearTimeout(soon); go() } }); pick.addEventListener('change', e => { clearTimeout(soon); soon = setTimeout(go, e.timeStamp - key < 1500 ? 1200 : 0) })
  function go() { const u = new URL(location.href); if (pick.value) u.searchParams.set('as', pick.value); else u.searchParams.delete('as'); location.assign(u) }
}
begin().catch(e => { console.error(e); if (!document.body.classList.contains('open')) closed('broken') })

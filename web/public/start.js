// SPDX-License-Identifier: Apache-2.0
// The first thing the page runs: who are we, which office is this? Then the tower of that office opens.
//   ?as=ada      in a test office that lets everybody choose: who one is
//   ?plan=small  a made-up tower without any office (small, normal, huge)
import { Link } from './link/link.js'
import { run } from './office/main.js'
const ask = new URLSearchParams(location.search), $ = id => document.getElementById(id)
async function begin() {
  if (ask.has('plan')) return run(null); const link = new Link({ as: ask.get('as') })
  try { await link.open() } catch (e) { if (link.state === 'signed-out') return link.signIn(); $('oops').textContent = link.state === 'gone' ? 'This office is not here any more.' : link.state === 'forbidden' ? 'This office does not know you yet. Ask a colleague to invite you.' : e.status ? `The office does not answer. ${e.message}` : 'The office does not answer. Try again in a moment.'; document.body.classList.add('failed'); return }
  // whose tower it is, while it opens
  const { name } = link.feed.office ?? {}; if (name) { $('whose').textContent = name; $('whose').classList.add('on') }
  return run(link)
}
begin()

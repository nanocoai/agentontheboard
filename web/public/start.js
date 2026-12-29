// SPDX-License-Identifier: Apache-2.0
// The first thing the page runs: who are we, which office is this? Then that office opens, as a house or as the Tower (opening.js).
//   ?as=ada      in a test office that lets everybody choose: who one is
//   ?look=house  or tower: whatever this device would show
//   ?plan=small  a made-up tower without any office (small, normal, huge)
import { Link } from './link/link.js'
import { name, open, sorry } from './opening.js'
import { inHouse } from './screens/looks.js'
const ask = new URLSearchParams(location.search)
async function begin() {
  if (ask.has('plan') && !inHouse()) return open(null); const link = new Link({ as: ask.get('as') })
  try { await link.open() } catch (e) { if (link.state === 'signed-out') return link.signIn(); return sorry(link.state === 'gone' ? 'This office is not here any more.' : link.state === 'forbidden' ? 'This office does not know you yet. Ask a colleague to invite you.' : e.status ? `The office does not answer. ${e.message}` : 'The office does not answer. Try again in a moment.') }
  // whose office it is, while it opens
  if (link.feed.office?.name) name(link.feed.office.name); return open(link)
}
begin()

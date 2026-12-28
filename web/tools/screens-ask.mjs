// SPDX-License-Identifier: Apache-2.0
// Somebody asks somebody on the board of the test office, as with the real page:
//   node web/tools/screens-ask.mjs ben ada "Can we ship the new search today?" "The tests are green."      (ada,cleo for two people)
import { Link } from '../public/link/link.js'
const [from = 'ben', to = 'ada', title = 'Can we ship the new search today?', body = 'The tests are green and the page is twice as fast. I only need your **yes**.'] = process.argv.slice(2)
const link = new Link({ base: process.env.OFFICE ?? 'http://localhost:4320', as: from }); await link.discover(); await link.snapshot(); const r = await link.board.post({ title, body, ask: to ? to.split(',') : [] }); console.log((r.thread ?? r).id); process.exit(0)

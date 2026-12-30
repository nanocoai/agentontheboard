// SPDX-License-Identifier: Apache-2.0
// The pages of the office that the tower does not have itself: inviting people, connecting tools and AI agents, and the yes to the
// World table (only where a service hosts the office). They open beside the tower, in a tab of their own. A door that is not for this
// person is null.
// A service that hosts offices has one page for each, with a step for everything there is to set up: whoever runs the office comes out
// right at that step (?at=…). Everybody else finds the invite link there (#invite), and so does whoever runs a club or a class: their
// pages have no such steps.
import { h } from './dom.js'
export const doors = link => {
  const { about, admin } = link, page = about?.invite ?? null, steps = page && about.office?.world?.theme === 'office', step = (name, own) => { if (!steps) return own; const u = new URL(page, link.origin); u.hash = ''; u.searchParams.set('at', name); return u.href }, desk = admin ? link.at('/admin') : null
  return { invite: admin ? step('team', page ?? link.at('/join')) : page, tools: admin ? step('github', desk) : null, agents: admin ? step('agents', desk) : null, admin: desk, table: admin && link.feed?.office?.links?.world_join || null }
}
export const outside = (what, href, props, ...inside) => h(what, { href, target: '_blank', rel: 'noopener noreferrer', ...props }, ...inside)

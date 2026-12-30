// SPDX-License-Identifier: Apache-2.0
// The pages of the office that the tower does not have itself: inviting people, connecting tools and AI agents, and the yes to the
// World table (only where a service hosts the office). They open beside the tower, in a tab of their own. A door that is not for this
// person is null.
import { h } from './dom.js'
export const doors = link => ({ invite: link.about?.invite ?? (link.admin ? link.at('/join') : null), tools: link.admin ? link.at('/admin') : null, table: link.admin && link.feed?.office?.links?.world_join || null })
export const outside = (what, href, props, ...inside) => h(what, { href, target: '_blank', rel: 'noopener noreferrer', ...props }, ...inside)

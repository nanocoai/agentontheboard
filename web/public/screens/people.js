// SPDX-License-Identifier: Apache-2.0
// What all screens ask about the people of the office: who is who, how one calls them, what the feed says about them.
import { bdi } from './dom.js'
import { first } from './words.js'
export class Folk {
  constructor(link, you = true) { this.link = link; this.you = you /* false on the wall: a TV speaks to everybody */; this.look() }
  // after each new feed: first names that two people share are no names
  look() { const many = new Map(); for (const p of this.link.feed?.people ?? []) { const f = first(p.name).toLowerCase(); many.set(f, (many.get(f) ?? 0) + 1) } this.many = many }
  of(id) { return this.link.person(id) ?? (id === '_game_master' ? { id, name: 'Game Master', kind: 'staff' } : null) }
  // what one calls somebody in a sentence
  name(p, whole = false) { p = typeof p === 'string' ? this.of(p) ?? { name: p } : p; if (!p) return 'somebody'; if (p.id === this.link.me && !whole && this.you) return 'you'; const f = first(p.name); return whole || (this.many.get(f.toLowerCase()) ?? 0) > 1 ? p.name : f }
  say(p, whole) { return bdi(this.name(p, whole)) }
  // which side somebody is on: an agent works for its owner
  side(id) { return this.link.person(id)?.owner ?? id }
  agents(id) { return (this.link.feed?.people ?? []).filter(p => p.owner === id) }
  // Whoever has the tower open in front of them is around, whatever their work says; and whoever reads this surely is.
  is(id) { const p = this.link.feed?.presence?.[id] ?? { state: 'offline' }; return (p.watching || id === this.link.me) && !['working', 'around'].includes(p.state) ? { ...p, state: 'around', here: true } : p }
  awake(id) { return ['working', 'around'].includes(this.is(id).state) }
  doing(id) { const p = this.is(id); return p.task?.title ?? p.activity ?? '' }
  wing(p) { return this.link.feed?.office?.layout?.wings?.find(w => w.id === (p?.wing ?? this.link.person(p?.owner)?.wing))?.name ?? '' }
  // may I still say hello to them with a gift?
  // a wave is for somebody who looks at the tower right now, and for robots that never sleep
  sees(p) { return p?.kind === 'agent' || !!this.link.feed?.presence?.[p?.id]?.watching }
  fresh(p) { return !!p?.new_until && Date.parse(p.new_until) > this.link.now && p.id !== this.link.me && p.kind !== 'agent' }
  // did I say it already? The office allows one gift from me to each of them: the feed knows, or an answer said so
  hi = new Set()
  greeted(p) { const { link } = this, bare = t => (t ?? '').replace(/[\u2066-\u2069]/g, ''), to = r => bare(r.text).split(' hello to ')[1]; return this.hi.has(p.id) || !!link.feed.events?.some(e => e.kind === 'hello' && e.actor === link.me && e.targets?.includes(p.id)) || !!link.score()?.history?.some(r => r.rule === 'hello_given' && [p.name, this.name(p)].includes(to(r))) }
}

// SPDX-License-Identifier: Apache-2.0
// Some assembly required: big furniture comes in a box, and every piece of work that somebody finishes puts one part in. The office counts what came
// (feed.homes[person].kits, server/src/kits.ts). In my own room I put the parts in by hand (home/kits.js shows it), so this browser remembers how many I did. One that remembers
// nothing sees all of them in their place.
const key = link => `kits ${link.me}`, told = link => link.feed?.homes?.[link.me]?.kits ?? {}, mine = (link, id) => !!link.feed?.shop?.inventory?.[link.me]?.owned?.includes(id)
const keep = ({ link, settings }, id, what) => { const all = { ...settings.seen(key(link)) }; if (what) all[id] = what; else delete all[id]; settings.see(key(link), all) }
/** How one sees a thing: { has, needs, waits }, or null when it is whole. came: [has, needs] of the office, or nothing: all of them. put: [how many I put in, needs], or nothing: all that came. */
export function built(came, put) { const needs = came?.[1] ?? put?.[1] ?? 0, here = came?.[0] ?? needs, has = Math.min(put?.[0] ?? here, here); return has < needs ? { has, needs, waits: here - has } : null }
/** What I still put together, first the one that gets the next part (next): [{ id, has, needs, waits, next }]. */
export function myKits({ link, settings }, now = Date.now()) {
  const came = told(link), put = settings.seen(key(link)) || {}, [next] = Object.keys(came), l = []
  for (const id of new Set([...Object.keys(put).filter(id => !came[id]), ...Object.keys(came)])) { const fresh = put[id]?.[2] > now, k = came[id] || fresh || mine(link, id) ? built(came[id] ?? (fresh ? [0, put[id][1]] : null), put[id]) : null; if (k) l.push({ id, ...k, next: id === next }) } return l
}
/** How many parts wait for my hands. */
export const waiting = s => s.link.me && s.link.feed?.homes ? myKits(s).reduce((n, k) => n + k.waits, 0) : 0
/** I bought it a second ago: it is in its box. (The office says so, too, in a moment.) */
export const boxed = (s, id, needs) => keep(s, id, [0, needs, Date.now() + 15_000])
/** I put one part in. */
export const putIn = (s, id) => { const [n, needs] = s.settings.seen(key(s.link))?.[id] ?? []; if (needs) keep(s, id, [n + 1, needs]) }
/** I look at my room: what this browser does not know yet counts as put in, and what stands is forgotten. */
export function note(s, now = Date.now()) {
  const { link, settings } = s, came = told(link), put = settings.seen(key(link)) || {}
  for (const [id, k] of Object.entries(came)) if (!put[id]) keep(s, id, k); else if (put[id].length > 2) keep(s, id, put[id].slice(0, 2))
  for (const [id, [n, needs, fresh = 0]] of Object.entries(put)) if (!came[id] && fresh <= now && (n >= needs || !mine(link, id))) keep(s, id, null)
}
/** The last part of a thing came while I was somewhere else in the office: one line says so. */
export function arrived(s) {
  const { link } = s, came = told(link), was = s.kits_; s.kits_ = came; if (!was || s.tv || s.ui?.at === link.me) return
  for (const id of Object.keys(was)) if (!came[id] && mine(link, id)) { const name = link.feed.shop.homes?.things?.find(t => t.id === id)?.name ?? id; s.toast({ icon: 'cube', tone: 'good', long: 11_000, text: built(null, s.settings.seen(key(link))?.[id]) ? `All parts of “${name}” are here. Put them in.` : `“${name}” stands in your room.`, show: ['home', {}] }) }
}

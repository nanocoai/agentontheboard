// SPDX-License-Identifier: Apache-2.0
// Which drawings (SVG) become a logo. A few letters can keep a browser busy for minutes: a part made of ten parts of ten parts, a thousand
// masks. The office takes no such drawing and writes each one anew, letter by letter (server/src/looks/svg.ts), so one that comes from there
// looks exactly like this: shapes, gradients, clip paths, text. Whatever looks otherwise is not from there, and is not drawn.
const TAG = /<(svg|g|defs|clipPath|linearGradient|radialGradient|stop|path|rect|circle|ellipse|line|polyline|polygon|text|tspan)((?: [\w:-]+="[^"<>]*")*)\/?>|<\/\w+>|[^<>&]+|&(?:amp|lt|gt|quot);/y, HEAVY = /(?:^|[\s";])(?:on\w*|filter|mask|marker[\w-]*|stroke-dasharray|mix-blend-mode)\s*(?:=|:)|url\((?!#)|href="(?!#)|&(?!(?:amp|lt|gt|quot);)/i
/** Whether a drawing of others may be drawn. text: the whole file */
export function harmless(text) {
  if (text.length > 100_000) return false; const long = new Map(), uses = []; let work = text.length, at = 0, parts = 0, open = null
  while (at < text.length) {
    TAG.lastIndex = at; const m = TAG.exec(text); if (!m) return false; const [all, name, more] = m; if (name) { if (++parts > 5000 || HEAVY.test(more)) return false; for (const [, id] of more.matchAll(/(?:url\(|href=")#([^)"]+)/g)) uses.push(id); work += (more.match(/clip-path|opacity/g)?.length ?? 0) * 1000; if (/Path|Grad/.test(name)) open = [/ id="([^"]+)"/.exec(more)?.[1], at] }
    at += all.length; if (open && (/^<\/\w*(Path|Gradient)/.test(all) || name && all.endsWith('/>') && /Path|Grad/.test(name))) { long.set(open[0], at - open[1]); open = null }
  }
  for (const id of uses) work += long.get(id) ?? 0; return parts > 1 && work < 400_000
}
/** And one of one's own: any drawing, but none that is a few letters in the file and endless on the screen. root: its first element */
export function endless(root) { const named = new Map(), done = new Map(), under = new Set(); for (const e of root.querySelectorAll('[id]')) named.set(e.id, e); const count = e => { if (done.has(e)) return done.get(e); if (under.has(e) || under.size > 400) return Infinity; under.add(e); let n = 1 + (e.getAttribute('d')?.length ?? 0) / 100; for (const c of e.children) n += count(c); if (e.localName === 'use') { const o = named.get((e.getAttribute('href') ?? e.getAttribute('xlink:href') ?? '').slice(1)); if (o) n += count(o) } under.delete(e); done.set(e, n); return n }; return count(root) > 40_000 }

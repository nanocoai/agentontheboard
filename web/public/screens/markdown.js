// SPDX-License-Identifier: Apache-2.0
// Markdown of the board as a tree of plain arrays, never as HTML: ['p', {}, 'Red or ', ['strong', {}, 'blue'], '?'].
// dom.js makes real elements of it, so nothing that somebody wrote can become part of the page. The rules are the ones of
// the board's own page (server/src/board/markdown.ts): paragraphs, headings, lists, quotes, code, emphasis, @-mentions,
// links to https, http and mailto; a picture becomes a link to its address, so nothing from another site ever loads.
const FENCE = /^\s{0,3}(`{3,}|~{3,})/, HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/, RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/, QUOTE = /^\s{0,3}>\s?/, UL = /^\s{0,3}[-*+]\s+/, OL = /^\s{0,3}\d{1,9}[.)]\s+/, MOST = 200
export function safeUrl(raw) { const s = String(raw).trim(); if (!/^(?:https?:\/\/|mailto:)/i.test(s)) return null; try { const u = new URL(s); return ['https:', 'http:', 'mailto:'].includes(u.protocol) ? u.href : null } catch { return null } }
// a heading may end with the signs it began with: "## Plan ##". By hand: an expression for it takes seconds for a long run of spaces
export const closed = s => { s = s.trimEnd(); let n = s.length; while (n && s[n - 1] === '#') n--; return n < s.length && (!n || /\s/.test(s[n - 1])) ? s.slice(0, n).trimEnd() : s }
const link = (url, ...inside) => ['a', { href: url, rel: 'nofollow noopener noreferrer', target: '_blank' }, ...inside]
const TELL = [
  [/`([^`\n]+)`/g, m => ['code', {}, m[1]]],
  [/(!?)\[([^[\]\n]{0,300})\]\(((?:[^()\s]|\([^()\s]{0,200}\)){1,2000})\)/g, (m, go) => { const url = go.left > 0 ? safeUrl(m[3]) : null, text = m[2] || (m[1] ? 'image' : m[3]); if (!url) return text; go.left--; return link(url, ...go(text), ...m[1] ? [' (image)'] : []) }],
  [/(?<=^|[\s(])https?:\/\/[^\s<>"']+/gi, (m, go) => { let s = m[0], end = s.length; while (end > s.indexOf('//') + 3 && '.,;:!?)'.includes(s[end - 1])) end--; const url = go.left > 0 ? safeUrl(s.slice(0, end)) : null; if (!url) return s; go.left--; return [null, link(url, s.slice(0, end)), s.slice(end)] }],
  [/\*\*([^*\n]+?)\*\*/g, (m, go) => ['strong', {}, ...go(m[1])]], [/(?<!\w)__([^_\n]+?)__(?!\w)/g, (m, go) => ['strong', {}, ...go(m[1])]],
  [/(?<![*\w])\*([^*\n]+?)\*(?![*\w])/g, (m, go) => ['em', {}, ...go(m[1])]], [/(?<!\w)_([^_\n]+?)_(?!\w)/g, (m, go) => ['em', {}, ...go(m[1])]],
  [/~~([^~\n]+?)~~/g, (m, go) => ['del', {}, ...go(m[1])]], [/(?<![\w@/.&-])@([a-z0-9][a-z0-9_-]*)(?![\w-])/gi, m => ['at', { id: m[1].toLowerCase() }, m[0]]]
]
// one line of text → what stands in it. `left`: how many links one post may still make.
export function inline(text, room = { left: MOST }, deep = 0) {
  if (deep > 4) return [text]; const out = [], next = TELL.map(() => undefined), go = s => inline(s, room, deep + 1); Object.defineProperty(go, 'left', { get: () => room.left, set: v => { room.left = v } }); let at = 0
  for (;;) {
    let best = -1; TELL.forEach(([re], i) => { if (next[i] === undefined || next[i] && next[i].index < at) { re.lastIndex = at; next[i] = re.exec(text) } if (next[i] && (best < 0 || next[i].index < next[best].index)) best = i })
    if (best < 0) break; const m = next[best], made = TELL[best][1](m, go); if (m.index > at) out.push(text.slice(at, m.index)); if (made[0] === null && Array.isArray(made)) out.push(...made.slice(1).filter(Boolean)); else out.push(made); at = m.index + m[0].length
  }
  if (at < text.length) out.push(text.slice(at)); return out
}
const lines = (l, room) => l.flatMap((s, i) => i ? [['br', {}], ...inline(s, room)] : inline(s, room))
const starts = l => [FENCE, HEADING, RULE, QUOTE, UL, OL].some(re => re.test(l))
export function markdown(source, room = { left: MOST }, deep = 0) {
  const all = String(source ?? '').replace(/\u0000/g, '\ufffd').replace(/\r\n?|[\u2028\u2029]/g, '\n').split('\n'), out = []; let i = 0
  while (i < all.length) {
    const l = all[i]; let m; if (!l.trim()) { i++; continue }
    if (m = FENCE.exec(l)) { const body = []; for (i++; i < all.length && !all[i].trimStart().startsWith(m[1]); i++) body.push(all[i]); i++; out.push(['pre', {}, ['code', {}, body.join('\n')]]); continue }
    if (m = HEADING.exec(l)) { const text = closed(m[2]).trim(); out.push(['h' + Math.min(6, m[1].length + 2), {}, ...inline(text, room)]); i++; continue }
    if (RULE.test(l)) { out.push(['hr', {}]); i++; continue }
    if (QUOTE.test(l) && deep < 3) { const q = []; for (; i < all.length && QUOTE.test(all[i]); i++) q.push(all[i].replace(QUOTE, '')); out.push(['blockquote', {}, ...markdown(q.join('\n'), room, deep + 1)]); continue }
    if (UL.test(l) || OL.test(l)) {
      const re = UL.test(l) ? UL : OL, items = []; while (i < all.length && re.test(all[i])) { const item = [all[i].replace(re, '')]; for (i++; i < all.length && all[i].trim() && !starts(all[i]) && /^\s{2,}/.test(all[i]); i++) item.push(all[i].trim()); items.push(['li', {}, ...lines(item, room)]) }
      out.push([re === UL ? 'ul' : 'ol', {}, ...items]); continue
    }
    const p = [l.trim()]; for (i++; i < all.length && all[i].trim() && !starts(all[i]); i++) p.push(all[i].trim()); out.push(['p', {}, ...lines(p, room)])
  }
  return out
}
// the first words of a post, without any marks: for a list
export const plain = (source, most = 160) => { const say = n => typeof n === 'string' ? n : n[0] === 'br' ? ' ' : n.slice(2).map(say).join(''), t = markdown(String(source ?? '').slice(0, most * 4)).map(say).join(' ').replace(/\s+/g, ' ').trim(); return t.length > most ? t.slice(0, most - 1).trimEnd() + '…' : t }

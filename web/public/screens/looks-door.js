// SPDX-License-Identifier: Apache-2.0
// The door to the designer. Everybody gets only these lines; the designer itself, its drawings and its styles come when somebody opens it.
import { h, icon, style } from './dom.js'
import { Panel } from './panel.js'
let real = null, coming = null, failed = 0
const styled = () => style(new URL('looks-design.css', import.meta.url).href)
const bring = () => coming ??= Promise.all([import('./looks-design.js'), styled()]).then(([m]) => { real = m.Design }).catch(e => { coming = null; throw e })
/** Whom one may design here: oneself, and an AI agent of one's own (an admin: also those that belong to nobody). */
export const mayDesign = (link, p) => !!p && !!link.has('looks') && link.can('look') && (p.id === link.me || p.owner === link.me || link.admin && p.kind === 'agent' && !p.owner)
/** What this office takes from people: { logos, models }. An admin can switch either off. */
export const takes = link => { const l = link.feed?.office?.looks; return { logos: l?.logos !== false, models: l?.models !== false } }
/** An admin sees this on somebody's card who has a look of their own: it can be taken away. Nobody else sees it. */
export function takeAway(s, p) {
  const { link } = s, l = p?.avatar?.look; if (!l || !link.admin || !link.has('looks') || !link.can('look') || p.id === link.me || p.owner === link.me) return null
  const sure = s.sure_ === p.id, what = [l.logo && 'logo', l.model && '3D model'].filter(Boolean).join(' and ') || 'colours'
  const go = async e => {
    if (!sure) { s.sure_ = p.id; s.sureAt = performance.now(); clearTimeout(s.unsure); s.unsure = setTimeout(() => { s.sure_ = null; s.soon() }, 5000); s.sound('tick'); return s.soon() }
    if (performance.now() - s.sureAt < 500) return /* a double click is no yes */; clearTimeout(s.unsure); s.sure_ = null; const r = await s.ask_(`look ${p.id}`, e.currentTarget, () => link.act('look', { person: p.id, look: null })); if (r.ok) s.toast({ icon: 'brush', raw: true, text: `${p.name} has the look that the office gave again.` })
  }
  return h('section.block', { key: 'look' }, h('div.pref', h('div.main', h('b', 'A look of their own'), h('small', `With their own ${what}. You are an admin: you can take it away.`)), h('button.btn.dark.small', { onclick: go }, sure ? 'Press again' : 'Take it away')))
}
/** Whoever drops a file anywhere on the page: a picture becomes their logo, a 3D model their body. The designer opens with it (looks-design.js: takes). */
export function drops(s) {
  const { link } = s, files = e => [...(e.dataTransfer?.types ?? [])].includes('Files'), who = () => s.panel?.name === 'design' ? s.panel.id ?? link.me : link.me, may = () => { const t = takes(link); return !s.tv && link.me && s.office.stage?.looks && (t.logos || t.models) && mayDesign(link, s.folk.of(who())) }, words = h('span'), sign = h('div.drop-here', { hidden: true, 'aria-hidden': 'true' }, h('p', icon('brush'), words)); let gone = 0
  const on = e => { if (!files(e)) return; e.preventDefault(); const ok = may(); e.dataTransfer.dropEffect = ok ? 'copy' : 'none'; if (!ok) return; const t = takes(link), mine = who() === link.me, say = [t.logos && `a picture becomes ${mine ? 'your' : 'its'} logo`, t.models && `a 3D model becomes ${mine ? 'you' : 'its body'}`].filter(Boolean).join(', '); words.textContent = `Let go: ${say}`; if (!sign.isConnected) s.el.append(sign); sign.hidden = false; clearTimeout(gone); gone = setTimeout(() => { sign.hidden = true }, 400) }
  const drop = e => { if (!files(e)) return; e.preventDefault(); sign.hidden = true; const [file] = e.dataTransfer.files; if (file && may()) s.show('design', { id: who(), file }, { root: true }) }
  for (const [name, f] of [['dragenter', on], ['dragover', on], ['drop', drop]]) addEventListener(name, f); return () => { for (const [name, f] of [['dragenter', on], ['dragover', on], ['drop', drop]]) removeEventListener(name, f) }
}
export class Design extends Panel {
  sign = 'brush'; look = 'design'; title = 'My look'
  constructor(s, data) { super(s, data); if (real) return new real(s, data); bring().then(() => { if (s.panel === this) { s.stack[s.stack.length - 1] = Object.assign(new real(s, data), { name: 'design' }); s.panel.open(); s.redraw() } }).catch(() => { this.gone = ++failed; this.soon() }) }
  draw() { return [h('div.empty', { key: 'wait' }, icon('brush'), !this.gone ? 'One moment …' : this.gone < 2 ? 'This did not arrive. Close it and open it again.' : 'This still did not arrive.', this.gone > 1 && h('button.btn', { onclick: () => location.reload() }, 'Load the page again'))] /* (why: home.js, enter) */ }
}

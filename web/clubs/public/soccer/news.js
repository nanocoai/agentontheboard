// SPDX-License-Identifier: Apache-2.0
// What the ring says while nobody plays: the boards of light round the pitch and the two round boards at its open sides tell what there is
// to know about this club today. Everything comes from the club; nothing here is ever a reproach.
const { max, min } = Math, up = t => String(t ?? '').toLocaleUpperCase(), count = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`
// when is the next match? In words of this page's own language and clock
export function when(at, now) {
  const d = new Date(at), t = new Date(now), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), days = Math.round((day(d) - day(t)) / 864e5), clock = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return days === 0 ? `today ${clock}` : days === 1 ? `tomorrow ${clock}` : days < 7 ? `${d.toLocaleDateString('en', { weekday: 'long' })} ${clock}` : d.toLocaleDateString('en', { day: 'numeric', month: 'long' })
}
export class News {
  constructor(stage) { Object.assign(this, { stage, told: '', left: 0 }) }
  // eight things, once round the ring; the most important ones stand where one looks when the page opens
  lines() {
    const { club, teams } = this.stage; if (!club) return null; const { tank, fixture } = club, { now } = club, live = fixture?.live, next = fixture?.next, last = fixture?.last, here = club.here.size, left = max(0, tank.goal - tank.fuel), name = up(club.name) || 'OUR CLUB'
    const cup = !tank.on ? 'GOOD TO SEE YOU' : tank.phase === 'countdown' ? 'CUP NIGHT IS NOW' : tank.phase === 'ready' ? 'SOLD OUT   WHO WHISTLES?' : left === 1 ? 'ONE MINUTE TO CUP NIGHT' : `${left} MINUTES TO CUP NIGHT`
    const match = live ? 'THE MATCH IS ON' : next?.at ? `NEXT MATCH ${up(when(next.at, now))}` : tank.on ? 'MOVE AND FILL THE STANDS' : 'EVERY STEP MAKES YOU FASTER', turned = last?.home?.id === teams.all[1].id, told = l => turned ? [...l].reverse() : l, result = last?.score ? { score: told(last.score), names: told([last.home?.name, last.away?.name]) } : { score: null }
    return [name, cup, match, result, here > 1 ? up(`${here} of us are here`) : 'RUN  JUMP  SHOOT', name, cup, 'FLY OVER THE SKY']
  }
  // the round boards in the middle: one big word, one small
  title() {
    const { club } = this.stage; if (!club) return ['', '']; const { tank } = club, left = max(0, tank.goal - tank.fuel); if (!tank.on) return [club.name, club.here.size > 1 ? `${club.here.size} of us are here` : 'over the sky']
    return tank.phase === 'ready' ? ['SOLD OUT', 'who whistles?'] : [count(tank.fuel, 'minute'), left === 1 ? 'one more to Cup Night' : `${left} more to Cup Night`]
  }
  // once a frame. The boards belong to the game as long as somebody plays
  update(dt) {
    const { club, side, axis, live, warming, cup } = this.stage; if (!club || warming) return; if (!live.quiet || cup?.on || cup?.counts) { this.told = ''; return } if ((this.left -= dt) > 0 && this.told) return; this.left = 0.25; axis.share = club.tank.on ? min(1, club.tank.share) : 1; axis.title = this.title(); const l = this.lines(), key = JSON.stringify([l, this.stage.teams.key]); if (key === this.told) return; this.told = key; side.tell(l)
  }
}

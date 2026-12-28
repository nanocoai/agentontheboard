// The page and the light tool of the draft (tools/market.sh) take this file instead of plan.js: with the kinds that are still being built, and with
// ?plan=market a tower for looking at them: floor 0 the lobby, 1 the market, 2 people at work. Everything else stays the same.
import * as real from './plan-real.js'
import { NEW, NEWLIGHTS } from './market-kinds.js'
export * from './plan-real.js'
export const KINDS = { ...NEW, ...real.KINDS }, LIGHTS = { ...NEWLIGHTS, ...real.LIGHTS }
const RING = {
  lobby: [['podium', 2], ['bigboard', 2], ['kitchen', 2], ['patchwall', 1], ['garden', 2], ['play', 2], ['meet', 1]],
  market: [['hats', 2], ['scoredesk', 1], ['wings', 2], ['gallery', 1], ['petshop', 2], ['workshop', 1], ['depot', 2], ['smackbar', 1]]
}
export function plan(size = 'normal', seed = 7) {
  if (size !== 'market') return real.plan(size, seed)
  const p = real.plan('small', seed), ring = (list, from) => { let at = from; return list.map(([want, n], i) => { const kind = KINDS[want] ? want : n > 1 ? 'desks' : 'meet', r = { kind, shop: want, name: KINDS[kind].say, from: at % 12, size: n, people: Math.min(3, KINDS[kind].seats), hue: KINDS[kind].hues[0], seed: 1000 + i * 977 }; at += n; return r }) }
  p.floors[0] = { ...p.floors[0], kind: 'lobby', name: 'Lobby', rooms: ring(RING.lobby, 8) }; p.floors[1] = { ...p.floors[1], kind: 'market', name: 'Market', rooms: ring(RING.market, 1) }; const all = p.floors.flatMap(f => f.rooms); p.rooms = all.length; p.walkers = 14; p.people = all.reduce((a, r) => a + r.people, 0) + 14; return p
}

// SPDX-License-Identifier: Apache-2.0
// Beside the page: works out the light of a room (trace.js) and sends it back as two pictures, one for the floor and the walls, one for the air.
// What comes in: { n: number of the job, make, hour, things, lamps, times, few }; only what has changed.
import { Tracer, airOf, mapOf } from './trace.js'
let t = null
onmessage = ({ data: d }) => {
  if (d.make) t = new Tracer(d.make); if (!t) return
  if (d.hour) t.hour(d.hour); if (d.things) t.fill(d.things); if (d.lamps) t.light(d.lamps)
  const begin = performance.now(); t.go(d.times ?? 2, d.few ?? 1)
  const map = mapOf(t), air = airOf(t); postMessage({ n: d.n, map, air, w: t.w, h: t.h, a: t.a, m: t.m, step: t.step, ms: performance.now() - begin }, [map.buffer, air.buffer])
}

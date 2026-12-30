// SPDX-License-Identifier: Apache-2.0
// The room of the tailor: outfits are sewn here, beside the page, so that the picture does not stop for a needle.
//   in    { body: { id, names, pos, nrm, jnt, wgt, tint, surf, idx } }   the corners of a robot, once for each; of a character of a pack also
//                                                                        uv, away and made (measure.js)
//         { job, what, id, bare, fine }                                  an outfit for this body. bare: without its own hat
//   out   { can: { <outfit>: { full } } }                                what can be sewn; full: it fills the back too
//         { job, suit, crowd: [near, middle, far] }  or  { job, sorry }
import { COSTUMES } from './costumes.js'
import { measure } from './measure.js'
import { Suit, thin } from './tailor.js'
const bodies = new Map()
postMessage({ can: Object.fromEntries(Object.entries(COSTUMES).map(([k, c]) => [k, { full: !!c.full }])) })
onmessage = ({ data: { body, job, what, id, bare, fine } }) => {
  if (body) return bodies.set(body.id, body)
  try {
    const b = bodies.get(id); if (b.made) b.size ??= measure(b); const t = new Suit(id, { fine, made: b.size }); t.bare = bare; COSTUMES[what].make(t); const suit = t.finish(b), crowd = [thin(suit, 0.026, { least: 0.03 }), thin(suit, 0.055, { least: 0.07 }), thin(suit, 0.13, { least: 0.16, plain: true })]; delete suit.piece; delete suit.away
    postMessage({ job, suit, crowd }, [suit, ...crowd].flatMap(o => Object.values(o).filter(v => v?.buffer).map(v => v.buffer)).filter((b, i, l) => l.indexOf(b) === i))
  } catch (e) { postMessage({ job, sorry: e.message }) }
}

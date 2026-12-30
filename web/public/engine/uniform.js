// SPDX-License-Identifier: Apache-2.0
// Numbers for the shaders that are the same for everything in a picture: the light, the time, the fuel. three.js gives every
// object a copy of its own and writes each of them for every picture: 400 objects, 400 times the same light. Here they lie in
// the group of the picture: one copy, written once. A number that belongs to one object (onObjectUpdate) takes `own`.
import { attribute, renderGroup, uniform as own, uniformArray as rows } from 'three/tsl'
export const uniform = (...a) => own(...a).setGroup(renderGroup), uniformArray = (...a) => rows(...a).setGroup(renderGroup)
export { own }
// All four numbers of a corner's list. Of two who ask for the same list, three.js gives the second one what the first one asked for: `normal`
// is three numbers for most, and the fourth would be lost
export const four = name => { const a = attribute(name, 'vec4'); a.getHash = () => `${name}, all four`; return a }

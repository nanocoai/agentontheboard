// SPDX-License-Identifier: Apache-2.0
// The cup that two hold up together in the first sun: polished gold on a dark foot.
import * as T from 'three/webgpu'
import { Fn, mix, normalLocal, normalize, positionLocal, positionWorld, smoothstep, transformNormal, varying, vec3 } from 'three/tsl'
import { mirrored } from '../engine/built.js'
import { gilt } from './gilt.js'
export function makeCup(s) {
  const { light } = s, thing = s.kit.thing('padel-trophy'), m = new T.NodeMaterial(), tall = s.kit.props['padel-trophy'].hi[1], N0 = varying(transformNormal(normalLocal)), y = varying(positionLocal.y)
  m.fragmentNode = Fn(() => { const P = positionWorld, foot = smoothstep(tall * 0.2, tall * 0.17, y), o = gilt(s, P, normalize(N0)); return light.finish(mix(o.gold, vec3(0.06, 0.03, 0.018).mul(o.air.mul(2.4)).add(o.room.add(o.windows.mul(0.3)).mul(o.f.mul(0.7).add(0.05))), foot)) })()
  thing.material = m; m.shadowSide = T.DoubleSide; thing.castShadow = true; mirrored(thing); return thing
}

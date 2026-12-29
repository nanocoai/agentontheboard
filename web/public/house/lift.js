// SPDX-License-Identifier: Apache-2.0
// The cabins of the lift, in the shaft beside the left wall: a floor of walnut, a rail of brass, a warm lamp, a gate that folds.
//   const lift = new Lift(stage, house)          one cabin stands at the lowest floor, its gate is shut
//   lift.put([{ y, open }, …])                   up to four cabins are in this picture: how high their floors are, how far their gates are open (0 to 1)
//   lift.update()                                once in a picture, after house.see()
// Whoever rides stands at CABIN.x, y, CABIN.z (moves.js), with so much room to all sides as it says there.
import * as T from 'three/webgpu'
import { times } from './mesh.js'
import { CABIN } from './moves.js'
const { min, max } = Math
export class Lift {
  constructor(stage, house) {
    Object.assign(this, { stage, house, list: [{ y: 0, open: 0 }], sign: '' }); const g = times(house.shapes.cabin.solid, CABIN.most), m = this.mesh = new T.Mesh(g, house.paint.moving({ lift: true })); m.name = 'the cabins of the lift'; m.frustumCulled = false; m.matrixAutoUpdate = false; house.group.add(m); this.update()
  }
  put(list) { this.list = list }
  update() {
    const { mesh, list } = this, n = min(CABIN.most, list.length), a = mesh.geometry.attributes.spot, sign = list.slice(0, n).map(c => `${c.y.toFixed(4)}:${(c.open ?? 0).toFixed(3)}`).join(); mesh.visible = n > 0; if (sign === this.sign) return; this.sign = sign
    for (let i = 0; i < n; i++) a.setXYZW(i, list[i].y, 0, min(1, max(0, list[i].open ?? 0)), 0); mesh.geometry.instanceCount = n; a.needsUpdate = true
  }
}

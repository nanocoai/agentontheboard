// SPDX-License-Identifier: Apache-2.0
// The ring at home: friends of the club on the grass, full stands behind them, the pitch goes up the walls. Two seconds, for a picture that
// stands still, such as the hub's card of a soccer club:   shoot.mjs grass 2560 1440 16 16
export const sport = 'soccer', secs = 2
export async function begin(k) {
  // from where one sees them at home, a little nearer. In the ring "up" points to its axis
  const { s } = k; k.step(240); const at = s.camera.position.clone(), look = s.camera.getWorldDirection(k.V()), roll = -Math.atan2(at.x, -at.y), p = at.clone().addScaledVector(look, 0.25)
  k.eye(() => ({ at: p.toArray(), to: [p.x + look.x, p.y + look.y, p.z + look.z], fov: 53, roll }))
}

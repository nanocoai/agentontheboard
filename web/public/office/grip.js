// SPDX-License-Identifier: Apache-2.0
// How a thing with a handle lies in the hand of a robot (bone.hand), as [x, y, z, w]. The handle goes where the fist points: a pan or a
// racket lands with its flat side, a hammer with the end of its head.
//   grip('smack-pan')
//   SHOULDER   the arm is beside the body: whoever swings something turns so much (radians), then it comes down in front of them
const FLAT = [0, 0, -Math.SQRT1_2, Math.SQRT1_2], HEAD = [-0.5, -0.5, -0.5, 0.5], ENDS = new Set(['smack-hammer', 'smack-anvil', 'smack-mallet', 'smack-ban'])
export const SHOULDER = 0.7, grip = id => ENDS.has(id) ? HEAD : FLAT

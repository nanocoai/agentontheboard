// SPDX-License-Identifier: Apache-2.0
// What is written on the things of a room: signs, labels, key caps, the notes on the board. All of it stands in one picture, which the page
// paints when a room opens. Where each piece stands is worked out here from its size, the same in the page and in the workshop (tools/home/kit.js).
// After a change in this list the things have to be packed again (node web/tools/home/pack.mjs): their corners know their places in the picture.
export const SIZE = 2048
const LIST = [
  ['todo', 384, 512], ['notfound', 512, 128], ['works', 640, 448], ['donttouch', 448, 224], ['418', 320, 160], ['sideup', 512, 256], ['ctrl', 256, 128], ['alt', 256, 128], ['sofa', 256, 128], ['enter', 256, 256],
  ['hello', 512, 256], ['prod', 320, 128], ['gauge', 192, 192], ['critical', 512, 96], ['sla', 384, 128], ['gc', 128, 128], ['senior', 256, 96], ['pizza', 256, 256], ['dhead', 512, 96], ['deploy', 384, 128],
  ['main', 256, 80], ['typo', 256, 80], ['dontmerge', 256, 80], ['final', 256, 80], ['tests', 256, 80], ['old', 256, 80], ['floppy', 384, 256], ['volt', 128, 128], ['coffee', 384, 128], ['museum', 384, 160],
  ['board', 1024, 480], ['reels', 256, 64], ['keys', 512, 512], ['lake', 384, 128], ['jammed', 256, 160], ['stripes', 256, 64], ['plate', 256, 96], ['wip', 128, 64], ['rug', 512, 512], ['bugs', 256, 96]
]
// rows from above to below, the highest pieces first; a little air between them
export const CELLS = (() => { const all = {}; let x = 4, y = 4, high = 0; for (const [id, w, h] of [...LIST].sort((a, b) => b[2] - a[2] || b[1] - a[1])) { if (x + w + 4 > SIZE) { x = 4; y += high + 8; high = 0 } all[id] = [x, y, w, h]; x += w + 8; high = Math.max(high, h) } if (y + high > SIZE) throw Error('the picture of the prints is full'); return all })()
// a place in a piece (u to the right, v up, 0 to 1) → its place in the picture
export const uvOf = (id, u, v) => { const [x, y, w, h] = CELLS[id]; return [(x + 0.5 + u * (w - 1)) / SIZE, (y + 0.5 + (1 - v) * (h - 1)) / SIZE] }

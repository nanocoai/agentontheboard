// SPDX-License-Identifier: Apache-2.0
// Which parts of the shop belong to a club, in the order of its stand, and where on somebody a thing belongs when the server
// does not say it. (The desks, chairs and rubber chickens of the office stay in the office.)
export const kits = {
  padel: { tabs: ['racket', 'kit', 'wear', 'moves', 'trophies', 'pets'] },
  soccer: { tabs: ['kit', 'fans', 'wear', 'moves', 'trophies', 'pets'] }
}
export const slots = { racket: 'racket', trophies: 'shelf', pets: 'pet', moves: 'celebration' }
// shapes that nobody can buy: they have no picture in the shop
export const GIFTS = ['coin', 'heart']

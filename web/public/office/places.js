// SPDX-License-Identifier: Apache-2.0
// The places of the flights as plain data, worked out from the number of a flight: the same on every screen and on the server.
// The first eight are known to everybody. After them the round begins again, further out: other worlds with names of their own.
// Nothing in here draws anything, so node, the screens and the patches can use it too.
export const KINDS = ['orbit', 'moon', 'mars', 'saturn', 'comet', 'nebula', 'hole', 'galaxy']
const FIRST = [
  ['orbit', 'Orbit', 'Once around the Earth, just in time for the sunrise.'],
  ['moon', 'The Moon', 'Low over the craters, until the Earth comes up.'],
  ['mars', 'Mars', 'Along the longest canyon there is, ahead of a storm of dust.'],
  ['saturn', 'Saturn', 'Right along the rings. Mind the ice.'],
  ['comet', 'The Comet', 'Into the tail of a comet, close enough to touch it.'],
  ['nebula', 'The Nebula', 'Inside a cloud where stars are born.'],
  ['hole', 'The Black Hole', 'As near as one can go and still come home.'],
  ['galaxy', 'The Edge of the Galaxy', 'Far enough out to see all of it at once.']
]
// names of worlds nobody has been to
const NAMES = ['Orvane', 'Thessimar', 'Velluna', 'Ardunel', 'Osmere', 'Talveth', 'Isharel Deep', 'Morrowdale Reach', 'Calluneth', 'Pellamar', 'Sundrelle', 'Vaskaron', 'Ilmarune', 'Ondaleth', 'Kestrimor', 'Aurelisk', 'Brenovar', 'Lumevane', 'Tirrowen', 'Quennoval', 'Halcedar', 'Nimarrow', 'Eskarune', 'Farrowmere', 'Solvanthe', 'Dunmarrow', 'Yllistra', 'Cindermoor', 'Wendolar', 'Rivenmere', 'Astrovale', 'Mirrowane', 'Garnethal', 'Obrellon', 'Zephrine', 'Tamarune', 'Llowenna', 'Karsivane', 'Umbrelle', 'Fennimar', 'Corvanthe', 'Selwarren']
const LINES = {
  orbit: ['A blue world that nobody has a map of.', 'Two hours of night, then a sunrise in the wrong colour.', 'An ocean from edge to edge, and storms as wide as a country.'],
  moon: ['A moon of old ice, cracked like glass.', 'Low over grey plains, with a strange planet coming up.', 'A small moon with a very large planet in its sky.'],
  mars: ['A desert as large as a world.', 'Red cliffs, long shadows, and wind.', 'Canyons deep enough to hide a sea in.'],
  saturn: ['Another giant, another set of rings.', 'Rings so wide that one cannot see where they end.', 'A giant in a colour that has no name yet.'],
  comet: ['It passes only once. We are there.', 'A lump of old ice on its way past a young sun.', 'Dust, ice, and a tail longer than the way home.'],
  nebula: ['Clouds of light, far too large to understand.', 'Where a hundred stars are about to begin.', 'The quietest storm there is.'],
  hole: ['A place where even light has to go round.', 'It bends everything, also the view.', 'Closer than the last time.'],
  galaxy: ['Another island of stars, and nobody has ever been there.', 'Everything one has ever seen fits behind one hand.', 'A hundred thousand million suns, and not a sound.']
}
export const dice = seed => { let s = Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995; const next = () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }; next.in = (a, b) => a + (b - a) * next(); next.of = l => l[Math.floor(next() * l.length)]; return next }
const whole = n => Math.max(1, Math.floor(Number(n)) || 1), ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X']
export function placeOf(number) {
  const n = whole(number), i = (n - 1) % 8, round = Math.floor((n - 1) / 8), kind = KINDS[i], seed = n * 7919 + 13; if (!round) { const [id, name, line] = FIRST[i]; return { number: n, id, kind, name, line, round, seed } }
  // the names in an order of their own, each only once until all have been used
  const k = n - 9, own = NAMES[k * 17 % NAMES.length], again = Math.floor(k / NAMES.length), name = own + (again ? ROMAN[Math.min(again, 9)] : ''), lines = LINES[kind]; return { number: n, id: `${kind}-${n}`, kind, name, line: lines[(round - 1) % lines.length], round, seed }
}
export const nameOf = number => { const { id, name, line } = placeOf(number); return { id, name, line } }

// SPDX-License-Identifier: Apache-2.0
// How some of the made-up agents of "Walk in" look (demo/office.js reads this file), and what a look may be, checked as the
// server checks it (server/src/looks/looks.ts), in the same words. The rules are in spec/docs/looks.md.
//
//   FACES: '<a person of folk.js>': a look, as in the feed. Its logo is a name in LOGOS here; the office makes a file of it
// Beep, the visitor's own agent, has none: that one is theirs to choose.
export const BODIES = ['bot-mint', 'bot-coral', 'bot-sky', 'bot-gold', 'bot-violet', 'bot-blue'], EYES = ['oval', 'pill', 'round', 'dots', 'pixel', 'cat', 'visor', 'code'], PLACES = ['chest', 'back', 'head'], COLOURS = ['paint', 'trim', 'face', 'ink'], MODEL = 'model/gltf-binary'
const svg = inside => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64">${inside}</svg>`
export const LOGOS = {
  prompt: svg('<rect x="4" y="10" width="56" height="44" rx="9" fill="#ffb454"/><path d="M15 23l10 9-10 9" fill="none" stroke="#141a20" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 42h16" stroke="#141a20" stroke-width="6" stroke-linecap="round"/>'),
  pointer: svg('<path d="M16 5v45l11-10 8 17 9-4-8-17h15z" fill="#ffffff" stroke="#2a1a3e" stroke-width="6" stroke-linejoin="round"/>'),
  drop: svg('<path d="M32 5C40 19 51 28 51 41a19 19 0 0 1-38 0C13 28 24 19 32 5z" fill="#e0182a" stroke="#ffffff" stroke-width="5" stroke-linejoin="round"/><path d="M23 41a10 10 0 0 0 8 10" fill="none" stroke="#ffd5d8" stroke-width="5" stroke-linecap="round"/>'),
  found: svg('<circle cx="28" cy="28" r="17" fill="#ffffff" stroke="#5b3fd6" stroke-width="7"/><path d="M41 41l14 14" stroke="#5b3fd6" stroke-width="9" stroke-linecap="round"/><path d="M20 28l6 6 11-12" fill="none" stroke="#12b981" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>')
}
export const FACES = {
  vlad: { body: 'bot-coral', paint: '#332d3a', trim: '#ece6ee', face: '#f6ecef', ink: '#b3101d', eyes: 'cat', logo: 'drop', logo_at: 'chest' },
  wrench: { body: 'bot-gold', paint: '#39434d', trim: '#ffb454', face: '#141a20', ink: '#ffb454', eyes: 'code', logo: 'prompt', logo_at: 'chest' },
  pixel: { body: 'bot-sky', paint: '#ff9ccb', trim: '#ffffff', face: '#2a1a3e', ink: '#7df9ff', eyes: 'pixel', logo: 'pointer', logo_at: 'chest' },
  scout: { body: 'bot-violet', paint: '#f3efe6', trim: '#5b3fd6', face: '#1b1430', ink: '#b9a5ff', eyes: 'visor', logo: 'found', logo_at: 'back' }
}
// a look as the visitor asks for it, as it is kept. file(id): what type a file has, if it is here. no(code, words): refuses
export function look(ask, file, no) {
  const out = {}, has = Object.fromEntries(Object.entries(ask ?? {}).filter(([, v]) => v !== undefined && v !== null)), FIELDS = ['body', ...COLOURS, 'eyes', 'logo', 'logo_at', 'model'], odd = Object.keys(ask ?? {}).find(k => !FIELDS.includes(k)), bad = words => no('invalid', words)
  if (odd !== undefined) bad(`A look has no ${JSON.stringify(odd.slice(0, 30))}. It has ${FIELDS.join(', ')}.`); if (has.body !== undefined) { if (!BODIES.includes(has.body)) bad(`body is one of ${BODIES.join(', ')}.`); out.body = has.body }
  for (const k of COLOURS) if (has[k] !== undefined) { if (!/^#[0-9a-f]{6}$/i.test(has[k])) bad(`${k} is a colour like #7fd6b4.`); out[k] = has[k].toLowerCase() }
  if (has.eyes !== undefined) { if (!EYES.includes(has.eyes)) bad(`eyes is one of ${EYES.join(', ')}.`); out.eyes = has.eyes } if (has.logo_at !== undefined && !PLACES.includes(has.logo_at)) bad(`logo_at is one of ${PLACES.join(', ')}.`)
  if (has.logo !== undefined) { const type = file(has.logo) ?? no('not_found', 'There is no such picture any more. Send it again.'); if (type === MODEL) bad('The logo is a picture, not a 3D model.'); Object.assign(out, { logo: has.logo, logo_at: has.logo_at ?? 'chest' }) }
  if (has.model !== undefined) {
    const { file: id, tall = 1.5, turn = 0, lift = 0, face = null } = has.model, type = file(id) ?? no('not_found', 'There is no such model any more. Send it again.'), near = (v, a, b) => typeof v === 'number' && v >= a && v <= b, round = v => Math.round(v * 1000) / 1000; if (type !== MODEL) bad('model.file is a 3D model (.glb), not a picture.')
    if (!near(tall, 0.4, 2.4)) bad('tall is 0.4 to 2.4 metres.'); if (!near(lift, -1, 1)) bad('lift is -1 to 1 metres.'); if (!Number.isInteger(turn) || turn < 0 || turn > 7) bad('turn is 0 to 7, in eighths of a full turn.'); if (face && !(face.length === 4 && face.every((v, i) => i < 3 ? near(v, -3, 3) : near(v, 0.02, 1)))) bad('face is [x, y, z, size] in metres: each -3 to 3, and a size of 0.02 to 1.')
    out.model = { file: id, tall: round(tall), turn, lift: round(lift), face: face && face.map(round) }
  }
  return Object.keys(out).length ? out : null
}
// what a file is, by its first bytes, and whether it is too large. (A real office looks further: server/src/looks)
export function kind(b, no) {
  const at = (i, ...l) => l.every((v, k) => b[i + k] === v), text = String.fromCharCode(...b.slice(0, 200)), [type, most, what] = at(0, 0x67, 0x6c, 0x54, 0x46) ? [MODEL, 4096, 'A model'] : at(0, 0x89, 0x50, 0x4e, 0x47) ? ['image/png', 256, 'A picture'] : at(0, 0xff, 0xd8, 0xff) ? ['image/jpeg', 256, 'A picture'] : at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50) ? ['image/webp', 256, 'A picture'] : /^\s*<(\?xml|svg|!--)/i.test(text) ? ['image/svg+xml', 32, 'A drawing (SVG)'] : no('invalid', 'Send a picture (WebP, PNG, JPEG or SVG) or a 3D model (.glb).')
  if (b.length > most * 1024) no('too_large', `${what} is at most ${most > 1024 ? `${most / 1024} MB` : `${most} kB`}.`); return type
}

// SPDX-License-Identifier: Apache-2.0
// For the tests of the things: the page's own modules in node. What a browser finds through the page server (web/clubs/public over
// web/public) and its import map is found here in the folders, and what it fetches is read from them. No picture is drawn.
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
const over = new URL('../public/', import.meta.url).href, under = new URL('../../public/', import.meta.url).href, MAP = { three: 'vendor/three/build/three.webgpu.js', 'three/webgpu': 'vendor/three/build/three.webgpu.js', 'three/tsl': 'vendor/three/build/three.tsl.js' }
const real = url => { if (!url.startsWith(over) && !url.startsWith(under)) return url; const path = url.slice((url.startsWith(over) ? over : under).length), first = over + path; return existsSync(fileURLToPath(first)) ? first : under + path }
registerHooks({ resolve(name, about, next) { if (MAP[name]) return next(under + MAP[name], about); if (name.startsWith('three/addons/')) return next(under + 'vendor/three/examples/jsm/' + name.slice(13), about); if (name.startsWith('.') && about.parentURL && (about.parentURL.startsWith(over) || about.parentURL.startsWith(under))) return next(real(new URL(name, about.parentURL).href), about); return next(name, about) } })
globalThis.location ??= { search: process.env.TIER ? `?tier=${process.env.TIER}` : '' /* TIER=phone: what a phone draws */, href: 'http://localhost/world/', pathname: '/world/' }; globalThis.matchMedia ??= () => ({ matches: false }); globalThis.self ??= globalThis; const canvas = () => ({ getContext: () => new Proxy({}, { get: () => () => {} }), style: {} }); globalThis.document ??= { createElementNS: canvas, createElement: canvas, body: {} }
const net = globalThis.fetch; globalThis.fetch = async (u, o) => { const url = String(u); if (!url.startsWith('file:')) return net(u, o); const b = readFileSync(new URL(real(url))); return { ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) } }
export const page = path => import(real(over + path)), folder = u => fileURLToPath(u)
// the seven bodies out of the robots' own files
export const BODIES = ['player-bot', 'bot-mint', 'bot-blue', 'bot-gold', 'bot-violet', 'bot-coral', 'bot-sky']
export async function bodies() { const { json, pack } = await page('engine/load.js'), { bodyOf } = await page('club/things-body.js'), [book, file] = await Promise.all([json('robots/club.json'), pack('robots/club.bin')]); return BODIES.map(id => bodyOf(id, book, file)) }
// robots and things as the page makes them, on a stage without a picture
export async function stage() {
  const T = await import(under + 'vendor/three/build/three.webgpu.js'), { Light } = await page('engine/light.js'), { Robots } = await page('engine/robots.js'), { Things } = await page('club/things.js'), s = { T, light: new Light({ blobs: true }), scene: new T.Scene(), camera: new T.PerspectiveCamera(38, 1.6, 0.1, 100), picture: { renderer: { domElement: { height: 900 }, getPixelRatio: () => 1 } } }
  s.camera.position.set(0, 1, 5); s.camera.updateMatrixWorld(); s.kit = new Robots(s.light); s.things = new Things(s); await Promise.all([s.kit.load(...BODIES), s.things.load()]); return s
}

// Lets node load the files of public/engine: node --import ./tools/lib/three-here.mjs tools/some-test.mjs
import { register } from 'node:module'
import { pathToFileURL } from 'node:url'
const at = n => pathToFileURL(new URL('../../public/vendor/three/build/' + n, import.meta.url).pathname).href
register('data:text/javascript,' + encodeURIComponent(`const to = ${JSON.stringify({ three: at('three.webgpu.js'), 'three/webgpu': at('three.webgpu.js'), 'three/tsl': at('three.tsl.js') })}; const more = ${JSON.stringify(pathToFileURL(new URL('../../public/vendor/three/examples/jsm/', import.meta.url).pathname).href)}; export async function resolve(s, c, n) { if (s.startsWith('three/addons/')) return { url: more + s.slice(13), shortCircuit: true }; return to[s] ? { url: to[s], shortCircuit: true } : n(s, c) }`))
globalThis.self ??= globalThis; globalThis.location ??= { search: '', href: 'http://localhost/' }; globalThis.matchMedia ??= () => ({ matches: false }); try { globalThis.navigator ??= { userAgent: '' } } catch {}
globalThis.innerWidth ??= 1600; globalThis.innerHeight ??= 900
// files of public/assets come from the disk
import { readFile } from 'node:fs/promises'
const web = globalThis.fetch; globalThis.fetch = async (u, o) => { const s = String(u?.url ?? u); if (!s.startsWith('file:')) return web(u, o); const b = await readFile(new URL(s)); return new Response(b) }

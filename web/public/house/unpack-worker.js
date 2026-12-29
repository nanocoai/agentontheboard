// SPDX-License-Identifier: Apache-2.0
// A helper beside the page: it unpacks one part of the house while the page goes on (mesh.js starts it, and lets it go afterwards).
import { unpack } from './unpack.js'
onmessage = async ({ data: { raw, parts, rich } }) => {
  try { const made = await unpack(raw, parts, rich), all = new Set(); for (const lists of Object.values(made)) for (const o of Object.values(lists)) for (const v of Object.values(o)) if (ArrayBuffer.isView(v)) all.add(v.buffer); postMessage({ made }, [...all]) } catch (e) { postMessage({ wrong: e?.message ?? String(e) }) }
}

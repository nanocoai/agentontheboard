// SPDX-License-Identifier: Apache-2.0
// How a character of a pack is packed for the web office: one file for each (web/tools/cast.mjs writes it, looks/cast.js reads it).
//   4 bytes 'AOC1' · 4 bytes: how long the text is · the text (JSON, see below) · the packed lists and pictures one after the other
// In the text a list is [from, length, bytes for each corner, corners] or [from, length, corners of triangles], a picture [from, length];
// `from` counts from the end of the text.
export const FORMAT = 1, MARK = 'AOC1'
/** For the tool that writes a file: takes the lists one after the other, and at the end the text. */
export function pour(encoder) {
  const parts = []; let at = 0
  const keep = b => { const from = at; parts.push(b); at += b.length; const gap = (4 - at % 4) % 4; if (gap) { parts.push(new Uint8Array(gap)); at += gap } return [from, b.length] }
  return {
    corners: (bytes, wide) => { const n = bytes.length / wide; return [...keep(encoder.encodeVertexBufferLevel(bytes, n, wide, 3, 1)), wide, n] },
    order: list => [...keep(encoder.encodeIndexBuffer(new Uint8Array(list.buffer, list.byteOffset, list.byteLength), list.length, 4)), list.length],
    raw: bytes => keep(new Uint8Array(bytes)),
    done(text) { let s = new TextEncoder().encode(JSON.stringify(text)); const gap = (4 - s.length % 4) % 4; if (gap) { const t = new Uint8Array(s.length + gap).fill(32); t.set(s); s = t } const out = new Uint8Array(8 + s.length + at); out.set(new TextEncoder().encode(MARK)); new DataView(out.buffer).setUint32(4, s.length, true); out.set(s, 8); let to = 8 + s.length; for (const p of parts) { out.set(p, to); to += p.length } return out }
  }
}
/** The text of a file and its lists: { text, lists }. Throws when it is something else, or of another time. */
export function open(raw) {
  const b = raw instanceof Uint8Array ? raw : new Uint8Array(raw); if (b.length < 8 || String.fromCharCode(...b.subarray(0, 4)) !== MARK) throw Error('This is not a character for the web office.')
  const long = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(4, true), text = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + long))); if (text.v !== FORMAT) throw Error(`This character is packed in another way (${text.v}).`)
  return { text, lists: b.subarray(8 + long) }
}

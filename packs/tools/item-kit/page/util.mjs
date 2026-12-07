// SPDX-License-Identifier: Apache-2.0
// Base64 to and from typed arrays in the bake page (big binary data crosses the DevTools protocol as base64 text).
export function toB64(a) {
  const u8 = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(s, T = Uint8Array) {
  const bin = atob(s), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return T === Uint8Array ? u8 : new T(u8.buffer);
}

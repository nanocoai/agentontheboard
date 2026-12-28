// The corners of a shape as the graphics card wants them: few buffers, numbers together, bytes together. No browser, no three.js:
// a worker does it as well. (tower.js makes the attributes of them.)
//   numbers: place and picture place (5 floats)   turned: normals (4 signed bytes)   bytes: paint, surface (or leaf), then for
//   each side and each part of the light 4 bytes
export function press(S, sides, parts, light = null) {
  const n = S.pos.length / 3, leaf = !!S.two, wide = 5, numbers = new Float32Array(n * wide), turned = new Int8Array(n * 4), more = leaf ? S.more : S.surf, own = sides * parts * 4, W = 8 + own, B = new Uint8Array(n * W), b = v => Math.round(Math.min(1, Math.max(0, v)) * 255)
  for (let i = 0; i < n; i++) {
    const a = i * 3, f = i * wide, o = i * W, c = i * 4; for (let k = 0; k < 3; k++) { turned[c + k] = Math.round(S.nrm[a + k] * 127); numbers[f + k] = S.pos[a + k]; B[o + k] = b(Math.sqrt(S.col[c + k])) } B[o + 3] = b(S.col[c + 3]); numbers[f + 3] = S.uv[i * 2]; numbers[f + 4] = S.uv[i * 2 + 1]
    // (a leaf: how far it hangs from its foot, for the wind)
    for (let k = 0; k < 4; k++) B[o + 4 + k] = b(leaf && k === 1 ? more[c + k] / 15 : leaf && k === 3 ? Math.hypot(S.pos[a] - S.grow[c], S.pos[a + 1] - S.grow[c + 1], S.pos[a + 2] - S.grow[c + 2]) * 3 : more[c + k])
  }
  if (typeof light === 'function') light(B, 8, W, n); else if (light) for (let i = 0; i < n; i++) B.set(light.subarray(i * own, i * own + own), i * W + 8); else for (let i = 0; i < n; i++) B.fill(90, i * W + 8, i * W + W)
  return { n, sides, parts, leaf, numbers, turned, bytes: B, order: n < 65536 ? Uint16Array.from(S.idx) : Uint32Array.from(S.idx) }
}

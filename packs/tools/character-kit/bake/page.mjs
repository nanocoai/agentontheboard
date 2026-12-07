// SPDX-License-Identifier: Apache-2.0
// The page side of the bake (bundled by esbuild into one script with three.js and the characters being baked).
// Node drives it over the DevTools protocol: window.KIT.bake(id) → payload JSON in window.__OUT.payload;
// window.KIT.preview(cfg) → a contact sheet PNG in window.__OUT.preview. Big strings travel through window.__IN / __OUT.
import { bakeCharacter } from './extract.mjs';
import { renderPreview } from './preview.mjs';

export function mountKit(THREE, GLTFLoader, RoomEnvironment, chars) {
  window.__IN = window.__IN || {}; window.__OUT = {};
  window.KIT = {
    info() {
      const gl = document.createElement('canvas').getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return { three: THREE.REVISION, webgl: gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'none', ua: navigator.userAgent, characters: Object.keys(chars) };
    },
    bake(id, faceRes, fps) {
      const def = chars[id]; if (!def) throw new Error('unknown character ' + id);
      const I = window.__IN, out = bakeCharacter(THREE, def, { mesh: I.pos ? { pos: I.pos, uv: I.uv, idx: I.idx } : null, faceRes, fps });
      window.__OUT.payload = JSON.stringify(out); return window.__OUT.payload.length;
    },
    async preview(cfg) { const r = await renderPreview(THREE, GLTFLoader, RoomEnvironment, cfg); window.__OUT.preview = r.png; delete r.png; return r; },
  };
  window.__READY = 1;
}

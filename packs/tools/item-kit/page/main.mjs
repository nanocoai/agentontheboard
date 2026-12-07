// SPDX-License-Identifier: Apache-2.0
// The page side of the item bake (bundled by esbuild with three.js and the item modules being baked). Node drives it
// over the DevTools protocol; big strings travel through window.__IN / window.__OUT:
//   KIT.build(id)   -> the item's meshes as plain arrays (window.__OUT.payload) for Node to write as a GLB
//   KIT.icon(cfg)   -> a 256 x 256 shop icon (window.__OUT.icon) rendered from a baked GLB in window.__IN[cfg.glb]
//   KIT.card(id, o) -> a card face, 512 x 768 (window.__OUT.card), and its icon (window.__OUT.icon)
//   KIT.sheet(cfg)  -> the contact sheet (window.__OUT.sheet) rendered from the baked GLBs
import { buildItem } from './build.mjs';
import { drawCard, cardIcon } from './cards.mjs';
import { renderIcon, renderSheet } from './render.mjs';

export function mountKit(THREE, GLTFLoader, RoomEnvironment, items) {
  window.__IN = window.__IN || {}; window.__OUT = {};
  const def = (id) => { const d = items[id]; if (!d) throw new Error('unknown item ' + id); return d; };
  window.KIT = {
    info() {
      const gl = document.createElement('canvas').getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return { three: THREE.REVISION, webgl: gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'none', items: Object.keys(items) };
    },
    build(id, part) {
      const d = def(id), out = buildItem(THREE, part ? { id: d.id, anchor: 'authored', build: d[part] } : d);
      window.__OUT.payload = JSON.stringify(out);
      return { triangles: out.triangles, primitives: out.prims.length + out.parts.reduce((n, p) => n + p.prims.length, 0), parts: out.parts.map((p) => p.name), bounds: out.bounds };
    },
    async icon(cfg) { const r = await renderIcon(THREE, GLTFLoader, RoomEnvironment, cfg); window.__OUT.icon = r.png; delete r.png; return r; },
    async card(id, o = {}) {
      const d = def(id), face = await drawCard(THREE, GLTFLoader, RoomEnvironment, d, o);
      window.__OUT.card = face.toDataURL('image/png'); window.__OUT.icon = cardIcon(face).toDataURL('image/png');
      return { width: face.width, height: face.height };
    },
    async sheet(cfg) { const r = await renderSheet(THREE, GLTFLoader, RoomEnvironment, cfg); window.__OUT.sheet = r.png; delete r.png; return r; },
  };
  window.__READY = 1;
}

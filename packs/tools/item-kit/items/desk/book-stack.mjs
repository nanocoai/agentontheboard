// SPDX-License-Identifier: Apache-2.0
// Book stack: four hardbacks of different sizes, stacked a little askew, spines to the front with gold bands, and a
// ribbon bookmark hanging out of the top one.
export default {
  id: 'book-stack', name: 'Book stack', kind: 'desk', place: 'desk', rarity: 'common', colour: '#3b7cf5', order: 3, anchor: 'bottom',
  description: 'The books you will read after this sprint.',
  build(THREE, k) {
    const pages = k.mat.matte('pages', 0xf3ead6, { roughness: 0.85 }), band = k.mat.gold('bands', 0xf0c24f), ribbon = k.mat.satin('ribbon', 0xe5483f);
    const covers = [k.mat.satin('coral', 0xf0604f), k.mat.satin('blue', 0x3b7cf5), k.mat.satin('mint', 0x34b88f), k.mat.satin('mustard', 0xe7b13d)];
    const books = [[0.27, 0.046, 0.19, 0, 0], [0.245, 0.042, 0.178, 0.14, 0.006], [0.225, 0.036, 0.165, -0.1, -0.004], [0.205, 0.032, 0.15, 0.26, 0.008]];
    let y = 0;
    books.forEach(([w, h, d, turn, dx], i) => {
      const m = covers[i], c = 0.006, put = (g) => { g.rotateY(turn); g.translate(dx, y, 0); return g; };
      k.add(m, put(k.box([w, c, d], { r: 0.0025, at: [0, c / 2, 0] })), { crease: 40 }); // bottom board
      k.add(m, put(k.box([w, c, d], { r: 0.0025, at: [0, h - c / 2, 0] })), { crease: 40 }); // top board
      k.add(m, put(k.cyl(h / 2, w, { axis: 'x', bevel: 0.003, seg: 16, scale: [1, 1, 0.45], at: [0, h / 2, d / 2 - 0.004] })), { crease: 50 }); // the round spine
      k.add(pages, put(k.box([w - 0.01, h - 2 * c + 0.001, d - 0.012], { r: 0.002, at: [0, h / 2, -0.004] })), { crease: 40 });
      for (const bx of [-w * 0.3, w * 0.3]) k.add(band, put(k.box([0.01, h * 0.8, 0.004], { r: 0.0015, at: [bx, h / 2, d / 2 + 0.005] })));
      if (i === 3) { // the bookmark: over the top and down the back
        k.add(ribbon, put(k.box([0.012, 0.002, 0.05], { at: [0.04, h + 0.001, -d / 2 + 0.02] })));
        k.add(ribbon, put(k.box([0.012, 0.07, 0.002], { rot: [0.15, 0, 0], at: [0.04, h - 0.03, -d / 2 - 0.006] })));
      }
      y += h;
    });
  },
};

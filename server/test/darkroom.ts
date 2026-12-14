// Real photos for the tests, made and read in headless Chrome (test/chrome.ts): the server has no image library, and a
// 48 megapixel JPEG is too large to keep in the repository. Every picture is the same scene at any size: a red corner
// top left, green top right, blue bottom left, yellow bottom right, a watch with its minutes in the middle, and a
// camera's noise (a plain picture would be far smaller than a photo).
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Chrome } from './chrome.ts';
import { cameraJpeg } from './photo-fixtures.ts';

export interface Shot {
  /** the sides as a person sees the picture */
  w: number; h: number;
  type?: 'image/jpeg' | 'image/png' | 'image/webp';
  quality?: number;
  /** 0 (none) to 255 */
  noise?: number;
  /** how the phone was held (EXIF, 1 to 8): the picture is stored turned, with a camera's EXIF that turns it back */
  held?: number;
  /** EXIF in the other byte order */
  little?: boolean;
  /** the middle is clear (a PNG) instead of the watch */
  clear?: boolean;
}
export interface Looked { width: number; height: number; corners: string; middle: number[] }
export interface Darkroom {
  /** Makes a photo: the file's bytes. */
  make(o: Shot): Promise<Buffer>;
  /** A picture as Chrome shows it: its sides, its corners' colours from the top left ("RGBY" is upright) and the
   *  middle's red, green, blue. */
  look(photo: Buffer): Promise<Looked>;
  close(): Promise<void>;
}

// how a picture is stored for each EXIF orientation: the canvas turn that undoes what a viewer does (sw, sh: its sides)
const STORED = `(sw, sh) => [null, [1, 0, 0, 1, 0, 0], [-1, 0, 0, 1, sw, 0], [-1, 0, 0, -1, sw, sh], [1, 0, 0, -1, 0, sh], [0, 1, 1, 0, 0, 0], [0, -1, 1, 0, 0, sh], [0, -1, -1, 0, sw, sh], [0, 1, -1, 0, sw, 0]]`;
const PAGE = `<!doctype html><title>darkroom</title><script>
const stored = ${STORED};
async function make({ w, h, type = 'image/jpeg', quality = 0.9, noise = 40, held = 1, clear = false }) {
  const c = document.createElement('canvas'), turned = held > 4;
  c.width = turned ? h : w; c.height = turned ? w : h;
  const x = c.getContext('2d');
  x.setTransform(...stored(c.width, c.height)[held]);
  const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#8fb7d9'); g.addColorStop(1, '#2b4a2f');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  if (noise) {
    const n = document.createElement('canvas'), t = n.getContext('2d');
    n.width = n.height = 512;
    const d = t.createImageData(512, 512);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = noise; }
    t.putImageData(d, 0, 0);
    x.fillStyle = x.createPattern(n, 'repeat'); x.fillRect(0, 0, w, h);
  }
  const s = Math.round(Math.min(w, h) / 6);
  [[0, 0, '#f00'], [w - s, 0, '#0f0'], [0, h - s, '#00f'], [w - s, h - s, '#ff0']].forEach(([a, b, col]) => { x.fillStyle = col; x.fillRect(a, b, s, s); });
  if (clear) x.clearRect(w * .2, h * .35, w * .6, h * .3);
  else {
    x.fillStyle = '#111'; x.fillRect(w * .2, h * .35, w * .6, h * .3);
    x.fillStyle = '#7cfc00'; x.textAlign = 'center';
    x.font = 'bold ' + Math.round(w / 8) + 'px sans-serif'; x.fillText('45:12', w / 2, h * .5);
    x.font = Math.round(w / 26) + 'px sans-serif'; x.fillText('Padel, Tue 8 Dec, 143 bpm', w / 2, h * .58);
  }
  const b = await new Promise((ok) => c.toBlob(ok, type, quality));
  c.width = c.height = 0;
  await fetch('/made', { method: 'POST', body: b });
}
async function look() {
  const p = await createImageBitmap(await (await fetch('/seen')).blob()), c = document.createElement('canvas');
  c.width = p.width; c.height = p.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(p, 0, 0);
  const at = (a, b) => [...x.getImageData(Math.floor(a), Math.floor(b), 1, 1).data].slice(0, 3), m = Math.min(p.width, p.height) / 12;
  const name = ([r, g, b]) => r > 200 && g > 200 && b < 90 ? 'Y' : r > 200 && g < 90 ? 'R' : g > 200 && r < 90 ? 'G' : b > 200 && r < 90 ? 'B' : '?';
  return { width: p.width, height: p.height, corners: [[m, m], [p.width - m, m], [m, p.height - m], [p.width - m, p.height - m]].map(([a, b]) => name(at(a, b))).join(''), middle: at(p.width / 2, p.height * .37) };
}
</script>`;

/** Opens a darkroom in a tab of `chrome`, until close(). */
export async function darkroom(chrome: Chrome): Promise<Darkroom> {
  let made: Buffer = Buffer.alloc(0), seen: Buffer = Buffer.alloc(0);
  const srv = createServer((req, res) => {
    const body: Buffer[] = [];
    req.on('data', (c: Buffer) => body.push(c));
    req.on('end', () => {
      if (req.url === '/made') { made = Buffer.concat(body); res.end(); return; }
      res.setHeader('content-type', req.url === '/seen' ? 'application/octet-stream' : 'text/html; charset=utf-8');
      res.end(req.url === '/seen' ? seen : PAGE);
    });
  });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  const tab = await chrome.tab();
  await tab.goto(`http://127.0.0.1:${(srv.address() as AddressInfo).port}/`);
  return {
    make: async (o) => {
      await tab.eval(`make(${JSON.stringify(o)})`);
      return o.held ? cameraJpeg(made, o.held, o.little) : made;
    },
    look: async (photo) => { seen = photo; return tab.eval<Looked>('look()'); },
    close: async () => { await tab.cdp('Page.close'); srv.closeAllConnections(); await new Promise((ok) => srv.close(ok)); },
  };
}

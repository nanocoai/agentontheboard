// A proof's photo from a browser (src/activity/photo-fit.ts) in headless Chrome, with real photos (test/darkroom.ts): a
// phone's 12 and 48 megapixel ones held in every way, a screenshot, small ones, and files that are no photo. The board
// page's form makes them fit a hosted world's limits and a self-hosted office's, and what is checked is what arrives
// at the world: its bytes, its sides, that it stands upright and has no EXIF. The form also works without a script, and
// keeps what was typed when the world refuses it. Then the browser app's page (client/web/shell.html), which opens the
// browser's chooser for the app; the app itself is in play.e2e.ts. Skipped where Chrome is missing (CHROME_PATH names
// it); on GitHub's runners it must run.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { findChrome, launch, type Chrome, type Tab } from './chrome.ts';
import { darkroom, type Darkroom } from './darkroom.ts';
import { testOffice } from './helpers.ts';
import { cameraJpeg, chunk, iccProfile, metadataIn, metadataJpeg, metadataPng, segment, shot } from './photo-fixtures.ts';
import { startServer } from '../src/http.ts';
import { Office } from '../src/office.ts';
import { loadConfig } from '../src/config.ts';
import { nodeRuntime, NODE_PROOF_LIMITS, type ProofLimits, type Runtime } from '../src/runtime.ts';
import { photoInfo } from '../src/activity/image.ts';
import { PHOTO_FIT } from '../src/activity/photo-fit.ts';
import { photoWork } from '../src/activity/photo-work.ts';

const program = findChrome();
const skip = program || process.env.GITHUB_ACTIONS === 'true' ? false : 'Chrome is not installed here (set CHROME_PATH to its program to run these)';
/** A hosted world's limits (private hosts set them; the Node server's are NODE_PROOF_LIMITS). */
const HOSTED: ProofLimits = { imageBytes: 3 * 1024 * 1024, side: 2048, pixels: 2048 * 2048 };
const MB = 1024 * 1024;

/** A padel club on this computer that takes photos within `limits`, open to Bob without a sign-in; `arrived`: the
 *  photos its photo work got, as they came. `hold`: the photo work waits for it, so a post stays on its way. */
interface Club { url: string; office: Office; arrived: Buffer[]; hold?: Promise<void>; close(): Promise<void> }
async function club(limits: ProofLimits): Promise<Club> {
  const t = testOffice({ office: { theme: 'padel' }, auth: { type: 'none', viewer: 'bob' }, server: { port: 0 } }, '2026-12-08T10:00:00Z');
  t.office.close();
  const arrived: Buffer[] = [], dataDir = join(dirname(t.file), 'data');
  const runtime: Runtime = {
    ...nodeRuntime({ dataDir, get cfg() { return office.cfg; } }), proofLimits: limits,
    photoWork: async (p, l) => { arrived.push(Buffer.from(p)); await c.hold; return photoWork(p, l, limits); },
  };
  const office = new Office(loadConfig(t.file), { clock: t.clock, dataDir, runtime });
  const s = await startServer(office, { port: 0, host: '127.0.0.1' });
  const c: Club = { url: s.url, office, arrived, close: async () => { await s.close(); office.close(); } };
  return c;
}

const STATE = `document.getElementById('photo-state').textContent`, FILE = '#proof input[type=file]', POST = '#proof button.primary';
/** Opens the board with its proof form open, and keeps what the form says, with the button's state, in `said`. */
async function openForm(tab: Tab, url: string): Promise<void> {
  await tab.goto(`${url}/board`);
  await tab.eval(`(() => {
    document.querySelector('details.prooff').open = true;
    window.said = [];
    const state = document.getElementById('photo-state'), button = document.querySelector('${POST}');
    new MutationObserver(() => said.push([state.textContent, button.disabled])).observe(state, { childList: true });
  })()`);
}
/** Chooses a photo and waits until the page is done with it; the page's last words. */
async function choose(tab: Tab, file: string): Promise<string> {
  await tab.choose(FILE, [file]);
  await tab.until(`!document.querySelector('${POST}').disabled && ${STATE}`, 'the photo made ready', 60_000);
  return tab.eval<string>(STATE);
}
/** The file in the form now. */
async function inForm(tab: Tab): Promise<{ name: string; bytes: Buffer } | null> {
  const f = await tab.eval<{ name: string; data: string } | null>(`(async () => {
    const f = document.querySelector('${FILE}').files[0];
    return f ? { name: f.name, data: await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.readAsDataURL(f); }) } : null;
  })()`);
  return f && { name: f.name, bytes: Buffer.from(f.data, 'base64') };
}
/** Fills the form and posts it; the thread's page. */
async function post(tab: Tab, minutes = '45'): Promise<void> {
  await tab.fill('#proof input[name=minutes]', minutes);
  await tab.click(POST);
  await tab.until(`location.pathname.startsWith('/board/t/')`, 'the proof on its thread');
}
/** The segments a JPEG has before its picture, by their markers. */
function segments(b: Buffer): string[] {
  const out: string[] = [];
  for (let i = 2; i + 4 <= b.length && b[i] === 0xff; i += 2 + b.readUInt16BE(i + 2)) { out.push(b[i + 1].toString(16)); if (b[i + 1] === 0xda) break; }
  return out;
}

test('the browser app\'s page has the same photo-fit script as the board page', () => {
  const marked = (file: string): string => {
    const s = readFileSync(new URL(file, import.meta.url), 'utf8'), from = s.indexOf('// <photo-fit>'), to = s.indexOf('// </photo-fit>');
    assert.ok(from > 0 && to > from, `${file} has the marks`);
    return s.slice(from, to).replace(/^\s+/gm, '').trim();
  };
  assert.equal(marked('../../client/web/shell.html'), marked('../src/activity/photo-fit.ts'), 'change both: the rows are the same, the indentation may differ');
});

/** The script's fitPhoto outside a browser, for what the tests' browser does not show: `canvas` is the JPEG that this
 *  browser's canvas writes. The photo to send, or null for the chosen one as it is. */
async function fitted(photo: Buffer, canvas: Buffer): Promise<Buffer | null> {
  const paper = { fillRect: () => undefined, drawImage: () => undefined };
  const page = { createElement: () => ({ getContext: () => paper, toBlob: (done: (b: Blob) => void) => done(new Blob([new Uint8Array(canvas)])) }) };
  const read = async (): Promise<unknown> => ({ width: 320, height: 240, close: () => undefined });
  const fit = new Function('createImageBitmap', 'document', `${PHOTO_FIT}\nreturn fitPhoto;`)(read, page) as (f: File, most: unknown) => Promise<File>;
  const chosen = new File([new Uint8Array(photo)], 'chosen'), sent = await fit(chosen, { bytes: HOSTED.imageBytes, side: HOSTED.side, pixels: HOSTED.pixels });
  return sent === chosen ? null : Buffer.from(await sent.arrayBuffer());
}

test('a photo goes as it is only when it holds nothing but its picture; the EXIF that Safari writes into a made one is cut out', async () => {
  const fixture = (name: string): Buffer => readFileSync(new URL(`./fixtures/proofs/${name}`, import.meta.url));
  const a = fixture('a.jpg'), png = shot(1), words = (s: string): Buffer => Buffer.from(s, 'latin1');
  const within = (b: Buffer, at: number, part: Buffer): Buffer => Buffer.concat([b.subarray(0, at), part, b.subarray(at)]);
  const jpeg = (marker: number, data: Buffer): Buffer => within(a, 20, segment(marker, data)), inPng = (type: string, data = words('x')): Buffer => within(png, 33, chunk(type, data));
  const asIt: Array<[string, Buffer]> = [
    ...['a.jpg', 'a-444.jpg', 'a-grey.jpg', 'a-progressive.jpg', 'a-restart.jpg', 'odd.jpg'].map((n): [string, Buffer] => [n, fixture(n)]),
    ['a JPEG with a colour profile', jpeg(0xe2, Buffer.concat([words('ICC_PROFILE\0\x01\x01'), iccProfile()]))],
    ['a JPEG with Adobe\'s 12 bytes', jpeg(0xee, words('Adobe\0d\0\0\0\0\x01'))],
    ['a PNG', png], ['a PNG with its colours and size', within(inPng('gAMA'), 33, Buffer.concat(['sRGB', 'cHRM', 'pHYs'].map((t) => chunk(t, words('x')))))],
  ];
  for (const [what, b] of asIt) assert.equal(await fitted(b, a), null, `${what}: as it is`);
  const progressive = fixture('a-progressive.jpg');
  const anew: Array<[string, Buffer]> = [
    ['all that a phone and an app write (JPEG)', metadataJpeg(a)], ['all that a phone and an app write (PNG)', metadataPng()], ['EXIF and XMP', cameraJpeg(a, 1)],
    ['a small copy in JFIF', Buffer.concat([a.subarray(0, 2), segment(0xe0, words('JFIF\0\x01\x01\0\0\x01\0\x01\x01\x01abc')), a.subarray(20)])], ['a small copy (JFXX)', jpeg(0xe0, words('JFXX\0\x10a small copy'))],
    ['more pictures (MPF)', jpeg(0xe2, words('MPF\0MM'))], ['a maker\'s part', jpeg(0xe4, words('x'))], ['IPTC', jpeg(0xed, words('Photoshop 3.0\0x'))], ['content credentials', jpeg(0xeb, words('JP'))],
    ['words after Adobe\'s 12 bytes', jpeg(0xee, words('Adobe\0d\0\0\0\0\x01and more'))], ['a comment', jpeg(0xfe, words('a comment'))], ['a JPGn part', jpeg(0xf0, words('x'))], ['an extension', jpeg(0xc8, words('x'))],
    ['a comment between two scans', within(progressive, progressive.lastIndexOf(Buffer.from([0xff, 0xda])), segment(0xfe, words('a comment')))],
    ['a motion photo\'s film after its end', Buffer.concat([a, words('\0\0\0\x18ftypmp42')])], ['a JPEG without its end', a.subarray(0, -2)],
    ...['tEXt', 'tIME', 'iCCP', 'eXIf', 'caBX', 'prVt'].map((t): [string, Buffer] => [`a PNG with ${t}`, inPng(t)]), ['bytes after a PNG\'s end', Buffer.concat([png, words('x')])], ['a PNG without its end', png.subarray(0, -12)],
  ];
  // what Safari's canvas writes has an EXIF of its own: it goes, and the picture stays byte for byte
  const made = fixture('c.jpg');
  for (const [what, b] of anew) assert.ok((await fitted(b, cameraJpeg(made, 1)))?.equals(made), `${what}: made new, without EXIF`);
});

describe('a proof photo from a browser', { skip }, () => {
  let chrome: Chrome, room: Darkroom, dir = '';
  const bytes = new Map<string, Buffer>();
  const path = (name: string): string => join(dir, name);
  const put = (name: string, b: Buffer): void => { bytes.set(name, b); writeFileSync(path(name), b); };
  before(async () => {
    assert.ok(program, 'Chrome is missing on this runner (set CHROME_PATH)');
    chrome = await launch(program);
    room = await darkroom(chrome);
    dir = mkdtempSync(join(tmpdir(), 'office-photos-'));
    // 12 and 48 megapixels as phones store them: lying on their side, with EXIF that says so (6: held upright)
    put('iphone-12mp.jpg', await room.make({ w: 3024, h: 4032, held: 6, noise: 60, quality: 0.92 }));
    put('android-12mp.jpg', await room.make({ w: 3000, h: 4000, held: 8, little: true, noise: 10, quality: 0.8 }));
    put('phone-48mp.jpg', await room.make({ w: 6048, h: 8064, held: 6, noise: 20, quality: 0.85 }));
    put('wide-12mp.jpg', await room.make({ w: 4032, h: 3024, noise: 60, quality: 0.92 }));
    put('screenshot.png', await room.make({ w: 1080, h: 2400, type: 'image/png', noise: 0, clear: true }));
    put('small.jpg', await room.make({ w: 800, h: 600 }));
    put('small.png', await room.make({ w: 600, h: 800, type: 'image/png', noise: 0 }));
    put('small-camera.jpg', await room.make({ w: 600, h: 800, held: 6 }));
    put('broken.jpg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5000, 0x41)]));
    put('notes.jpg', Buffer.from('A text that someone named .jpg. '.repeat(40)));
    put('photo.heic', Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic\0\0\0\0mif1heic', 'latin1'), Buffer.alloc(4000, 9)]));
  });
  after(async () => { await room?.close(); await chrome?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

  /** What arrived at the world: a JPEG of w x h (Chrome rounds the side it works out itself up by one at times),
   *  upright, with no EXIF, XMP, IPTC or comment. */
  async function arrivedWell(b: Buffer, w: number, h: number, what: string): Promise<void> {
    const i = photoInfo(b), near = Math.abs(i.width - w) + Math.abs(i.height - h) <= 1;
    assert.deepEqual([i.type, near ? 'the sides' : `${i.width} x ${i.height}`, i.orientation, i.taken_at], ['image/jpeg', 'the sides', 1, null], what);
    assert.deepEqual(segments(b).filter((m) => ['e1', 'ed', 'fe'].includes(m)), [], `${what}: ${segments(b).join(' ')}`);
    assert.deepEqual(metadataIn(b), [], what);
    const seen = await room.look(b);
    assert.deepEqual([seen.width, seen.height, seen.corners], [i.width, i.height, 'RGBY'], `${what}: upright`);
  }

  test('a hosted world: every phone photo and screenshot arrives within its limits, upright and without EXIF; a photo that fits goes as it is', { timeout: 120_000 }, async () => {
    const c = await club(HOSTED), tab = await chrome.tab();
    try {
      await tab.cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
      for (const [name, w, h] of [['iphone-12mp.jpg', 1536, 2048], ['android-12mp.jpg', 1536, 2048], ['phone-48mp.jpg', 1536, 2048], ['wide-12mp.jpg', 2048, 1536], ['screenshot.png', 921, 2048], ['small-camera.jpg', 600, 800]] as const) {
        await openForm(tab, c.url);
        const words = await choose(tab, path(name));
        assert.match(words, /^The photo is ready \(\d\.\d MB\)\.$/, name);
        // a short word and a button that waits, while it works
        assert.deepEqual(await tab.eval('said[0]'), ['Making the photo smaller…', true], name);
        await post(tab);
        const b = c.arrived.at(-1)!;
        assert.ok(b.length <= HOSTED.imageBytes && b.length < bytes.get(name)!.length + 200_000, `${name}: ${b.length} bytes`);
        await arrivedWell(b, w, h, name);
      }
      // what was clear in the screenshot is white, not black
      const i = await openForm(tab, c.url).then(() => choose(tab, path('screenshot.png'))).then(() => inForm(tab));
      assert.deepEqual([i!.name, (await room.look(i!.bytes)).middle], ['photo.jpg', [255, 255, 255]]);
      // a photo that fits, without EXIF: byte for byte
      for (const name of ['small.jpg', 'small.png']) {
        await openForm(tab, c.url);
        await choose(tab, path(name));
        await post(tab);
        assert.ok(c.arrived.at(-1)!.equals(bytes.get(name)!), `${name} as it is`);
      }
      assert.equal(c.arrived.length, 8);
      assert.deepEqual(tab.problems, [], 'the page\'s policy holds: nothing was refused, no script failed');
    } finally { await c.close(); }
  });

  test('a self-hosted office: its larger limits; a 12 megapixel photo without EXIF goes as it is', async () => {
    const c = await club(NODE_PROOF_LIMITS), tab = await chrome.tab();
    try {
      await openForm(tab, c.url);
      assert.ok(bytes.get('wide-12mp.jpg')!.length > 3 * MB, 'more than a hosted world takes');
      await choose(tab, path('wide-12mp.jpg'));
      await post(tab);
      assert.ok(c.arrived.at(-1)!.equals(bytes.get('wide-12mp.jpg')!));
      for (const name of ['iphone-12mp.jpg', 'phone-48mp.jpg']) {
        await openForm(tab, c.url);
        await choose(tab, path(name));
        await post(tab);
        await arrivedWell(c.arrived.at(-1)!, 1536, 2048, name);
      }
      assert.deepEqual(tab.problems, []);
    } finally { await c.close(); }
  });

  test('a small world limit: less quality, then fewer pixels, until the bytes fit', async () => {
    const tight: ProofLimits = { imageBytes: 60_000, side: 1000, pixels: 500_000 }, c = await club(tight), tab = await chrome.tab();
    try {
      await openForm(tab, c.url);
      await choose(tab, path('iphone-12mp.jpg'));
      await post(tab);
      const b = c.arrived.at(-1)!, i = photoInfo(b);
      assert.ok(b.length <= tight.imageBytes, `${b.length} bytes`);
      assert.ok(i.width * i.height <= tight.pixels && Math.abs(i.width / i.height - 0.75) < 0.01, `${i.width} x ${i.height}`);
      assert.equal((await room.look(b)).corners, 'RGBY');
    } finally { await c.close(); }
  });

  test('a phone held in any way (EXIF orientation 1 to 8): the photo stands upright, in both byte orders', async () => {
    const c = await club(HOSTED), tab = await chrome.tab();
    try {
      await openForm(tab, c.url);
      for (let held = 1; held <= 8; held++) {
        const name = `held-${held}.jpg`;
        put(name, await room.make({ w: 1200, h: 900, held, little: held % 2 === 0, noise: 5 }));
        await choose(tab, path(name));
        await arrivedWell((await inForm(tab))!.bytes, 1200, 900, name);
      }
      // a tall one, stored on its side: read at its new size at once, not at its own
      put('tall.jpg', await room.make({ w: 900, h: 3600, held: 6, noise: 5 }));
      await tab.eval(`(() => { const real = createImageBitmap; window.read = []; window.createImageBitmap = async (f, o) => { const p = await real(f, o); read.push([p.width, p.height]); return p; }; })()`);
      await choose(tab, path('tall.jpg'));
      await arrivedWell((await inForm(tab))!.bytes, 512, 2048, 'tall.jpg');
      assert.deepEqual(await tab.eval('read'), [[512, 2048]]);
    } finally { await c.close(); }
  });

  test('a file that is no photo: plain words, nothing in the form, what was typed stays, and the next photo works', async () => {
    const c = await club(HOSTED), tab = await chrome.tab();
    try {
      await openForm(tab, c.url);
      await tab.fill('#proof input[name=minutes]', '50');
      await tab.fill('#proof textarea', 'Two sets with Sam');
      for (const name of ['broken.jpg', 'notes.jpg', 'photo.heic']) {
        assert.equal(await choose(tab, path(name)), 'This page cannot read that photo. Choose another one (a JPEG or a PNG), or a smaller one.', name);
        assert.equal(await tab.eval(`document.getElementById('photo-state').classList.contains('no')`), true);
        assert.equal(await inForm(tab), null, `${name} is not sent`);
      }
      assert.deepEqual(await tab.eval(`[document.querySelector('#proof input[name=minutes]').value, document.querySelector('#proof textarea').value]`), ['50', 'Two sets with Sam']);
      assert.match(await choose(tab, path('small.jpg')), /ready/);
      assert.equal(await tab.eval(`document.getElementById('photo-state').classList.contains('no')`), false);
      // the last photo chosen counts, also when the one before it takes longer
      await tab.choose(FILE, [path('phone-48mp.jpg')]);
      await choose(tab, path('small.png'));
      assert.ok((await inForm(tab))!.bytes.equals(bytes.get('small.png')!));
      await new Promise((r) => setTimeout(r, 1500));
      assert.ok((await inForm(tab))!.bytes.equals(bytes.get('small.png')!), 'the 48 megapixel one does not come after it');
      // none after all (a chooser that is cancelled may empty the field): nothing is sent, nothing is said
      await tab.eval(`(() => { const f = document.querySelector('${FILE}'); f.value = ''; f.dispatchEvent(new Event('change')); })()`);
      assert.deepEqual(await tab.eval(`[document.querySelector('${FILE}').files.length, ${STATE}, document.querySelector('${POST}').disabled]`), [0, '', false]);
    } finally { await c.close(); }
  });

  test('one post for two presses; Back shows the form ready to use again', async () => {
    const c = await club(HOSTED), tab = await chrome.tab();
    try {
      await openForm(tab, c.url);
      await choose(tab, path('small.jpg'));
      await tab.fill('#proof input[name=minutes]', '45');
      // the example in the note goes with the kind
      const example = `document.querySelector('#proof textarea').placeholder`, kind = (k: string): string => `(() => { const s = document.querySelector('#proof select[name=kind]'); s.value = '${k}'; s.dispatchEvent(new Event('change')); return ${example}; })()`;
      assert.equal(await tab.eval(example), 'Two sets with Sam');
      assert.deepEqual([await tab.eval(kind('soccer')), await tab.eval(kind('running'))], ['Five-a-side with Sam', 'Together with Sam']);
      await tab.eval(`document.getElementById('proof').addEventListener('submit', () => { const b = document.querySelector('${POST}'); console.log('sent', b.disabled, b.textContent); })`);
      await tab.leave(`(() => { const b = document.querySelector('${POST}'); b.click(); b.click(); })()`);
      await tab.until(`location.pathname.startsWith('/board/t/')`, 'the proof on its thread');
      assert.deepEqual(tab.logs.filter((l) => l.startsWith('sent')), ['sent true Sending…']);
      assert.equal(c.arrived.length, 1);
      await tab.leave('history.back()');
      // the browser puts the photo back into its field; the button waits until the page has looked at it again
      await tab.until(`document.readyState === 'complete' && !document.querySelector('${POST}').disabled && (!document.querySelector('${FILE}').files.length || ${STATE}.includes('ready'))`, 'the form again, ready');
      assert.equal(await tab.eval(`document.querySelector('${POST}').textContent`), 'Add');
      assert.deepEqual(await tab.eval(`[document.querySelector('#proof select[name=kind]').value, ${example}]`), ['running', 'Together with Sam'], 'the kind as it was, with its example');
    } finally { await c.close(); }
  });

  test('a wait without an end says what to do: a photo that the browser never finishes, a post that was stopped; then the button works again', async () => {
    const c = await club(HOSTED), tab = await chrome.tab();
    try {
      await openForm(tab, c.url);
      // the page's 20 seconds in half a second; the first photo is never finished
      await tab.eval(`(() => {
        const timer = setTimeout, read = createImageBitmap;
        let n = 0;
        window.setTimeout = (f, ms) => timer(f, ms / 40);
        window.createImageBitmap = (...a) => n++ ? read(...a) : new Promise(() => { /* never */ });
      })()`);
      const now = (): Promise<unknown> => tab.eval(`[${STATE}, document.querySelector('${POST}').textContent, document.querySelector('${POST}').disabled]`);
      await tab.choose(FILE, [path('iphone-12mp.jpg')]);
      await tab.until(`${STATE} !== 'Making the photo smaller…'`, 'the words after a while');
      assert.deepEqual(await now(), ['This takes long. Choose another photo, or reload the page.', 'Add', true]);
      assert.match(await choose(tab, path('small-camera.jpg')), /ready/);
      // the browser's Stop while the post is on its way (or a connection that is gone), after a fifth of a second
      let go = (): void => undefined;
      c.hold = new Promise<void>((ok) => { go = ok; });
      await tab.fill('#proof input[name=minutes]', '45');
      await tab.eval('setTimeout(() => stop(), 8000)');
      await tab.click(POST);
      await tab.until(`!document.querySelector('${POST}').disabled`, 'the button again');
      assert.deepEqual(await now(), ['This takes long. Wait, or press "Add" again.', 'Add', false]);
      go();
      for (let free = false; !free;) {   // the world is done with the first one
        try { c.office.activity.proofs.startUpload('bob')(); free = true; } catch { await new Promise((r) => setTimeout(r, 10)); }
      }
      await post(tab);
    } finally { await c.close(); }
  });

  test('without a script: the form names both limits; a refused one keeps what was typed, also when the photo is too large to read', async () => {
    const c = await club(HOSTED), tab = await chrome.tab();
    try {
      await tab.cdp('Emulation.setScriptExecutionDisabled', { value: true });
      await openForm(tab, c.url);
      const typed = async (): Promise<unknown> => tab.eval(`(() => { const f = document.getElementById('proof').elements; return { minutes: f.minutes.value, kind: f.kind.value, date: f.date.value, text: f.text.value, photo: f.image.files.length, open: document.querySelector('details.prooff').open }; })()`);
      assert.match(await tab.eval<string>(`document.getElementById('photo-hint').textContent`), /^A JPEG or PNG, at most 3 MB and 2,048 pixels a side\./);
      await tab.fill('#proof input[name=minutes]', '50');
      await tab.fill('#proof select[name=kind]', 'running');
      await tab.fill('#proof select[name=date]', '2026-12-06');
      await tab.fill('#proof textarea', 'Two sets with Sam,\nafter work');
      const kept = { minutes: '50', kind: 'running', date: '2026-12-06', text: 'Two sets with Sam,\nafter work', photo: 0, open: true };
      put('huge.jpg', Buffer.concat([bytes.get('wide-12mp.jpg')!, Buffer.alloc(9 * MB, 5)]));
      for (const [name, why] of [['android-12mp.jpg', 'The photo is wider or taller than 2,048 pixels.'], ['iphone-12mp.jpg', 'The photo is larger than 3 MB.'], ['huge.jpg', 'The photo is too large: at most 3 MB.'], ['notes.jpg', 'The photo is a JPEG or a PNG.']]) {
        await tab.choose(FILE, [path(name)]);
        const page = tab.next('Page.loadEventFired', 30_000);
        await tab.click(POST);
        await page;
        assert.deepEqual([await tab.eval(`document.querySelector('#proof .note.bad')?.textContent`), await tab.eval(STATE)], [why, 'Choose the photo again: the page could not keep it.'], name);
        assert.deepEqual(await typed(), kept, name);
      }
      await tab.choose(FILE, [path('small.jpg')]);
      await tab.click(POST);
      await tab.until(`location.pathname.startsWith('/board/t/')`, 'the proof on its thread');
      assert.match(await tab.eval<string>('document.body.innerText'), /50 min of running, Sun 6 Dec/);
      assert.ok(c.arrived.at(-1)!.equals(bytes.get('small.jpg')!));
    } finally { await c.close(); }
  });

  test('with a script, a refused form comes back ready to use: what was typed, and the photo to choose again', async () => {
    const c = await club(HOSTED), tab = await chrome.tab();
    try {
      await openForm(tab, c.url);
      await choose(tab, path('iphone-12mp.jpg'));
      await tab.fill('#proof textarea', 'After work');
      const end = c.office.activity.proofs.startUpload('bob'); // another proof of Bob's, from his phone
      await tab.fill('#proof input[name=minutes]', '45');
      const page = tab.next('Page.loadEventFired', 30_000);
      await tab.click(POST);
      await page;
      end();
      assert.equal(await tab.eval(`document.querySelector('#proof .note.bad').textContent`), 'Another activity of yours is on its way. Wait for it.');
      assert.equal(await tab.eval(STATE), 'Choose the photo again: the page could not keep it.');
      assert.deepEqual(await tab.eval(`[document.querySelector('#proof textarea').value, document.querySelector('${POST}').disabled, document.querySelector('${FILE}').files.length]`), ['After work', false, 0]);
      await choose(tab, path('iphone-12mp.jpg'));
      await post(tab);
      await arrivedWell(c.arrived.at(-1)!, 1536, 2048, 'the second try');
    } finally { await c.close(); }
  });

  test('the browser app\'s page: agentOffice.photo opens the browser\'s chooser within a click, and gives the photo made to fit; a chooser that is cancelled says nothing', async () => {
    const shell = readFileSync(new URL('../../client/web/shell.html', import.meta.url), 'utf8').replace('$GODOT_CONFIG', '{}').replace('$GODOT_THREADS_ENABLED', 'false').replace(/\$GODOT_\w+/g, '');
    const srv = createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url === '/' ? shell : ''); });
    await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
    const tab = await chrome.tab();
    try {
      await tab.goto(`http://127.0.0.1:${(srv.address() as AddressInfo).port}/`);
      await tab.cdp('Page.setInterceptFileChooserDialog', { enabled: true });
      // the app's button: what it hears, as words or as a picture's bytes
      await tab.eval(`(() => {
        window.heard = [];
        const words = (x) => typeof x === 'string' ? x : new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.readAsDataURL(new Blob([x])); });
        const b = document.createElement('button');
        b.style = 'position: fixed; inset: 0; z-index: 99';
        b.onclick = () => agentOffice.photo(!!window.camera, ${HOSTED.imageBytes}, ${HOSTED.side}, ${HOSTED.pixels}, (x) => heard.push(words(x)));
        document.body.append(b);
      })()`);
      const chooser = async (): Promise<(name: string) => Promise<void>> => {
        const opened = tab.next('Page.fileChooserOpened', 60_000); // long: a busy computer is no failure
        for (const type of ['mousePressed', 'mouseReleased']) await tab.cdp('Input.dispatchMouseEvent', { type, x: 50, y: 50, button: 'left', clickCount: 1 });
        const { backendNodeId } = await opened;
        return async (name) => { await tab.cdp('DOM.setFileInputFiles', { files: [path(name)], backendNodeId }); };
      };
      const heard = async (n: number): Promise<string[]> => { await tab.until(`heard.length >= ${n}`, `${n} answers`, 60_000); return tab.eval<string[]>('Promise.all(heard)'); };
      const cancelled = await chooser();
      assert.deepEqual(await tab.eval(`[document.querySelectorAll('input[type=file]').length, document.querySelector('input[type=file]').accept, document.querySelector('input[type=file]').getAttribute('capture')]`), [1, 'image/jpeg,image/png', null]);
      await (await chooser())('iphone-12mp.jpg');
      const [working, photo] = await heard(2);
      assert.equal(working, 'working');
      await arrivedWell(Buffer.from(photo, 'base64'), 1536, 2048, 'iphone-12mp.jpg');
      await cancelled('small.jpg').catch(() => { /* its field is gone from the page */ });
      await (await chooser())('notes.jpg');
      assert.deepEqual((await heard(4)).slice(2), ['working', 'unreadable'], 'the first chooser, left for the second, says nothing');
      await tab.eval('window.camera = true');
      const camera = await chooser();
      assert.equal(await tab.eval(`document.querySelector('input[type=file]').getAttribute('capture')`), 'environment', 'a phone opens its camera at once');
      await camera('small.jpg');
      assert.ok(Buffer.from((await heard(6))[5], 'base64').equals(bytes.get('small.jpg')!), 'a photo that fits, as it is');
      assert.equal(await tab.eval(`document.querySelectorAll('input[type=file]').length`), 0, 'nothing stays on the page');
    } finally { srv.closeAllConnections(); srv.close(); }
  });
});

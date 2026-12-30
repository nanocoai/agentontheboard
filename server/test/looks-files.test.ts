// The files of looks (spec/docs/looks.md), read as if each came from somebody who means harm: pictures by their bytes and
// without what a camera writes into them (src/looks/picture.ts), drawings that could run, load or never end (svg.ts), and
// 3D models that point outside or say one thing and hold another (model.ts). Nothing goes out as it came: each file is
// written anew. What would keep a server or a page busy has a time here (`soon`): processor time, for this computer may
// have other work to do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FileError, pictureInfo, pictureOnly } from '../src/looks/picture.ts';
import { drawing } from '../src/looks/svg.ts';
import { MODEL, isModel, modelInfo, modelOnly } from '../src/looks/model.ts';
import { ROOT } from './helpers.ts';
import { glb, inside, jpeg, model, png, pngPart, points, riff, webpHead, type Doc } from './made-files.ts';

/** What `f` gives back, in at most `ms` of processor time. */
const soon = <T>(ms: number, f: () => T): T => { const t = process.cpuUsage(), r = f(), u = process.cpuUsage(t), took = Math.round((u.user + u.system) / 1000); assert.ok(took < ms, `${took} ms of processor time, ${ms} is the most`); return r; };
/** What a reader says no with: its sentence. */
const refused = (f: () => unknown): string => { try { f(); } catch (e) { if (e instanceof FileError) return e.message; throw e; } return 'taken'; };

// ---- pictures
test('a picture is what its bytes say, and comes out without a word about where it was taken', async () => {
  const words = Buffer.from('comment\0taken at home, 52.1, 4.3'), a = png(64, 32, [pngPart('tEXt', words)]);
  assert.deepEqual(pictureInfo(a, 1024), { type: 'image/png', width: 64, height: 32 });
  const clean = await pictureOnly(Buffer.concat([a, Buffer.from('<script>alert(1)</script>')]), 1024);
  assert.deepEqual([clean.type, clean.bytes.includes('taken at home'), clean.bytes.includes('script'), pictureInfo(clean.bytes, 1024).width], ['image/png', false, false, 64]);
  // the page's own first picture is a real WebP
  const first = readFileSync(join(ROOT, '..', 'web/public/first-house-day.webp')), info = pictureInfo(first, 16_000);
  assert.equal(info.type, 'image/webp'); assert.ok(info.width > 200 && info.height > 200);
  assert.ok((await pictureOnly(first, 16_000)).bytes.length <= first.length);
  const said = riff(['VP8X', webpHead(300, 200, 0x3c)], ['ICCP', Buffer.from('a profile')], ['ALPH', Buffer.from([0, 1])], ['VP8L', points(300, 200)], ['EXIF', words], ['XMP ', words]);
  assert.deepEqual(pictureInfo(said, 1024), { type: 'image/webp', width: 300, height: 200 });
  assert.deepEqual((await pictureOnly(said, 1024)).bytes, riff(['VP8X', webpHead(300, 200, 0x10)], ['ALPH', Buffer.from([0, 1])], ['VP8L', points(300, 200)]));
});

test('no picture that would fill a computer, moves, or is something else', () => {
  assert.equal(refused(() => pictureInfo(png(1025, 1), 1024)), 'The picture is wider or taller than 1,024 pixels.');
  assert.equal(refused(() => pictureInfo(riff(['VP8L', points(16_000, 16_000)]), 1024)), 'The picture is wider or taller than 1,024 pixels.');
  // a head that says it is small, over a picture that is not
  assert.equal(refused(() => pictureInfo(riff(['VP8X', webpHead(64, 64, 0)], ['VP8L', points(16_000, 16_000)]), 1024)), 'The picture cannot be read.');
  assert.equal(refused(() => pictureInfo(riff(['VP8X', webpHead(64, 64, 2)], ['ANIM', Buffer.alloc(6)], ['ANMF', Buffer.alloc(20)]), 1024)), 'This picture moves. Only still ones are taken.');
  assert.equal(refused(() => pictureInfo(riff(['VP8L', points(8, 8)], ['VP8L', points(8, 8)]), 1024)), 'The picture cannot be read.');
  const cut = riff(['VP8L', points(8, 8)]); cut.writeUInt32LE(9999, 4);
  assert.equal(refused(() => pictureInfo(cut, 1024)), 'The picture cannot be read.');
  for (const b of [Buffer.from('GIF89a and more bytes than twenty'), Buffer.from('<html>'), Buffer.alloc(0), Buffer.from('RIFF')]) assert.equal(refused(() => pictureInfo(b, 1024)), 'A picture is a WebP, a PNG, a JPEG or an SVG.');
  assert.notEqual(refused(() => pictureInfo(png().subarray(0, 30), 1024)), 'taken');
});

test('a JPEG that is one size for one reader and another for the next is refused', async () => {
  const small = jpeg(64, 64);
  assert.deepEqual(pictureInfo(small, 1024), { type: 'image/jpeg', width: 64, height: 64 });
  // a stuffed byte with a length: this would jump over a whole second picture, and a browser reads into it
  const second = jpeg(5000, 5000).subarray(2), jump = (marker: number): Buffer => { const h = Buffer.from([0xff, 0xd8, 0xff, marker, 0, 0]); h.writeUInt16BE(second.length + 2, 4); return Buffer.concat([h, second, small.subarray(2)]); };
  for (const marker of [0x00, 0x4f, 0xbf, 0xc8, 0xd8, 0xf0, 0xfd]) assert.equal(refused(() => pictureInfo(jump(marker), 1024)), 'The JPEG is damaged.', marker.toString(16));
  const frame = second.subarray(0, 19);
  assert.equal(refused(() => pictureInfo(Buffer.concat([small.subarray(0, 21), frame, small.subarray(21)]), 1024)), 'The JPEG has more than one picture in it.');
  const a = png(8, 8), b = png(4000, 4000).subarray(8, 33);
  assert.equal(refused(() => pictureInfo(Buffer.concat([a.subarray(0, 33), b, a.subarray(33)]), 1024)), 'The PNG is damaged.');
});

// ---- drawings
const draw = (inside: string, head = 'viewBox="0 0 100 50"'): string => `<svg ${head}>${inside}</svg>`;
const drawn = (s: string): string => drawing(Buffer.from(s)).toString('utf8');
const START = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="256" height="128" viewBox="0 0 100 50"';

test('a drawing is written anew: what it shows, and nothing else that was in the file', () => {
  assert.equal(drawn(draw('<circle r="4"/>')), `${START}><circle r="4"/></svg>`);
  assert.equal(drawn(`\ufeff<?xml version="1.0" encoding="utf-7"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<!-- made by hand -->\n${draw('\n  <g>\n<path d="M0 0L1 1"/><!-- a line --></g>')}\n<!-- end -->\n`), `${START}><g><path d="M0 0L1 1"/></g></svg>`);
  assert.equal(drawn('<svg xmlns="http://www.w3.org/2000/svg" width="64px" height="32"><rect/></svg>'), '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="32" viewBox="0 0 64 32"><rect/></svg>');
  // what a design program notes for itself, and where somebody saved it
  assert.equal(drawn(draw('<title>My logo</title><metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><script>x</script></rdf:RDF></metadata><inkscape:grid id="g"/>'
    + '<g id="Layer 1" class="a" inkscape:label="old" data-name="x" aria-label="y"><rect id="r" width="2" onclic="1" style="fill:#f00;-inkscape-stroke:none;stroke-dasharray:none;mix-blend-mode:normal"/></g>',
  'viewBox="0 0 100 50" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" inkscape:export-filename="/volumes/somebody/logo.png" enable-background="new 0 0 1 1" id="say it"').replace(' onclic="1"', '')), `${START}><g><rect width="2" style="fill:#f00"/></g></svg>`);
  // gradients, clip paths and text are fine; every name and address is written here, as it was read
  assert.equal(drawn(draw('<defs><linearGradient id="g"><stop offset="0" stop-color="rgb(1 2 3)"/></linearGradient><radialGradient id="h" xlink:href="#g" r="2"/><clipPath id="c"><rect width="9" height="9"/></clipPath></defs>'
    + '<rect style="fill: url( \'#g\' ) red;stroke:hsl(10,20%,30%)" clip-path="url(&quot;#c&quot;)" transform="translate(1 2) rotate(45)"/><circle r="1" fill="URL(#h)"/><text font-family="\'A &amp; B\', monospace">sudo <tspan x="1">&lt;3 &#38; "x"</tspan></text>')),
  `${START}><defs><linearGradient id="g"><stop offset="0" stop-color="rgb(1 2 3)"/></linearGradient><radialGradient xlink:href="#g" r="2" id="h"/><clipPath id="c"><rect width="9" height="9"/></clipPath></defs>`
    + '<rect style="fill:url(#g) red;stroke:hsl(10,20%,30%)" clip-path="url(#c)" transform="translate(1 2) rotate(45)"/><circle r="1" fill="url(#h)"/><text font-family="\'A &amp; B\', monospace">sudo <tspan x="1">&lt;3 &amp; &quot;x&quot;</tspan></text></svg>');
  // and what comes out goes in again, the same
  const once = drawn(draw('<linearGradient id="a"/><path fill="url(#a)" d="M0 0h1"/><text>a &lt; b</text>'));
  assert.equal(drawn(once), once);
});

test('no drawing that runs, loads or hides something', () => {
  const no = (inside: string, why: RegExp, head?: string): void => assert.match(refused(() => drawn(draw(inside, head))), why, inside.slice(0, 80));
  const HEAD = 'viewBox="0 0 1 1" xmlns:x="http://www.w3.org/1999/xlink"';
  for (const tag of ['script', 'SCRIPT', 'foreignObject', 'a', 'animate', 'set', 'filter', 'marker', 'mask', 'pattern', 'textPath', 'iframe', 'video', 'switch', 'view']) no(`<${tag}/>`, new RegExp(`^This drawing has <${tag}> in it\\. Please export it as plain shapes or as PNG\\.$`));
  no('<style>*{fill:url(http://a)}</style>', /has <style> in it.*fill=/);
  for (const tag of ['use', 'symbol']) no(`<g><${tag} href="#x"/></g>`, new RegExp(`^This drawing uses copies \\(<${tag}>\\)\\. Please export it as plain shapes or as PNG\\.$`));
  no(`<image href="data:image/png;base64,${png().toString('base64')}"/>`, /has a picture in it \(<image>\)\. Send the picture itself/);
  no('', /has onload=… in it/, 'viewBox="0 0 1 1" onload="alert(1)"');
  no('<rect ONCLICK="x"/>', /has ONCLICK=… in it/);
  no('<rect x:onclick="x"/>', /has x:onclick=… in it/, HEAD);
  // what is of another language is not kept, whatever it is called
  assert.equal(drawn(draw('<x:script>alert(1)</x:script><rect/>', HEAD)).includes('script'), false);
  // addresses, however they are written
  for (const v of ['https://example.com/a.png', '//example.com/a.png', 'a.png', 'javascript:alert(1)', 'java\nscript:alert(1)', '&#104;ttp://example.com', 'data:image/svg+xml;base64,PHN2Zy8+', 'other.svg#x', '#', '', '# a', '#a ', '#%61']) for (const word of ['href', 'xlink:href', 'x:href', 'src'])
    no(`<linearGradient id="a"/><linearGradient id="b" ${word}="${v}"/>`, /points to something outside of it/, HEAD);
  for (const v of ['url(http://a/b)', 'url(a.svg#b)', "url( 'https://a' )", 'url(&quot;//a&quot;)', 'URL(x)', 'url (x)', 'url(#a b)', 'url(#a) url(#a)', 'url(#%61)', 'red url(#a)']) for (const how of [`fill="${v}"`, `style="fill:${v}"`]) no(`<linearGradient id="a"/><rect ${how}/>`, /outside of it|address/);
  no('<rect style="fill:u\\72l(http:a)"/>', /has \\ in fill=/);
  no('<rect style="fill:red/**/"/>', /has \/\* in fill=/);
  no('<rect fill="var(--x)"/>', /uses var\(…\) in fill=/);
  for (const [word, v] of [['filter', 'url(#f)'], ['filter', 'blur(9px)'], ['mask', 'url(#m)'], ['marker-end', 'url(#m)'], ['stroke-dasharray', '0.0001'], ['mix-blend-mode', 'screen']]) no(`<rect style="${word}:${v}"/>`, new RegExp(`^This drawing uses ${word}\\. Please export`));
  no('<rect stroke-dasharray="1 1"/>', /uses stroke-dasharray/);
  no('<linearGradient id="a"/><rect transform="url(#a)"/>', /uses url\(#…\) in transform=/);
  no('<g xmlns="http://www.w3.org/1999/xhtml"/>', /xmlns of <g> must be/);
  // tricks of XML
  assert.match(refused(() => drawn(`<!DOCTYPE svg [<!ENTITY a "b">]>${draw('&a;')}`)), /begins with <!/);
  no('<![CDATA[<script/>]]>', /begins with <!/);
  assert.match(refused(() => drawn(`<?xml version="1.0"?><?xml-stylesheet href="a.css"?>${draw('')}`)), /begins with <\?/);
  for (const bad of ['', 'hello', '<svg', '<svg viewBox="0 0 1 1">', '<svg viewBox="0 0 1 1"><g></svg>', '<svg viewBox="0 0 1 1"/><svg viewBox="0 0 1 1"/>', '<svg viewBox="0 0 1 1" viewBox="0 0 2 2"/>', '<svg viewBox="0 0 1 1"/>more', '<svg viewBox=0/>', '<svg viewBox="0 0 1 1"><g a="<"/></svg>', '<svg viewBox="0 0 1 1">&nbsp;</svg>', '<svg viewBox="0 0 1 1">a & b</svg>', '<svg viewBox="0 0 1 1"><g a:b="1"/></svg>', '<svg viewBox="0 0 1 1"><a:b/></svg>', '<svg viewBox="0 0 1 1">\u0001</svg>', '<svg viewBox="0 0 1 1"><!-- a -- b --></svg>', '<svg viewBox="0 0 1 1">&#0;</svg>', '<svg viewBox="0 0 1 1"><text>&#1;</text></svg>', '<svg viewBox="0 0 1 1"><text>&#xffff;</text></svg>'])
    assert.equal(refused(() => drawn(bad)), 'The drawing cannot be read: it is not a whole, correct SVG.', bad);
  assert.equal(refused(() => drawing(Buffer.from([0x3c, 0x73, 0xff, 0xfe]))), 'The drawing is not UTF-8 text.');
  assert.equal(refused(() => drawn('<g/>')), 'A drawing begins with <svg …>.');
  assert.match(refused(() => drawn('<svg/>')), /Give the drawing a viewBox/);
  for (const box of ['0 0 0 10', '0 0 10', 'a b c d', '0 0 1e999 1', '0 0 -5 5']) assert.match(refused(() => drawn(`<svg viewBox="${box}"/>`)), /viewBox is four numbers/, box);
  for (const nothing of ['', '<title>x</title>', '<defs><rect/></defs>', '<clipPath><rect/></clipPath>', '<g/>']) no(nothing, /^There is nothing to see in this drawing\.$/);
  // parts where they do not belong
  for (const odd of ['<clipPath id="c"><g><path/></g></clipPath>', '<clipPath id="c"><text>x</text></clipPath>', '<linearGradient><rect/></linearGradient>', '<rect><circle/></rect>', '<svg viewBox="0 0 1 1"/>', '<stop/>', '<tspan/>']) no(odd, /where it does not belong/);
});

test('no drawing that is small in the file and endless on the screen', () => {
  const no = (inside: string, why: RegExp): void => assert.match(soon(1500, () => refused(() => drawn(draw(inside)))), why, inside.slice(0, 80));
  // ten copies of ten copies of ..., with a name that the server reads in one way and a browser in another
  const tower = (id: (i: number) => string, to: (i: number) => string): string => Array.from({ length: 10 }, (_, i) => `<g id="${id(i + 1)}">${`<use href="${to(i)}"/>`.repeat(10)}</g>`).join('');
  for (const [first, id, to] of [['', (i: number) => `a${i}`, (i: number) => `#a${i}`], ['<g id=" a1"/><g id=" a0"/>', (i: number) => `a${i}`, (i: number) => `#a${i}`], ['', (i: number) => `a ${i}`, (i: number) => `#a ${i}`]] as const) no(`${first}<g id="${id(0)}"><rect/></g>${tower(id, to)}`, /uses copies/);
  // the same with what is left to point at: a name that is there twice or not at all, one that is not as it is written
  const g = (id: string, to = ''): string => `<linearGradient id="${id}"${to ? ` href="#${to}"` : ''}/>`;
  no(`${g('a')}${g('a')}<rect fill="url(#a)"/>`, /have the same name \(id="a"\)/);
  no('<rect fill="url(#a)"/>', /points to #a, and nothing in it/);
  no(`${g(' a')}<rect fill="url(#a)"/>`, /points to #a, and nothing in it/);
  no('<g id="a"/><rect fill="url(#a)"/>', /points to #a, and nothing in it/);
  no(`${g('a')}<rect clip-path="url(#a)"/>`, /points to #a, and nothing in it/);
  no(`${g('a', 'b')}${g('b', 'a')}<rect fill="url(#a)"/>`, /made of itself/);
  no(`${g('a', 'a')}<rect/>`, /made of itself/);
  no('<clipPath id="c"><rect clip-path="url(#c)"/></clipPath><rect clip-path="url(#c)"/>', /a clip path in a clip path/);
  no('<clipPath id="c" clip-path="url(#c)"><rect/></clipPath><rect/>', /uses url\(#…\) in clip-path=/);
  // one long path is fine, and too much when many parts are drawn through it
  const path = `<path d="M0 0${'L9 9L0 5'.repeat(3400)}"/>`, TOO = /^This drawing is too much work for a small logo\. Please export it as plain shapes or as PNG\.$/;
  assert.ok(soon(1500, () => drawn(draw(path))).length > 27_000);
  assert.ok(soon(1500, () => drawn(draw(`<clipPath id="c">${path}</clipPath><g clip-path="url(#c)">${'<rect/>'.repeat(8)}</g>`))).length > 27_000);
  no(`<clipPath id="c">${path}</clipPath><g clip-path="url(#c)">${'<rect/>'.repeat(12)}</g>`, TOO);
  no(`<clipPath id="c">${path}</clipPath>${'<rect clip-path="url(#c)"/>'.repeat(12)}`, TOO);
  no(`<linearGradient id="a">${'<stop offset="0"/>'.repeat(1000)}</linearGradient>${'<rect fill="url(#a)"/>'.repeat(300)}`, TOO);
  // hundreds of layers, each as large as the picture
  assert.equal(refused(() => drawn(draw('<g opacity=".5"><rect/></g>'.repeat(200)))), 'taken');
  no('<g opacity=".5"><rect/></g>'.repeat(400), TOO);
  no('<g>'.repeat(50) + '</g>'.repeat(50), /more than 40 parts deep/);
  no(`<g>${'<g/>'.repeat(6000)}</g>`, /more than 5000 parts/);
});

test('a drawing of the largest size is read at once, whatever is in it', () => {
  const long = 32 * 1024 - 60;
  for (const s of [`<rect class="${'a'.repeat(long)}"/>`, `<rect fill="${'('.repeat(long)}"/>`, `<rect fill="${'a('.repeat(long / 2)}"/>`, '<g>' + ' '.repeat(long), `<g ${' '.repeat(long)}`, '&'.repeat(long), `&${'a'.repeat(long)}`, '<!--' + '-'.repeat(long), `<rect fill="${'url('.repeat(long / 4)}"/>`, '<g/>'.repeat(long / 4),
    `<rect style="${';'.repeat(long)}"/>`, `<rect style="fill:${' '.repeat(long)}x"/>`, `<rect style="${'fill:url(#a);'.repeat(long / 13)}"/>`, `<rect fill="url(#${'a'.repeat(long)}"/>`, `<rect fill="${' '.repeat(long)}"/>`, `<!DOCTYPE svg ${' '.repeat(long)}`, `<rect filter="${' '.repeat(long)}"/>`, `<linearGradient id="a0"/>${Array.from({ length: 600 }, (_, i) => `<linearGradient id="a${i + 1}" href="#a${i}"/>`).join('')}<rect fill="url(#a600)"/>`])
    soon(500, () => refused(() => drawn(draw(s))));
});

// ---- models
/** What is wrong with a model that `change` has made. */
const wrong = (change: (d: Doc, data: Buffer) => void): string => refused(() => modelInfo(model(2, change)));
const BROKEN = 'This model cannot be read: its index and its data do not fit together.', HEAVY = 'The data of this model takes more than 5 MB.';

test('a model: what it is made of is counted as it is drawn', () => {
  assert.ok(isModel(model()));
  assert.deepEqual(modelInfo(model(2)), { triangles: 2, parts: 1, pictures: 1, bones: 1 });
  assert.equal(modelInfo(model(20_000)).triangles, 20_000);
  assert.equal(modelInfo(model(2, (d) => { d.meshes[0].primitives[0].mode = 5; })).triangles, 4, 'a strip');
  assert.equal(modelInfo(model(2, (d) => { delete d.meshes[0].primitives[0].indices; })).triangles, 1, 'without an order');
  // the same mesh three times is drawn three times
  assert.equal(refused(() => modelInfo(model(27_068, (d) => { d.nodes.push({ mesh: 0 }, { mesh: 0 }); d.scenes[0].nodes = [0, 2, 3]; }))), 'This model has 81,204 triangles; 60,000 is the most.');
  assert.equal(refused(() => modelInfo(model(1, (d) => { d.nodes = Array.from({ length: 101 }, () => ({ mesh: 0 })); d.scenes[0].nodes = d.nodes.map((_: unknown, i: number) => i); delete d.animations; }))), 'This model is made of 101 parts; 100 is the most. Join them before you export it.');
});

test('a model is written anew: its corners, its bones, its pictures, and nothing else that was in the file', async () => {
  const words = Buffer.from('comment\0taken at home, 52.1, 4.3'), odd = Buffer.concat([Buffer.from('any program or film'), Buffer.alloc(3_000_000, 7)]);
  const sent = model(2, (d, data) => {
    Object.assign(d.asset, { copyright: 'Somebody, CC BY 4.0', extras: { path: '/volumes/somebody/robot.blend' } });
    d.nodes[0].extras = { uri: 'words of a program' }; d.nodes[1].name = 'Head'; d.nodes.push({ mesh: 0 }, { camera: 0 });
    d.meshes[0].primitives[0].attributes._SECRET = 0; d.meshes[0].primitives[0].targets = [{ POSITION: 0 }]; d.meshes[0].extras = { targetNames: ['smile'] };
    d.accessors[0].min = [0, 0, 0]; d.accessors[0].max = [0.001, 0.001, 0.001];
    Object.assign(d.materials[0], { name: 'skin', extensions: { KHR_materials_emissive_strength: { emissiveStrength: 1e38 }, KHR_materials_clearcoat: { clearcoatFactor: 1 } }, emissiveFactor: [9, 0.5, -1] });
    d.materials.push({ emissiveFactor: [1, 1, 1] }); d.cameras = [{ type: 'perspective' }]; d.lamps = [1];
    d.extensionsUsed = ['KHR_materials_emissive_strength', 'KHR_materials_clearcoat', 'KHR_lights_punctual', '<img src=x>'];
    void data;
  }, { picture: png(16, 16, [pngPart('tEXt', words)]), more: odd });
  assert.ok(sent.length > 3_000_000 && sent.includes('taken at home') && sent.includes('any program'));
  const kept = await modelOnly(sent), { doc, data } = inside(kept);
  assert.ok(kept.length < 3000, `${kept.length} bytes`);
  for (const gone of ['taken at home', 'any program', '/volumes/', '_SECRET', 'smile', 'camera', 'lamps', 'extras', 'clearcoat', 'lights', '<img', 'words of']) assert.equal(kept.includes(gone), false, gone);
  assert.deepEqual(doc.asset, { version: '2.0', copyright: 'Somebody, CC BY 4.0' });
  assert.deepEqual([doc.scene, doc.scenes, doc.nodes.length, doc.nodes[1].name, doc.materials.length, doc.accessors.length, doc.bufferViews.length], [0, [{ nodes: [0] }], 2, 'Head', 1, 5, 6]);
  // how large it is comes from its corners, and it lights nobody else
  assert.deepEqual([doc.accessors[0].min, doc.accessors[0].max], [[0, 0, 0], [1, 1, 0]]);
  assert.deepEqual([doc.materials[0].emissiveFactor, doc.materials[0].extensions, doc.extensionsUsed], [[1, 0.5, 0], { KHR_materials_emissive_strength: { emissiveStrength: 5 } }, ['KHR_materials_emissive_strength']]);
  const v = doc.bufferViews[doc.images[0].bufferView], picture = data.subarray(v.byteOffset, v.byteOffset + v.byteLength);
  assert.deepEqual(pictureInfo(picture, 16), { type: 'image/png', width: 16, height: 16 });
  // it is the same model, and what comes out goes in again, the same
  assert.deepEqual(modelInfo(kept), modelInfo(sent));
  assert.ok((await modelOnly(kept)).equals(kept));
});

test('a model of corners in all their kinds comes out as it went in', async () => {
  // corners as whole numbers, between other numbers ("interleaved"), and a list with two places set again ("sparse")
  const rows = Buffer.alloc(3 * 24);
  for (let i = 0; i < 3; i++) { [i, 100 * i, -7].forEach((v, k) => rows.writeInt16LE(v, i * 24 + k * 2)); [0, 0, 127].forEach((v, k) => rows.writeInt8(v, i * 24 + 8 + k)); [i * 100, 9].forEach((v, k) => rows.writeUInt16LE(v, i * 24 + 12 + k * 2)); [0, 0, 0, 0].forEach((v, k) => rows.writeUInt8(v, i * 24 + 16 + k)); [255, 0, 0, 0].forEach((v, k) => rows.writeUInt8(v, i * 24 + 20 + k)); }
  const again = Buffer.alloc(4 + 24); again.writeUInt8(1, 0); again.writeUInt8(2, 1); [5, 6, 7, 8, 9, 10].forEach((v, i) => again.writeFloatLE(v, 4 + i * 4));
  const sent = model(1, (d) => {
    const at = d.bufferViews.length, n = d.accessors.length, list = (byteOffset: number, componentType: number, type: string, normalized?: boolean): void => { d.accessors.push({ bufferView: at, byteOffset, componentType, type, count: 3, normalized }); };
    d.bufferViews.push({ buffer: 0, byteOffset: d.at, byteLength: 72, byteStride: 24 }, { buffer: 0, byteOffset: d.at + 72, byteLength: 4 }, { buffer: 0, byteOffset: d.at + 76, byteLength: 24 });
    list(0, 5122, 'VEC3'); list(8, 5120, 'VEC3', true); list(12, 5123, 'VEC2', true); list(16, 5121, 'VEC4'); list(20, 5121, 'VEC4', true);
    d.accessors.push({ bufferView: 0, componentType: 5126, type: 'VEC3', count: 3, sparse: { count: 2, indices: { bufferView: at + 1, componentType: 5121 }, values: { bufferView: at + 2 } } });
    d.meshes.push({ primitives: [{ attributes: { POSITION: n, NORMAL: n + 1, TEXCOORD_0: n + 2, JOINTS_0: n + 3, WEIGHTS_0: n + 4 } }] }, { primitives: [{ attributes: { POSITION: n + 5 } }] });
    d.nodes[0] = { children: [1, 2, 3] }; d.nodes.push({ mesh: 1, skin: 0 }, { mesh: 2 }); d.skins = [{ joints: [1] }]; delete d.at;
  }, { more: Buffer.concat([rows, again]) });
  const kept = await modelOnly(sent), { doc, data } = inside(kept);
  const numbers = (i: number): number[] => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type as string]!, one = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5126: 4 }[a.componentType as number]!, read = { 5120: 'readInt8', 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5126: 'readFloatLE' }[a.componentType as number] as 'readInt8';
    return Array.from({ length: a.count * n }, (_, k) => data[read](v.byteOffset + Math.floor(k / n) * (v.byteStride ?? one * n) + (k % n) * one)); };
  const [whole, sparse] = [doc.meshes[0].primitives[0].attributes, doc.meshes[1].primitives[0].attributes];
  assert.deepEqual([numbers(whole.POSITION), numbers(whole.NORMAL), numbers(whole.TEXCOORD_0), numbers(whole.WEIGHTS_0).slice(0, 4)], [[0, 0, -7, 1, 100, -7, 2, 200, -7], [0, 0, 127, 0, 0, 127, 0, 0, 127], [0, 9, 100, 9, 200, 9], [255, 0, 0, 0]]);
  assert.deepEqual([doc.accessors[whole.POSITION].min, doc.accessors[whole.POSITION].max, doc.accessors[whole.NORMAL].normalized, doc.extensionsRequired], [[0, 0, -7], [2, 200, -7], true, ['KHR_mesh_quantization']]);
  assert.deepEqual([numbers(sparse.POSITION), doc.accessors[sparse.POSITION].max, doc.accessors[sparse.POSITION].sparse], [[0, 0, 0, 5, 6, 7, 8, 9, 10], [8, 9, 10], undefined]);
  for (const a of doc.accessors) assert.equal((doc.bufferViews[a.bufferView].byteStride ?? 4) % 4, 0);
  assert.ok((await modelOnly(kept)).equals(kept));
  // colours, and how much a corner hangs on a bone, are amounts from 0 to 1, whatever they were called
  const floats = Buffer.alloc(3 * 28); for (let i = 0; i < 3; i++) [9, -1, 0.5, 1e6, 0.25, 0, 0].forEach((v, k) => floats.writeFloatLE(v, i * 28 + k * 4));
  const loud = inside(await modelOnly(model(1, (d) => {
    const at = d.bufferViews.length, n = d.accessors.length; d.bufferViews.push({ buffer: 0, byteOffset: d.at, byteLength: 84, byteStride: 28 }); delete d.at;
    d.accessors.push({ bufferView: at, componentType: 5126, type: 'VEC3', count: 3 }, { bufferView: at, byteOffset: 12, componentType: 5126, type: 'VEC4', count: 3 }); d.accessors[3].normalized = true; d.accessors[1].normalized = true;
    Object.assign(d.meshes[0].primitives[0].attributes, { COLOR_0: n, WEIGHTS_0: n + 1 });
  }, { more: floats }))), part = loud.doc.meshes[0].primitives[0], three = (i: number, n: number): number[] => { const a = loud.doc.accessors[i]; return Array.from({ length: n }, (_, k) => loud.data.readFloatLE(loud.doc.bufferViews[a.bufferView].byteOffset + k * 4)); };
  assert.deepEqual([three(part.attributes.COLOR_0, 3), three(part.attributes.WEIGHTS_0, 4)], [[1, 0, 0.5], [1, 0.25, 0, 0]]);
  assert.deepEqual([loud.doc.accessors[part.attributes.JOINTS_0].normalized, loud.doc.accessors[part.indices].normalized], [undefined, undefined]);
});

test('no model that points outside, cannot be read without more, or is too much', () => {
  const no = (change: (d: Doc, data: Buffer) => void, why: string | RegExp): void => { const r = wrong(change); if (typeof why === 'string') assert.equal(r, why); else assert.match(r, why); };
  const OUTSIDE = 'This model points to a file outside of it (uri). Everything must be in the one .glb file.';
  no((d) => { d.images[0] = { uri: 'https://example.com/a.png' }; }, OUTSIDE);
  no((d) => { d.images[0].uri = 'data:image/png;base64,AAAA'; }, OUTSIDE);
  no((d) => { d.buffers[0].uri = 'other.bin'; }, OUTSIDE);
  for (const name of ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu']) for (const k of ['extensionsUsed', 'extensionsRequired']) no((d) => { d[k] = [name]; }, `This model uses ${name}, which the office does not read. Export it without.`);
  no((d) => { d.extensionsRequired = ['KHR_materials_transmission']; }, 'This model uses KHR_materials_transmission, which the office does not read. Export it without.');
  no((d) => { d.extensionsRequired = ['<img src=x>']; }, 'This model uses an extension, which the office does not read. Export it without.');
  no((d) => { d.images = Array(7).fill(d.images[0]); }, 'This model has 7 pictures; 6 is the most.');
  no((d) => { d.nodes.push(...Array.from({ length: 128 }, () => ({}))); d.nodes[0].children = d.nodes.map((_: unknown, i: number) => i).slice(1); d.skins[0].joints = d.nodes[0].children; }, 'This model has 129 bones; 128 is the most.');
  no((d) => { d.nodes = Array.from({ length: 1001 }, () => ({})); }, 'This model has 1,001 nodes; 1,000 is the most.');
  no((d) => { d.meshes[0].primitives[0].mode = 1; }, 'This model draws points or lines. Only triangles are taken.');
  for (const nothing of [(d: Doc) => { d.nodes[0] = {}; }, (d: Doc) => { d.scenes[0] = {}; }, (d: Doc) => { delete d.scenes; delete d.scene; }]) no(nothing, 'There is nothing to see in this model.');
  // a picture that is not one, too large, or laid on in many ways
  no((d) => { d.images[0].bufferView = 0; }, 'A picture is a WebP, a PNG, a JPEG or an SVG.');
  no((_d, data) => { data.writeUInt32BE(4000, data.indexOf('IHDR') + 4); }, 'The picture is wider or taller than 2,048 pixels.');
  const ways = (n: number) => (d: Doc): void => { const wraps = [33071, 33648, 10497]; d.samplers = Array.from({ length: n }, (_, i) => ({ wrapS: wraps[i % 3], wrapT: wraps[Math.floor(i / 3) % 3] })); d.textures = d.samplers.map((_: unknown, sampler: number) => ({ source: 0, sampler })); d.materials = d.textures.map((_: unknown, index: number) => ({ emissiveTexture: { index } })); d.meshes[0].primitives = d.materials.map((_: unknown, material: number) => ({ attributes: { POSITION: 0 }, material })); };
  no(ways(6), 'taken');
  no(ways(7), 'This model lays its pictures on in more than 6 ways.');
  no((d) => { d.materials = Array.from({ length: 41 }, () => ({})); d.meshes[0].primitives = d.materials.map((_: unknown, material: number) => ({ attributes: { POSITION: 0 }, material })); }, 'This model is painted in more than 40 ways (materials).');
});

test('no model whose numbers lie', () => {
  const lies: Array<[string, (d: Doc, data: Buffer) => void]> = [
    ['more corners than there are', (d) => { d.accessors[0].count = 4; }], ['a list beyond its block', (d) => { d.accessors[1].byteOffset = 4; }], ['a block beyond the file', (d) => { d.bufferViews[1].byteLength = 1e9; }], ['a file larger than it is', (d) => { d.buffers[0].byteLength += 999; }],
    ['an order that points past the corners', (_d, data) => { data.writeUInt16LE(3, 36); }], ['a corner that is no number', (_d, data) => { data.writeFloatLE(NaN, 0); }], ['a corner without end', (_d, data) => { data.writeFloatLE(Infinity, 4); }], ['a corner beyond all sense', (_d, data) => { data.writeFloatLE(1e38, 4); }], ['less than no corners', (d) => { d.accessors[0].count = -1; }], ['half a corner', (d) => { d.accessors[0].count = 2.5; }],
    ['an unknown kind of number', (d) => { d.accessors[0].componentType = 9999; }], ['corners that are not points', (d) => { d.accessors[0].type = 'SCALAR'; }], ['steps that do not fit', (d) => { d.bufferViews[0].byteStride = 8; }], ['a list that is not there', (d) => { d.meshes[0].primitives[0].indices = 99; }],
    ['a node above itself', (d) => { d.nodes[1].children = [0]; }], ['a node in two places', (d) => { d.nodes = [{ mesh: 0, children: [1, 2] }, { children: [2] }, {}]; }], ['a scene of what is not there', (d) => { d.scenes[0].nodes = [77]; }], ['a scene that is not there', (d) => { d.scene = 12; }], ['a mesh without parts', (d) => { d.meshes[0].primitives = []; }],
    ['the same node 100,000 times', (d) => { d.scenes[0].nodes = Array(100_000).fill(0); }], ['words instead of lists', (d) => { d.nodes = 'many'; }], ['a bone that is not there', (d) => { d.skins[0].joints = [5]; }], ['a bone that nobody sees', (d) => { delete d.nodes[0].children; }], ['a skin that is not there', (d) => { d.nodes[0].skin = 9; }], ['a skin on half of a mesh', (d) => { d.meshes[0].primitives.push({ attributes: { POSITION: 0 } }); }],
    ['a track that is not there', (d) => { d.animations[0].samplers[0].input = 50; }], ['a track of other times', (d) => { d.accessors.push({ ...d.accessors[2], count: 2 }); d.animations[0].samplers[0].input = d.accessors.length - 1; }], ['a material that is not there', (d) => { d.meshes[0].primitives[0].material = 77; }], ['a texture that is not there', (d) => { d.materials[0] = { normalTexture: { index: 55 } }; }], ['a picture that is not there', (d) => { d.textures[0] = { source: 99 }; }], ['a sampler that is not there', (d) => { d.textures[0].sampler = 4; }],
    ['a node 1e300 times as large', (d) => { d.nodes[0].scale = [1e300, 1e300, 1e300]; }], ['a node turned by 9e99', (d) => { d.nodes[1].rotation = [9e99, 0, 0, 0]; }], ['a place in words', (d) => { d.nodes[0].translation = ['a', null, {}]; }], ['half a matrix', (d) => { d.nodes[0].matrix = [1, 2, 3]; }], ['a matrix that bends the room', (d) => { d.nodes[0].matrix = [1, 0, 0, 5, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }],
    ['nodes in nodes, each 1,000 times as large', (d) => { d.nodes.push({}, {}, {}); d.nodes[0] = { scale: [1e3, 1, 1], children: [1] }; for (const i of [1, 2, 3]) d.nodes[i] = { scale: [1e3, 1, 1], children: [i + 1] }; d.nodes[4] = { mesh: 0 }; }], ['a list without data', (d) => { delete d.accessors[0].bufferView; }],
    ['a corner that hangs on bone 1 of 1', (_d, data) => { data.writeUInt8(1, data.indexOf('JOIN') + 4); }],
    ['NaN through "sparse"', (d, data) => { data.writeFloatLE(NaN, 24); d.accessors[0].sparse = { count: 1, indices: { bufferView: 1, componentType: 5121 }, values: { bufferView: 0, byteOffset: 24 } }; d.accessors[0].bufferView = undefined; }],
    ['place 4,000,000,000 of 3 through "sparse"', (d, data) => { data.writeUInt32LE(4_000_000_000, 36); d.accessors[0].sparse = { count: 1, indices: { bufferView: 1, componentType: 5125 }, values: { bufferView: 0 } }; delete d.meshes[0].primitives[0].indices; }],
  ];
  for (const [what, change] of lies) assert.equal(soon(3000, () => wrong(change)), BROKEN, what);
  assert.match(refused(() => modelInfo(glb({ ...JSON.parse('{"asset":{"version":"2.0"}}'), deep: JSON.parse('['.repeat(200) + ']'.repeat(200)) }))), /nothing to see/);
  // not a whole file
  const whole = model(), cut = (at: number, v: number): Buffer => { const b = Buffer.from(whole); b.writeUInt32LE(v, at); return b; };
  for (const b of [whole.subarray(0, 100), whole.subarray(0, 12), Buffer.concat([whole, Buffer.alloc(4)]), cut(4, 1), cut(12, 0xfffffff0), cut(16, 7), Buffer.from('glTF')]) assert.equal(refused(() => modelInfo(b)), 'This is not a whole glTF 2 file (.glb).');
  assert.equal(refused(() => modelInfo(Buffer.from('not a model at all'))), 'This is not a glTF 2 file (.glb).');
  assert.equal(refused(() => modelInfo(glb({ asset: { version: '1.0' } }))), 'This is not a glTF 2 file (.glb).');
  for (const doc of [null, [], 'x', 5]) assert.match(refused(() => modelInfo(glb(doc))), /cannot be read/);
});

test('no model keeps the server busy: everything is counted before a number is read', async () => {
  // one list of three million zeros as the corners of thousands of parts
  const zeros = Buffer.alloc(3_000_000), many = (parts: number): Buffer => model(1, (d) => {
    d.bufferViews.push({ buffer: 0, byteOffset: d.at, byteLength: zeros.length }); delete d.at;
    d.accessors.push({ bufferView: d.bufferViews.length - 1, componentType: 5121, count: zeros.length, type: 'SCALAR' });
    d.meshes[0].primitives = Array.from({ length: parts }, () => ({ attributes: { POSITION: 0 }, indices: d.accessors.length - 1 }));
  }, { more: zeros });
  const files = [24_000, 100, 20].map(many);
  assert.equal(soon(1500, () => refused(() => modelInfo(files[0]))), 'This model is made of 24,000 parts; 100 is the most. Join them before you export it.');
  for (const b of files.slice(1)) assert.match(soon(1500, () => refused(() => modelInfo(b))), /triangles; 60,000 is the most/);
  // lists that are a few letters in the file and gigabytes in a page
  assert.equal(soon(1500, () => wrong((d) => { d.accessors.push({ componentType: 5126, count: 4_000_000_000, type: 'VEC3' }); d.meshes[0].primitives[0].attributes = { POSITION: d.accessors.length - 1 }; })), HEAVY);
  assert.equal(soon(1500, () => wrong((d) => { const n = d.accessors.length; d.accessors.push(...Array.from({ length: 300 }, () => ({ ...d.accessors[0] }))); d.accessors.forEach((a: Doc) => { if (a.type === 'VEC3') a.count = 3; }); d.meshes[0].primitives = Array.from({ length: 100 }, (_, i) => ({ attributes: { POSITION: n + i } })); })), 'taken');
  // movements: ten thousand tracks that share one long list, or 200 with ten thousand each
  const long = (d: Doc): number => { d.bufferViews.push({ buffer: 0, byteOffset: d.at, byteLength: zeros.length }); delete d.at; d.accessors.push({ bufferView: d.bufferViews.length - 1, componentType: 5126, count: 100_000, type: 'SCALAR' }, { bufferView: d.bufferViews.length - 1, componentType: 5126, count: 100_000, type: 'VEC3' }); return d.accessors.length - 2; };
  const tracks = model(1, (d) => { const n = long(d); d.animations = [{ samplers: [{ input: n, output: n + 1 }], channels: Array.from({ length: 10_000 }, (_, i) => ({ sampler: 0, target: { node: i % 100, path: 'translation' } })) }]; d.nodes.push(...Array.from({ length: 98 }, () => ({}))); d.scenes[0].nodes.push(...d.nodes.map((_: unknown, i: number) => i).slice(2)); }, { more: zeros });
  assert.equal(soon(1500, () => refused(() => modelInfo(tracks))), 'The movements of this model are too long.');
  assert.equal(soon(3000, () => wrong((d) => { d.animations = Array.from({ length: 101 }, () => d.animations[0]); })), 'This model has 101 movements; 100 is the most.');
  assert.equal(soon(3000, () => wrong((d) => { d.animations[0].channels = Array.from({ length: 10_001 }, () => d.animations[0].channels[0]); })), 'This model has 10,001 tracks; 10,000 is the most.');
  // a small index that would grow when it is written: each track once, for each node and each way it moves
  const twice = inside(await modelOnly(model(2, (d) => { d.animations[0].channels = Array.from({ length: 9000 }, () => d.animations[0].channels[0]); }))).doc;
  assert.deepEqual([twice.animations[0].channels.length, twice.animations[0].samplers.length], [1, 1]);
  const wide = model(1, (d) => { d.nodes = Array.from({ length: 1000 }, () => ({})); d.nodes[0] = { mesh: 0 }; d.scenes[0].nodes = d.nodes.map((_: unknown, i: number) => i); delete d.skins;
    d.animations = Array.from({ length: 20 }, () => ({ samplers: [{ input: 2, output: 0 }], channels: d.nodes.map((_: unknown, node: number) => ({ sampler: 0, target: { node, path: 'scale' } })) })); });
  await assert.rejects(modelOnly(wide), (e: unknown) => e instanceof FileError && e.message === 'The index of this model is larger than 1 MB.');
  // the same picture under six names is one picture, and pictures in pictures do not make a large file of a small one
  const six = await modelOnly(model(1, (d) => { d.images = Array(6).fill(d.images[0]); d.textures = d.images.map((_: unknown, source: number) => ({ source })); d.materials = d.textures.map((_: unknown, index: number) => ({ emissiveTexture: { index } })); d.meshes[0].primitives = d.materials.map((_: unknown, material: number) => ({ attributes: { POSITION: 0 }, material })); }));
  assert.equal(inside(six).doc.images.length, 1);
});

test('the largest model is read in no time', () => {
  const b = model(60_000);
  assert.ok(b.length < MODEL.bytes);
  assert.equal(soon(1500, () => modelInfo(b)).triangles, 60_000);
});

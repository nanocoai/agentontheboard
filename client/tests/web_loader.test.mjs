// The web build's loader (client/tools/web_loader.mjs): the page holds index.pck once, whatever size the file says it
// has, a piece of sound goes to the worklet without the rest of its buffer, and an export whose index.js has not exactly
// the places to change fails. Runs in Node, no Godot and no build (a stand-in plays Godot):
//   node --test client/tests/web_loader.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { writePck } from '../../server/src/pck.ts';
import { PLACES, packOnce } from '../tools/web_loader.mjs';

// the places as they stand in Godot's index.js, in a loader of our own
const ENGINE = `
const GodotFS={copy_to_fs:function(path,buffer){FS.writeFile(path,new Uint8Array(buffer))}};
function send(port,wbuf,tot_sent){port.postMessage({cmd:"chunk",data:wbuf.subarray(0,tot_sent)})}
function loadFetch(file, tracker, fileSize, raw) {
	return fetch(file).then(function (tr) {
		if (raw) {
			return Promise.resolve(tr);
		}
		return tr.arrayBuffer();
	});
}
`;
const run = (js, fetch, FS) => new Function('fetch', 'FS', `${js}\nreturn { loadFetch, copy: GodotFS.copy_to_fs, send };`)(fetch, FS);
/** An answer whose body comes in these pieces; `how` notes what the loader asked of it. */
const answer = (pieces, how = {}, broken = null) => {
  const r = new Response(new ReadableStream({
    start(c) { for (const p of pieces) c.enqueue(Uint8Array.from(p)); if (broken) c.error(broken); else c.close(); },
  }));
  const whole = r.arrayBuffer.bind(r);
  r.arrayBuffer = () => { how.whole = true; return whole(); };
  return r;
};

test('the download is written into one piece of the size that the page knows', async () => {
  const how = {}, { loadFetch } = run(packOnce(ENGINE), async () => answer([[1, 2, 3], [], [4], [5, 6]], how));
  const all = await loadFetch('index.pck', {}, 6, false);
  assert.ok(all instanceof ArrayBuffer);
  assert.deepEqual([...new Uint8Array(all)], [1, 2, 3, 4, 5, 6]);
  assert.equal(how.whole, undefined, 'no second whole copy is made of the pieces');
});

test('a file of another size than the page knows still loads whole, with nothing added', async () => {
  const load = (pieces, size) => run(packOnce(ENGINE), async () => answer(pieces)).loadFetch('index.pck', {}, size, false);
  const bytes = async (pieces, size) => [...new Uint8Array(await load(pieces, size))];
  assert.deepEqual(await bytes([[1, 2], [3]], 10), [1, 2, 3], 'a smaller one');
  assert.deepEqual(await bytes([[1, 2, 3], [4, 5, 6, 7], [8], [9, 10, 11, 12, 13]], 2), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 'a larger one');
  assert.deepEqual(await bytes([], 4), [], 'an empty one');
});

test('a size that the page does not know, the engine\'s own file and a broken download go as before', async () => {
  const how = {}, unknown = run(packOnce(ENGINE), async () => answer([[1], [2, 3]], how));
  assert.deepEqual([...new Uint8Array(await unknown.loadFetch('x', {}, undefined, false))], [1, 2, 3]);
  assert.equal(how.whole, true);
  const raw = answer([[1]]);
  assert.equal(await run(packOnce(ENGINE), async () => raw).loadFetch('index.wasm', {}, 1, true), raw, 'the answer itself, for the compiler');
  const gone = run(packOnce(ENGINE), async () => answer([[1]], {}, new Error('the line is gone')));
  await assert.rejects(gone.loadFetch('index.pck', {}, 4, false), /the line is gone/);
});

test("the engine's file system takes the download's own bytes", () => {
  const got = [], pack = new ArrayBuffer(8);
  run(packOnce(ENGINE), null, { writeFile: (...a) => got.push(a) }).copy('index.pck', pack);
  assert.equal(got.length, 1);
  const [path, bytes, how] = got[0];
  assert.deepEqual([path, bytes.buffer === pack, bytes.length, how], ['index.pck', true, 8, { canOwn: true }]);
});

test('a piece of sound goes to the worklet as a buffer of its own size, with its samples', () => {
  const posts = [], port = { postMessage: (m) => posts.push(structuredClone(m)) };
  const wbuf = new Float32Array(4096).map((_, i) => i / 8);
  run(packOnce(ENGINE)).send(port, wbuf, 256);
  run(ENGINE).send(port, wbuf, 256);
  const [piece, before] = posts.map((m) => m.data);
  assert.deepEqual([posts[0].cmd, piece.length, piece.buffer.byteLength], ['chunk', 256, 1024], 'only its own 256 samples');
  assert.deepEqual([...piece], [...wbuf.subarray(0, 256)]);
  assert.deepEqual([before.length, before.buffer.byteLength], [256, 16384], "as it was: the whole buffer's 16 KB went with it");
});

test('each place must be there exactly once, and the error names it', () => {
  for (const p of PLACES) {
    const named = new RegExp(p.what.replace(/[()]/g, '\\$&'));
    for (const [n, js] of [[0, ENGINE.replace(p.from, '')], [2, `${ENGINE}\n// ${p.from}`]]) {
      assert.throws(() => packOnce(js), (e) => named.test(e.message) && e.message.includes(`has ${n} of`) && /another version of Godot/.test(e.message));
    }
  }
  assert.throws(() => packOnce(packOnce(ENGINE)), /another version of Godot/, 'nor is a changed file changed again');
});

test('web.mjs changes the export\'s loader, and an export with another loader fails and is removed', (t) => {
  const top = mkdtempSync(join(tmpdir(), 'web-loader-'));
  t.after(() => rmSync(top, { recursive: true, force: true }));
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  for (const f of ['client/tools/web.mjs', 'client/tools/web_holds.mjs', 'client/tools/web_loader.mjs', 'client/tools/web_serve.mjs',
    'client/export_presets.cfg', 'server/src/pck.ts', 'server/src/gdres.ts', 'server/package.json']) {
    mkdirSync(dirname(join(top, f)), { recursive: true });
    cpSync(join(repo, f), join(top, f));
  }
  // the stand-in for Godot writes an export with the loader that ENGINE_JS names
  writeFileSync(join(top, 'pack.pck'), writePck([{ path: 'icudt_godot.dat', data: Buffer.from('break data') }]));
  const godot = join(top, 'godot');
  writeFileSync(godot, `#!/bin/sh\ncd "${top}/client/build/web" && echo page > index.html && cp "$ENGINE_JS" index.js && cp "${top}/pack.pck" index.pck\n`);
  chmodSync(godot, 0o755);
  const exported = (js) => {
    writeFileSync(join(top, 'engine.js'), js);
    const r = spawnSync(process.execPath, [join(top, 'client/tools/web.mjs'), '--no-serve'], { env: { ...process.env, GODOT: godot, ENGINE_JS: join(top, 'engine.js') }, encoding: 'utf8' });
    return { code: r.status, says: r.stdout + r.stderr };
  };
  const good = exported(ENGINE);
  assert.equal(good.code, 0, good.says);
  assert.equal(readFileSync(join(top, 'client/build/web/index.js'), 'utf8'), packOnce(ENGINE));
  const other = exported(ENGINE.replace('return tr.arrayBuffer();', 'return tr.bytes();'));
  assert.equal(other.code, 1, other.says);
  assert.match(other.says, /^web: index\.js has 0 of the download of a file .*another version of Godot.*The build is removed$/m);
  assert.ok(!existsSync(join(top, 'client/build/web')), 'nothing is left to serve');
});

test('web.mjs --school: the Web school preset into build/web-school only, and a build without the classroom fails', (t) => {
  // the local copy's web build with the school (docs/worlds.md, "Worlds that are not finished"): never in build/web,
  // which the
  // worlds' upload takes, and held to its own preset
  const top = mkdtempSync(join(tmpdir(), 'web-school-'));
  t.after(() => rmSync(top, { recursive: true, force: true }));
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  for (const f of ['client/tools/web.mjs', 'client/tools/web_holds.mjs', 'client/tools/web_loader.mjs', 'client/tools/web_serve.mjs',
    'client/export_presets.cfg', 'server/src/pck.ts', 'server/src/gdres.ts', 'server/package.json']) {
    mkdirSync(dirname(join(top, f)), { recursive: true });
    cpSync(join(repo, f), join(top, f));
  }
  // the stand-in for Godot: notes the preset it was asked for, and writes the export where it was asked to
  const godot = join(top, 'godot');
  writeFileSync(godot, `#!/bin/sh\nset -e\necho "$5" > "${top}/preset"\nto="$(dirname "$3/$6")"\nmkdir -p "$to"\ncd "$to"\necho page > index.html\ncp "$ENGINE_JS" index.js\ncp "${top}/pack.pck" index.pck\n`);
  chmodSync(godot, 0o755);
  writeFileSync(join(top, 'engine.js'), ENGINE);
  const exported = (files) => {
    writeFileSync(join(top, 'pack.pck'), writePck(files.map((path) => ({ path, data: Buffer.from(path) }))));
    const r = spawnSync(process.execPath, [join(top, 'client/tools/web.mjs'), '--school', '--no-serve'],
      { env: { ...process.env, GODOT: godot, ENGINE_JS: join(top, 'engine.js') }, encoding: 'utf8' });
    return { code: r.status, says: r.stdout + r.stderr };
  };
  const school = ['icudt_godot.dat', 'packs/school/pack.json', 'packs/classmates/pack.json', 'demo/school.json'];
  const good = exported(school);
  assert.equal(good.code, 0, good.says);
  assert.equal(readFileSync(join(top, 'preset'), 'utf8').trim(), 'Web school');
  assert.ok(existsSync(join(top, 'client/build/web-school/index.pck')) && !existsSync(join(top, 'client/build/web')),
    'the build is in build/web-school, and nothing in build/web');
  assert.match(good.says, /holds nothing the Web school preset leaves out .* and the school/);
  const none = exported(['icudt_godot.dat']);
  assert.equal(none.code, 1, none.says);
  assert.match(none.says, /has no packs\/school\/pack\.json, packs\/classmates\/pack\.json, demo\/school\.json: no school/);
  assert.ok(!existsSync(join(top, 'client/build/web-school')), 'a build without the school is removed');
  const leak = exported([...school, 'packs/private/secret/pack.json']);
  assert.equal(leak.code, 1, leak.says);
  assert.match(leak.says, /held 1 file\(s\) the Web school preset leaves out, e\.g\. packs\/private\/secret\/pack\.json/);
});

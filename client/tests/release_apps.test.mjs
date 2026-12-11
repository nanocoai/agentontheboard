// The apps' release, checked without building the apps: the version a tag gives and where it is written
// (client/tools/release_version.mjs), the release workflow's shape (.github/workflows/release-apps.yml: it runs only
// with PUBLISH_APPS, its actions are pinned, only its last job may write), the file names that the download
// addresses in docs/install-apps.md point at, the signing secrets' names, the Windows installer's link registration
// (the same as the app's own) and its closing of a running app, the disk image script's refusal of half the signing
// secrets and its 3 tries of hdiutil create, the release's own disk image command line run with a stand-in app (on a
// Mac), and its publish step run with a stand-in gh (a new release, a re-run after a stop before publishing, a release
// made by hand).
//   node --test client/tests/release_apps.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PRESET_KEYS, parseTag, setPresetVersions, setProjectVersion } from '../tools/release_version.mjs';

const CLIENT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const ROOT = resolve(CLIENT, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const WORKFLOW = read('.github/workflows/release-apps.yml');
const ASSETS = ['agent-office-macos.dmg', 'agent-office-windows-setup.exe', 'agent-office-windows.zip'];
const SECRETS = ['MACOS_CERTIFICATE_P12_BASE64', 'MACOS_CERTIFICATE_PASSWORD', 'APPLE_API_KEY_P8_BASE64', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER_ID'];
// the public repository's address, as the web site has it: the releases are made there
const REPO = JSON.parse(read('site/site.config.json')).repo;
const LATEST = `${REPO}/releases/latest/download/`;

test('a tag gives the apps their version', () => {
  assert.deepEqual(parseTag('v0.1.0'), { tag: 'v0.1.0', version: '0.1.0', prerelease: false });
  assert.deepEqual(parseTag('v12.0.3'), { tag: 'v12.0.3', version: '12.0.3', prerelease: false });
  assert.deepEqual(parseTag('v0.2.0-beta.1'), { tag: 'v0.2.0-beta.1', version: '0.2.0', prerelease: true });
  assert.deepEqual(parseTag('v1.0.0-rc1'), { tag: 'v1.0.0-rc1', version: '1.0.0', prerelease: true });
  for (const bad of ['', '1.2.3', 'v1.2', 'v1.2.3.4', 'v01.2.3', 'v1.2.3-', 'v1.2.3-$(x)', 'v1.2.3 ', 'v1.2.3\nversion=9',
    'v10000.0.0', 'v1.2.3-' + 'a'.repeat(31), 'refs/tags/v1.2.3', undefined]) {
    assert.throws(() => parseTag(bad), /is not a release tag/, String(bad));
  }
});

test('the version goes into every version field of the presets and the project, and nowhere else', () => {
  const presets = readFileSync(join(CLIENT, 'export_presets.cfg'), 'utf8');
  const next = setPresetVersions(presets, '3.4.5');
  const before = presets.split('\n');
  const after = next.split('\n');
  assert.equal(after.length, before.length);
  const changed = after.filter((l, i) => l !== before[i]);
  const fields = before.filter((l) => PRESET_KEYS.some((k) => l.startsWith(`${k}=`)));
  assert.ok(fields.length >= 6, `the macOS, Windows and iOS presets have version fields (${fields.length})`);
  assert.equal(changed.length, fields.filter((l) => !l.endsWith('="3.4.5"')).length);
  for (const l of changed) assert.match(l, /^application\/(short_version|version|file_version|product_version)="3\.4\.5"$/);
  for (const k of ['application/short_version', 'application/file_version']) assert.ok(next.includes(`${k}="3.4.5"`), k);
  assert.throws(() => setPresetVersions('[preset.0]\nname="x"\n', '1.0.0'), /has no application\/short_version/);
  const project = readFileSync(join(CLIENT, 'project.godot'), 'utf8');
  const p2 = setProjectVersion(project, '3.4.5');
  assert.match(p2, /^config\/version="3\.4\.5"$/m);
  assert.equal(p2.split('\n').filter((l, i) => l !== project.split('\n')[i]).length, 1);
  assert.throws(() => setProjectVersion('[application]\n', '1.0.0'), /no config\/version/);
});

/** The workflow's jobs: { name: text of its block }. */
function jobs(text) {
  const lines = text.split('\n');
  const start = lines.indexOf('jobs:');
  assert.ok(start > 0, 'the workflow has jobs');
  const out = {};
  let name = null;
  for (const l of lines.slice(start + 1)) {
    const m = /^ {2}([a-z][\w-]*):\s*$/.exec(l);
    if (m) { name = m[1]; out[name] = ''; continue; }
    if (name) out[name] += l + '\n';
  }
  return out;
}

test('the release workflow runs for version tags only, and only with PUBLISH_APPS', () => {
  assert.match(WORKFLOW, /^on:\n {2}push:\n {4}tags: \["v\*"\]\n\n/m);
  assert.doesNotMatch(WORKFLOW, /branches:|pull_request|workflow_run|schedule:/);
  const all = jobs(WORKFLOW);
  assert.deepEqual(Object.keys(all), ['macos', 'windows', 'publish']);
  for (const [name, body] of Object.entries(all)) {
    assert.match(body, /^ {4}if: vars\.PUBLISH_APPS == 'true'$/m, `${name} checks PUBLISH_APPS`);
  }
});

test('the release workflow pins its actions to commits, reads by default and writes only to publish', () => {
  const uses = [...WORKFLOW.matchAll(/^\s*(?:- )?uses: (.+)$/gm)].map((m) => m[1]);
  assert.ok(uses.length >= 6, `it uses actions (${uses.length})`);
  for (const u of uses) assert.match(u, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, u);
  assert.match(WORKFLOW, /^permissions:\n {2}contents: read\n/m);
  const all = jobs(WORKFLOW);
  for (const [name, body] of Object.entries(all)) {
    if (name === 'publish') assert.match(body, /^ {4}permissions:\n {6}contents: write$/m);
    else assert.doesNotMatch(body, /permissions:|: write/, `${name} writes nothing`);
  }
  assert.doesNotMatch(WORKFLOW, /actions\/cache|\$\{\{ *(github\.event|inputs)\./, 'no caches; no event text in scripts');
  // values reach the scripts through env, never as ${{ }} inside a script's text
  let indent = -1;
  for (const l of WORKFLOW.split('\n')) {
    const lead = l.length - l.trimStart().length;
    if (indent >= 0 && l.trim() && lead <= indent) indent = -1;
    const m = /^(\s*)(?:- )?run: (.*)$/.exec(l);
    if (m) {
      assert.ok(!m[2].includes('${{'), `an expression inside a script: ${l}`);
      if (m[2].trim() === '|') indent = m[1].length;
      continue;
    }
    if (indent >= 0) assert.ok(!l.includes('${{'), `an expression inside a script: ${l}`);
  }
});

test('the release files keep their names, so the download addresses stay the same', () => {
  assert.match(REPO, /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/, 'site.config.json has the repository');
  const publish = jobs(WORKFLOW).publish;
  for (const a of [...ASSETS, 'SHA256SUMS.txt']) assert.ok(publish.includes(a), `publish attaches ${a}`);
  const docs = read('docs/install-apps.md');
  for (const a of ASSETS) assert.ok(docs.includes(LATEST + a), `docs/install-apps.md links ${LATEST + a}`);
  assert.ok(read('client/tools/windows/agent-office.iss').includes('OutputBaseFilename=agent-office-windows-setup'));
  assert.ok(read('client/tools/package_mac.sh').includes('out="build/macos/agent-office-macos.dmg"'));
});

test('the signing secrets have the names the script reads and the docs list', () => {
  const used = [...new Set([...WORKFLOW.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual(used, [...SECRETS].sort());
  const script = read('client/tools/package_mac.sh');
  const readme = read('client/README.md');
  for (const s of SECRETS) {
    assert.ok(script.includes(s), `package_mac.sh reads ${s}`);
    assert.ok(readme.includes(s), `client/README.md lists ${s}`);
  }
  assert.ok(readme.includes('PUBLISH_APPS'), 'client/README.md names PUBLISH_APPS');
});

test('the installer registers agentoffice: links as the app does', () => {
  const iss = read('client/tools/windows/agent-office.iss');
  const scheme = read('client/app/net/link_scheme.gd');
  const invite = read('client/app/net/invite_link.gd');
  assert.match(scheme, /return "\\"%s\\" -- \\"%s%%1\\"" % \[exe, InviteLink\.URI_ARG\]/, 'the app: "<exe>" -- "<URI_ARG>%1"');
  const uriArg = /const URI_ARG := "([^"]+)"/.exec(invite)?.[1];
  assert.equal(uriArg, '--uri=');
  assert.equal(/const SCHEME := "([^"]+)"/.exec(invite)?.[1], 'agentoffice');
  assert.match(iss, /^#define Scheme "agentoffice"$/m);
  assert.ok(iss.includes(`ValueData: """{app}\\{#AppExe}"" -- ""${uriArg}%1"""`), 'the installer: the same command');
  assert.ok(iss.includes('ValueData: "URL:{#AppName}"') && scheme.includes('const NAME := "URL:Agent Office"'));
  assert.match(iss, /^PrivilegesRequired=lowest$/m, 'for this person, no administrator');
  assert.match(iss, /^AppId=\{\{9281528F-67D1-45F5-9CBD-C39E186D8449\}$/m, 'the app id never changes');
});

test('the disk image script refuses half the signing secrets, and names only what is missing', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ao-pack-test-'));
  try {
    const app = join(dir, 'Agent Office.app');
    mkdirSync(join(app, 'Contents', 'MacOS'), { recursive: true });
    const script = join(CLIENT, 'tools', 'package_mac.sh');
    assert.equal(spawnSync('bash', ['-n', script]).status, 0, 'its syntax');
    const run = (env) => spawnSync('bash', [script, '--app', app, '--out', join(dir, 'x.dmg')],
      { env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, ...env }, encoding: 'utf8' });
    const half = run({ MACOS_CERTIFICATE_P12_BASE64: 'c2VjcmV0LXAxMg==', MACOS_CERTIFICATE_PASSWORD: 'hunter2-not-real' });
    assert.equal(half.status, 1, half.stderr);
    assert.match(half.stderr, /not these: APPLE_API_KEY_P8_BASE64 APPLE_API_KEY_ID APPLE_API_ISSUER_ID\. Set all five or none\./);
    assert.doesNotMatch(half.stdout + half.stderr, /c2VjcmV0|hunter2/, 'no secret in its output');
    const noPassword = run({ MACOS_CERTIFICATE_P12_BASE64: 'c2VjcmV0LXAxMg==', MACOS_NOTARIZE: '0' });
    assert.equal(noPassword.status, 1);
    assert.match(noPassword.stderr, /MACOS_CERTIFICATE_PASSWORD is not set/);
    const noApp = spawnSync('bash', [script, '--app', join(dir, 'none.app')], { encoding: 'utf8' });
    assert.equal(noApp.status, 1);
    assert.match(noApp.stderr, /no app at .*none\.app \(export it first\)/);
    assert.equal(spawnSync('bash', [script, '--what']).status, 2, 'an unknown option');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Stand-ins for the tools the disk image script runs (each named by $0), so it runs on any computer: hdiutil's create
// fails as many times as $FAILS says, with a line on its error output as hdiutil writes one (nothing with -quiet, as
// hdiutil), then makes the image; its attach fills the mount point as the image would; sleep notes how long it was
// asked to wait, and returns at once.
const PACK_TOOLS = String.raw`#!/bin/bash
case "$(basename "$0")" in
  ditto) cp -R "$1" "$2" ;;
  sleep) echo "$1" >> "$STATE/sleeps" ;;
  hdiutil)
    case "$1" in
      create)
        n=$(( $(cat "$STATE/creates" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$STATE/creates"
        for a; do [ "$a" = -quiet ] && exec >/dev/null 2>&1; case "$a" in *.dmg) out="$a" ;; esac; done
        if [ "$n" -le "$FAILS" ]; then echo "hdiutil: create failed - Resource busy ($n)" >&2; exit 1; fi
        echo image > "$out" ;;
      attach)
        while [ $# -gt 1 ]; do [ "$1" = -mountpoint ] && m="$2"; shift; done
        mkdir -p "$m/Agent Office.app/Contents/MacOS" && ln -s /Applications "$m/Applications" ;;
    esac ;;
esac
`;

// hdiutil create fails now and then on a CI Mac: the script gives it 3 tries, 5 and then 10 s apart, and shows what
// hdiutil wrote to its error output each time a try failed.
test('the disk image script tries hdiutil create 3 times, and shows what it said', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ao-pack-tries-'));
  try {
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    for (const tool of ['hdiutil', 'ditto', 'codesign', 'shasum', 'sleep']) writeFileSync(join(bin, tool), PACK_TOOLS, { mode: 0o755 });
    const app = join(dir, 'Agent Office.app');
    mkdirSync(join(app, 'Contents', 'MacOS'), { recursive: true });
    const run = (fails) => {
      const state = mkdtempSync(join(dir, 'run-'));
      const r = spawnSync('bash', [join(CLIENT, 'tools', 'package_mac.sh'), '--app', app, '--out', join(state, 'x.dmg')], {
        env: { PATH: `${bin}:${process.env.PATH}`, HOME: dir, TMPDIR: dir, STATE: state, FAILS: String(fails) },
        encoding: 'utf8',
      });
      const noted = (f) => (existsSync(join(state, f)) ? readFileSync(join(state, f), 'utf8').trim().split('\n') : []);
      return { ...r, tries: Number(noted('creates')[0] ?? 0), waits: noted('sleeps'), image: existsSync(join(state, 'x.dmg')) };
    };
    const first = run(0);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual([first.tries, first.waits, first.image], [1, [], true]);
    assert.doesNotMatch(first.stderr, /hdiutil create failed/);
    const third = run(2);
    assert.equal(third.status, 0, third.stderr);
    assert.deepEqual([third.tries, third.waits, third.image], [3, ['5', '10'], true]);
    assert.match(third.stderr, /hdiutil create failed \(try 1 of 3\), and said:\n {2}hdiutil: create failed - Resource busy \(1\)\n/);
    assert.match(third.stderr, /\(try 2 of 3: hdiutil: create failed - Resource busy \(2\)\); trying again in 10 s/);
    const none = run(3);
    assert.equal(none.status, 1, none.stderr);
    assert.deepEqual([none.tries, none.waits, none.image], [3, ['5', '10'], false]);
    assert.match(none.stderr, /\(try 3 of 3\), and said:\n {2}hdiutil: create failed - Resource busy \(3\)\n/);
    assert.match(none.stderr, /no disk image after 3 tries of hdiutil create \(above: what it said\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The script of the release step named `name` (its `run: |` block, without its indent). */
function stepScript(name) {
  const lines = WORKFLOW.split('\n');
  const at = lines.findIndex((l) => l.trim() === `- name: ${name}`);
  assert.ok(at >= 0, `the release has a step "${name}"`);
  const lead = (l) => l.length - l.trimStart().length;
  let run = -1;
  for (let i = at + 1; i < lines.length && (!lines[i].trim() || lead(lines[i]) > lead(lines[at])); i++) {
    if (/^\s*run: \|\s*$/.test(lines[i])) { run = i; break; }
  }
  assert.ok(run > 0, `the step "${name}" runs a script`);
  const body = [];
  for (let i = run + 1; i < lines.length && (!lines[i].trim() || lead(lines[i]) > lead(lines[run])); i++) body.push(lines[i]);
  const cut = Math.min(...body.filter((l) => l.trim()).map(lead));
  return body.map((l) => l.slice(cut)).join('\n').trimEnd() + '\n';
}

const STUB_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Agent Office</string>
<key>CFBundleIdentifier</key><string>example.agent-office.test</string>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>
`;

// The release runs the disk image script from the repository's root with its own --out, and its next steps read the
// image there. Its own command line, run from a copy of that root with a stand-in app (signed ad hoc, as Godot's
// export signs the app), puts the image where they read it.
test('the release makes the disk image where its next steps read it (its own command line, from the root)',
  { skip: process.platform !== 'darwin' && 'macOS only: hdiutil and codesign' }, () => {
    const line = stepScript('The Mac disk image').split('\n').find((l) => l.includes('package_mac.sh'));
    assert.ok(line, 'the step runs package_mac.sh');
    const root = mkdtempSync(join(tmpdir(), 'ao-release-mac-'));
    try {
      const script = join(root, 'client', 'tools', 'package_mac.sh');
      mkdirSync(join(root, 'client', 'tools'), { recursive: true });
      copyFileSync(join(CLIENT, 'tools', 'package_mac.sh'), script);
      chmodSync(script, 0o755);
      const app = join(root, 'client', 'build', 'macos', 'Agent Office.app');
      mkdirSync(join(app, 'Contents', 'MacOS'), { recursive: true });
      writeFileSync(join(app, 'Contents', 'MacOS', 'Agent Office'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
      writeFileSync(join(app, 'Contents', 'Info.plist'), STUB_PLIST);
      const sign = spawnSync('codesign', ['--force', '--sign', '-', app], { encoding: 'utf8' });
      assert.equal(sign.status, 0, sign.stderr);
      const r = spawnSync('bash', ['-euo', 'pipefail', '-c', line],
        { cwd: root, env: { PATH: process.env.PATH, HOME: root, TMPDIR: root }, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const reads = [...new Set(jobs(WORKFLOW).macos.match(/[\w./-]*agent-office-macos\.dmg/g))];
      assert.deepEqual(reads, ['client/build/macos/agent-office-macos.dmg'], 'the steps read one path');
      assert.ok(existsSync(join(root, reads[0])), `the image is at ${reads[0]}`);
      assert.ok(!existsSync(join(root, 'client', 'client')), 'and not under client/client');
      // --app is read from where the script starts too
      const again = spawnSync('bash', [script, '--app', 'client/build/macos/Agent Office.app', '--out', 'again.dmg'],
        { cwd: root, env: { PATH: process.env.PATH, HOME: root, TMPDIR: root }, encoding: 'utf8' });
      assert.equal(again.status, 0, again.stdout + again.stderr);
      assert.ok(existsSync(join(root, 'again.dmg')));
      assert.equal(spawnSync('bash', [script, '--out'], { cwd: root }).status, 2, '--out with no path');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

// gh's release commands as the publish step uses them, on a release kept in $FAKE_GH_STATE (JSON); each call is
// added to its "calls". failEdit makes `release edit` fail (a run that stops before it publishes).
const FAKE_GH = String.raw`#!/usr/bin/env node
const fs = require('node:fs');
const file = process.env.FAKE_GH_STATE;
const s = JSON.parse(fs.readFileSync(file, 'utf8'));
const a = process.argv.slice(2);
s.calls.push(a.join(' '));
const done = (code, err) => { fs.writeFileSync(file, JSON.stringify(s)); if (err) process.stderr.write(err + '\n'); process.exit(code); };
const VALUED = ['--title', '--notes-file', '--json', '--jq', '--notes'];
const flags = {}; const args = [];
for (let i = 3; i < a.length; i++) {
  const m = /^(--[\w-]+)(?:=(.*))?$/.exec(a[i]);
  if (!m) args.push(a[i]);
  else if (m[2] !== undefined) flags[m[1]] = m[2];
  else if (VALUED.includes(m[1])) flags[m[1]] = a[++i];
  else flags[m[1]] = 'true';
}
if (a[0] !== 'release' || a[2] !== s.tag) done(1, 'release not found');
const r = s.release;
const attach = (files) => { for (const f of files) { const n = f.split('/').pop(); if (!r.assets.includes(n)) r.assets.push(n); } };
switch (a[1]) {
  case 'view':
    if (!r) done(1, 'release not found');
    if (flags['--json'] === 'isDraft' && flags['--jq'] === '.isDraft') process.stdout.write(r.draft + '\n');
    else if (flags['--json'] === 'assets' && flags['--jq'] === '.assets[].name') process.stdout.write(r.assets.map((n) => n + '\n').join(''));
    else if (!('--json' in flags)) process.stdout.write('title:\t' + r.title + '\ndraft:\t' + r.draft + '\n');
    else done(1, 'unknown view: ' + a.join(' '));
    break;
  case 'create':
    if (r) done(1, 'a release with the same tag name already exists: ' + s.tag);
    s.release = { draft: flags['--draft'] === 'true', prerelease: flags['--prerelease'] === 'true', latest: false,
      title: flags['--title'], assets: [] };
    s.release.assets = args.map((f) => f.split('/').pop());
    break;
  case 'upload':
    if (!r) done(1, 'release not found');
    if (flags['--clobber'] !== 'true') done(1, 'asset under the same name already exists');
    attach(args);
    break;
  case 'edit':
    if (!r) done(1, 'release not found');
    if (s.failEdit) done(1, 'HTTP 502: Server Error');
    if ('--draft' in flags) r.draft = flags['--draft'] === 'true';
    if ('--prerelease' in flags) r.prerelease = flags['--prerelease'] === 'true';
    if (flags['--latest'] === 'true') { if (r.prerelease) done(1, 'a pre-release cannot be the latest'); r.latest = true; }
    break;
  default:
    done(1, 'unknown command: ' + a.join(' '));
}
done(0);
`;

// The publish step, run with a stand-in gh: a new release is made as a draft, gets its files and is published; a
// re-run after a run that stopped before publishing finds that draft, gives it the files and publishes it; a
// release made by hand gets the files and keeps its state. The step never ends with a draft.
test('the publish step publishes the release, and a re-run finishes a draft', { skip: process.platform === 'win32' }, () => {
  const script = stepScript('Attach the apps to the release');
  const FILES = [...ASSETS, 'SHA256SUMS.txt'];
  const root = mkdtempSync(join(tmpdir(), 'ao-release-publish-'));
  try {
    const bin = join(root, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), FAKE_GH, { mode: 0o755 });
    if (spawnSync('sh', ['-c', 'command -v sha256sum']).status !== 0) {
      writeFileSync(join(bin, 'sha256sum'), '#!/bin/sh\nexec shasum -a 256 "$@"\n', { mode: 0o755 });
    }
    mkdirSync(join(root, 'dist'));
    for (const a of ASSETS) writeFileSync(join(root, 'dist', a), `the file ${a}\n`);
    writeFileSync(join(root, 'step.sh'), script);
    const statePath = join(root, 'state.json');
    const run = (state, prerelease = false) => {
      writeFileSync(statePath, JSON.stringify({ tag: 'v1.2.3', calls: [], ...state }));
      const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', join(root, 'step.sh')], {
        cwd: root, encoding: 'utf8',
        env: { PATH: `${bin}:${process.env.PATH}`, HOME: root, FAKE_GH_STATE: statePath, TAG: 'v1.2.3', VERSION: '1.2.3',
          PRERELEASE: String(prerelease), SIGNED: 'false', GUIDE: 'https://example.com/guide', GH_TOKEN: 'x', GH_REPO: 'o/r' },
      });
      return { ...r, state: JSON.parse(readFileSync(statePath, 'utf8')) };
    };
    const published = (r, latest) => {
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.equal(r.state.release.draft, false, 'published');
      assert.equal(r.state.release.latest, latest, latest ? 'the latest release' : 'not marked latest');
      for (const f of FILES) assert.ok(r.state.release.assets.includes(f), `with ${f}`);
    };

    const fresh = run({ release: null });
    published(fresh, true);
    assert.ok(fresh.state.calls.some((c) => c.startsWith('release create v1.2.3 --draft --verify-tag')), 'made as a draft first');

    const stopped = run({ release: null, failEdit: true });
    assert.notEqual(stopped.status, 0, 'a run whose publishing fails, fails');
    assert.equal(stopped.state.release.draft, true);
    const rerun = run({ release: stopped.state.release });
    published(rerun, true);
    assert.ok(rerun.state.calls.some((c) => c.startsWith('release upload v1.2.3') && c.endsWith('--clobber')), 'the re-run attached the files again');
    assert.ok(!rerun.state.calls.some((c) => c.startsWith('release create')), 'and made no second release');

    const halfway = run({ release: { draft: true, prerelease: false, latest: false, title: 'Agent Office 1.2.3', assets: ['agent-office-macos.dmg'] } });
    published(halfway, true);

    const byHand = run({ release: { draft: false, prerelease: false, latest: false, title: 'Written by hand', assets: [] } });
    assert.equal(byHand.status, 0, byHand.stdout + byHand.stderr);
    assert.ok(!byHand.state.calls.some((c) => c.startsWith('release edit')), 'a published release keeps its state');
    assert.equal(byHand.state.release.title, 'Written by hand');
    for (const f of FILES) assert.ok(byHand.state.release.assets.includes(f), `with ${f}`);

    const pre = run({ release: null }, true);
    published(pre, false);
    assert.equal(pre.state.release.prerelease, true, 'a pre-release tag gives a pre-release');
    const preRerun = run({ release: { draft: true, prerelease: false, latest: false, title: 'x', assets: [] } }, true);
    published(preRerun, false);
    assert.equal(preRerun.state.release.prerelease, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the Windows uninstaller ends the running app first, so none of its files stay', () => {
  const iss = read('client/tools/windows/agent-office.iss');
  assert.match(iss, /^CloseApplications=yes$/m, 'Setup closes a running app before it replaces its files');
  assert.match(iss, /^procedure CurUninstallStepChanged\(CurUninstallStep: TUninstallStep\);\nbegin\n {2}if CurUninstallStep = usUninstall then\n {4}StopApp\(\);\nend;$/m,
    'the uninstaller stops the app before it removes the files');
  assert.ok(iss.includes("WHERE Name = ''{#AppExe}''") && iss.includes("ExpandConstant('{app}\\{#AppExe}')"),
    'only the copies started from this install');
  const check = read('client/tools/windows/check_installer.ps1');
  assert.ok(check.includes('the uninstaller did not end the running app'), 'check_installer.ps1 uninstalls while the app runs');
});

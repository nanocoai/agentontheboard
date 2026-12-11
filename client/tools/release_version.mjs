#!/usr/bin/env node
// The apps' version for a release, read from its tag: vX.Y.Z gives X.Y.Z, and vX.Y.Z-<label> (a pre-release, such
// as v0.2.0-beta.1) gives X.Y.Z too, since macOS and Windows take only numbers in an app's version. With --apply it
// writes that version into the project (config/version in client/project.godot, which the app's About shows) and
// into the export presets (the macOS, iOS and Windows version fields in client/export_presets.cfg), as the release
// workflow (.github/workflows/release-apps.yml) does before it exports. It prints KEY=value lines for
// $GITHUB_OUTPUT: version, prerelease (true or false) and tag.
//   node client/tools/release_version.mjs <tag> [--apply]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLIENT = resolve(fileURLToPath(new URL('..', import.meta.url)));

/** The keys in export_presets.cfg that hold an app's version (macOS and iOS: short_version and version; Windows:
 * file_version and product_version). */
export const PRESET_KEYS = ['application/short_version', 'application/version', 'application/file_version', 'application/product_version'];

/** A release tag's version: { tag, version, prerelease }. Throws an Error that says what is wrong. Each number has at
 * most 4 digits (Windows keeps each part of a version in 16 bits). */
export function parseTag(tag) {
  const m = /^v(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})(?:-([0-9A-Za-z][0-9A-Za-z.-]{0,29}))?$/.exec(String(tag ?? ''));
  if (!m) throw new Error(`"${tag}" is not a release tag: use vX.Y.Z, or vX.Y.Z-<label> for a pre-release (v0.2.0, v0.2.0-beta.1)`);
  return { tag: m[0], version: `${m[1]}.${m[2]}.${m[3]}`, prerelease: m[4] !== undefined };
}

/** export_presets.cfg's text with every version field set to `version`; throws when a key is missing. */
export function setPresetVersions(text, version) {
  let out = text;
  for (const key of PRESET_KEYS) {
    const re = new RegExp(`^${key.replace('/', '\\/')}="[^"\\n]*"$`, 'gm');
    if (!re.test(out)) throw new Error(`export_presets.cfg has no ${key}`);
    out = out.replace(re, `${key}="${version}"`);
  }
  return out;
}

/** project.godot's text with config/version set to `version`; throws when it has none. */
export function setProjectVersion(text, version) {
  const re = /^config\/version="[^"\n]*"$/m;
  if (!re.test(text)) throw new Error('project.godot has no config/version');
  return text.replace(re, `config/version="${version}"`);
}

function main(argv) {
  const tag = argv.find((a) => !a.startsWith('--'));
  let v;
  try {
    v = parseTag(tag);
  } catch (e) {
    console.error(`release_version: ${e.message}`);
    process.exit(2);
  }
  if (argv.includes('--apply')) {
    const presets = resolve(CLIENT, 'export_presets.cfg');
    const project = resolve(CLIENT, 'project.godot');
    writeFileSync(presets, setPresetVersions(readFileSync(presets, 'utf8'), v.version));
    writeFileSync(project, setProjectVersion(readFileSync(project, 'utf8'), v.version));
    console.error(`release_version: the project and the export presets now say ${v.version}`);
  }
  console.log(`version=${v.version}\nprerelease=${v.prerelease}\ntag=${v.tag}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));

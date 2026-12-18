// The layout a world draws (spec/docs/model.md, Worlds): in a sport world, office.yaml's office layout gives way to the
// theme's own (the setup wizard writes the studio into every office.yaml); an office keeps its layout; a layout that
// names the world stays, and so does one the server cannot read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import YAML from 'yaml';
import { loadConfig } from '../src/config.ts';
import { officeDoc } from '../src/setup.ts';
import { snapshot } from '../src/feed.ts';
import { testOffice } from './helpers.ts';

/** office.yaml as the setup wizard writes it. */
function wizardDoc(): Record<string, any> {
  const st = {
    v: 1 as const, code: 'X', csrf_key: 'k', sessions: [],
    office: { name: 'Harbor Lab', timezone: 'UTC', days: ['sat'], start: '09:00', end: '12:00' },
    github: { account: 'harbor', account_type: 'org' as const }, people: [],
  };
  return officeDoc(st, { login: 'Mia', id: 1, name: null, avatar_url: null }, 'https://office.example.test', { api: 'https://api.github.com', hooks: false, webhookSecret: false }) as Record<string, any>;
}
/** The layout after loading `doc` as office.yaml, with pack folders beside it (packs/<id>/pack.json). */
function layoutOf(doc: Record<string, any>, packs: Record<string, unknown> = {}): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'office-layout-'));
  for (const [id, manifest] of Object.entries(packs)) {
    mkdirSync(join(dir, 'packs', id), { recursive: true });
    writeFileSync(join(dir, 'packs', id, 'pack.json'), typeof manifest === 'string' ? manifest : JSON.stringify(manifest));
  }
  writeFileSync(join(dir, 'office.yaml'), YAML.stringify(doc));
  return loadConfig(join(dir, 'office.yaml')).office.layout;
}
const withOffice = (doc: Record<string, any>, office: Record<string, unknown>): Record<string, any> => ({ ...doc, office: { ...doc.office, ...office } });

test('the setup wizard\'s office.yaml with a sport theme: the theme\'s own layout, not the office\'s studio', () => {
  const doc = wizardDoc();
  assert.deepEqual(doc.office.layout, { ref: 'default:studio', floors: ['ground'] }, 'the wizard writes the studio, ground floor');
  assert.deepEqual(layoutOf(withOffice(doc, { theme: 'soccer' })), { ref: 'default:soccer_stadium' });
  assert.deepEqual(layoutOf(withOffice(doc, { theme: 'padel' })), { ref: 'default:padel_club' });
  assert.deepEqual(layoutOf(withOffice(doc, { theme: { kind: 'soccer', sign_text: 'Harbor FC' } })), { ref: 'default:soccer_stadium' }, 'the object form too');
  // another theme's ground names another world
  assert.deepEqual(layoutOf(withOffice(doc, { theme: 'soccer', layout: { ref: 'default:padel_club' } })), { ref: 'default:soccer_stadium' });
  // and the feed sends it
  const { office } = testOffice({ office: { theme: 'soccer' } });
  const feed = snapshot({ office, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: office.now() }) as any;
  assert.deepEqual(feed.office.layout, { ref: 'default:soccer_stadium' }, 'the test office names the studio: the soccer world sends its own ground');
});

test('an office keeps the layout office.yaml names', () => {
  const doc = wizardDoc();
  assert.deepEqual(layoutOf(doc), { ref: 'default:studio', floors: ['ground'] }, 'the wizard\'s office, exactly');
  assert.deepEqual(layoutOf(withOffice(doc, { theme: 'office' })), { ref: 'default:studio', floors: ['ground'] });
  assert.deepEqual(layoutOf(withOffice(doc, { theme: { sign_text: 'Harbor Lab' } })), { ref: 'default:studio', floors: ['ground'] }, 'the look alone is an office');
  // a sport layout in an office stays too: the apps draw the world the layout names
  assert.deepEqual(layoutOf(withOffice(doc, { layout: { ref: 'soccer:soccer_stadium' } })), { ref: 'soccer:soccer_stadium' });
});

test('a sport world keeps a custom layout that names it, or one the server cannot read; an office layout gives way', () => {
  const club = {
    spec: 'agent-office-pack/0.1', id: 'club', name: 'Club', version: '1.0.0',
    layouts: [
      { id: 'pitch', world: 'Soccer', floors: [{ id: 'ground', scene: 'pitch.tscn' }] },
      { id: 'lobby', floors: [{ id: 'ground', scene: 'lobby.tscn' }] },
      { id: 'court', world: 'padel', floors: [{ id: 'ground', scene: 'court.tscn' }] },
    ],
  };
  const packs = [{ id: 'club', version: '1.0.0', dir: 'packs/club' }, { id: 'broken', version: '1.0.0', dir: 'packs/broken' }, { id: 'hats', version: '1.0.0', file: 'hats.pck' }];
  const doc = (theme: string, layout: Record<string, unknown>): Record<string, any> => withOffice(wizardDoc(), { theme, layout, packs });
  const files = { club, broken: '{ not json' };
  assert.deepEqual(layoutOf(doc('soccer', { ref: 'club:pitch', floors: ['ground'] }), files), { ref: 'club:pitch', floors: ['ground'] }, 'it names this world');
  assert.deepEqual(layoutOf(doc('padel', { ref: 'club:court' }), files), { ref: 'club:court' });
  assert.deepEqual(layoutOf(doc('soccer', { ref: 'club:lobby', floors: ['ground'] }), files), { ref: 'default:soccer_stadium' }, 'it names no world');
  assert.deepEqual(layoutOf(doc('soccer', { ref: 'club:court' }), files), { ref: 'default:soccer_stadium' }, 'it names another world');
  // the server cannot tell: a pack in the apps, an archive, a broken pack.json, a layout the pack does not have
  for (const ref of ['soccer:soccer_stadium', 'hats:hall', 'broken:pitch', 'club:no_such_layout']) {
    assert.deepEqual(layoutOf(doc('soccer', { ref }), files), { ref }, ref);
  }
});

test('Skyline keeps the Studio floor and seat contract on previous app versions', () => {
  const { office } = testOffice({ office: { theme: 'office', layout: { ref: 'default:skyline', floors: ['ground'] } } });
  const feed = snapshot({ office, viewer: { person: 'alice', member: true, admin: true }, base: 'http://localhost', now: office.now() }) as any;
  assert.deepEqual(feed.office.layout, { ref: 'default:studio', preferred_ref: 'default:skyline', floors: ['ground'] });
  assert.equal(office.cfg.office.layout.ref, 'default:skyline');
});

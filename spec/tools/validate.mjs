// Validates every example in v0/examples against its schema, plus any files given on the command line.
//   node tools/validate.mjs [file.json ...]   (a file's schema is picked from its "spec" field or its name)
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const schemas = {};
for (const f of readdirSync(join(root, 'v0')).filter((f) => f.endsWith('.schema.json'))) {
  const s = JSON.parse(readFileSync(join(root, 'v0', f), 'utf8'));
  ajv.addSchema(s);
  schemas[f.replace('.schema.json', '')] = s.$id;
}
const pick = (file, doc) => {
  const name = basename(file);
  if (doc && doc.spec === 'agent-office-pack/0.1') return 'pack';
  for (const k of ['discovery', 'actions', 'live', 'pack', 'feed', 'board', 'activity', 'league']) if (name.startsWith(k)) return k;
  if (name === 'pack.json') return 'pack';
  return 'feed';
};
const files = process.argv.slice(2).length ? process.argv.slice(2)
  : readdirSync(join(root, 'v0', 'examples')).filter((f) => f.endsWith('.json')).map((f) => join(root, 'v0', 'examples', f));
let bad = 0;
for (const file of files) {
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const kind = pick(file, doc), validate = ajv.getSchema(schemas[kind]);
  const docs = Array.isArray(doc) && kind !== 'feed' ? doc : [doc];
  for (const [i, d] of docs.entries()) {
    if (validate(d)) continue;
    bad++;
    console.error(`✗ ${basename(file)}${docs.length > 1 ? `[${i}]` : ''} (${kind}):`);
    for (const e of validate.errors.slice(0, 12)) console.error(`   ${e.instancePath || '/'} ${e.message} ${e.params ? JSON.stringify(e.params) : ''}`);
  }
  if (!bad) console.log(`✓ ${basename(file)} (${kind}${docs.length > 1 ? `, ${docs.length} messages` : ''})`);
}
process.exit(bad ? 1 : 0);

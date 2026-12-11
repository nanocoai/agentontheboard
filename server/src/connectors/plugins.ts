// Connector plugins: each folder under src/connectors/ with an index.ts is a connector that registers its type when
// it loads (registerConnector in types.ts). The server loads them all at start, in name order, so adding a connector
// means adding a folder: its code, tests (*.test.ts), fixtures and README stay together. A runtime without files (a
// hosted world, whose code is one bundle) has no such folder: it loads no plugins, and its config names no source that
// needs one (a source of an unknown type is not started: office.ts).
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The plugins' folders in name order; none where this module is not a file in a folder that can be read. */
function pluginFolders(): { here: string; names: string[] } {
  let here: string;
  try { here = dirname(fileURLToPath(import.meta.url)); } catch { return { here: '', names: [] }; }
  try { return { here, names: readdirSync(here, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort() }; } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'EPERM' || code === 'ENOTDIR') return { here, names: [] };
    throw e;
  }
}
const { here, names } = pluginFolders();
for (const name of names) {
  const entry = join(here, name, 'index.ts');
  if (existsSync(entry)) await import(pathToFileURL(entry).href);
}

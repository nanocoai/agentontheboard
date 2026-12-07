// Connector plugins: each folder under src/connectors/ with an index.ts is a connector that registers its type when
// it loads (registerConnector in types.ts). The server loads them all at start, in name order, so adding a connector
// means adding a folder: its code, tests (*.test.ts), fixtures and README stay together.
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const folders = readdirSync(here, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
for (const name of folders) {
  const entry = join(here, name, 'index.ts');
  if (existsSync(entry)) await import(pathToFileURL(entry).href);
}

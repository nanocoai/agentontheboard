// The worker thread of photo-work.ts: reads one proof photo (image.ts) and posts each result as soon as it has it,
// what the photo is, its copy without metadata, then its perceptual hash, so a hash that runs out of time keeps the
// rest. A file this server cannot read posts why ({ invalid }).
import { parentPort, workerData } from 'node:worker_threads';
import { PhotoError, phash, photoInfo, stripMetadata } from './image.ts';

const port = parentPort!;
const photo = Buffer.from(workerData.photo as ArrayBuffer);
let step = 'info';
try {
  const info = photoInfo(photo, workerData.bounds);
  port.postMessage({ info });
  step = 'copy';
  const stripped = await stripMetadata(photo, info);
  port.postMessage({ stripped });
  step = 'hash';
  port.postMessage({ phash: await phash(photo, info) });
} catch (e) {
  // the hash never throws (no hash is an answer); what the photo is and its copy do when the file is not readable
  port.postMessage({ invalid: e instanceof PhotoError ? e.message : 'The photo cannot be read.', step });
}

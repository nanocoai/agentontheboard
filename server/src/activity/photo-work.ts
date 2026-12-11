// Proof photo work off the server's thread: what a photo is, its copy without metadata and its perceptual hash
// (image.ts) run in a worker thread (photo-worker.ts) with a memory limit and a time limit, at most two at a time.
// However a file is made, the server goes on answering: past a limit the worker stops, and the proof keeps what was
// done before it (proofs.ts holds such a proof for a person; it is never approved by itself).
import { Worker } from 'node:worker_threads';
import { URL } from 'node:url';
import { PHOTO_LIMITS, type PhotoBounds, type PhotoInfo } from './image.ts';

export interface PhotoWork {
  /** What the photo is; null when the work stopped before it knew. */
  info: PhotoInfo | null;
  /** The copy without metadata; null when the work stopped before it was made. */
  stripped: Buffer | null;
  /** The perceptual hash; null when this server cannot read the picture, or the work stopped before it. */
  phash: string | null;
  /** Why the file is not a photo this server reads (plain words), or null. */
  invalid: string | null;
  /** The work stopped at its time or memory limit. */
  stopped: boolean;
}
export interface PhotoWorkLimits { ms: number; heapMb: number; atOnce: number }
/** A few seconds and 64 MB per photo (the files are at most 5 MB); two photos at a time, the others wait. */
export const PHOTO_WORK: PhotoWorkLimits = { ms: 5000, heapMb: 64, atOnce: 2 };

let running = 0;
const waiting: Array<() => void> = [];
async function turn(atOnce: number): Promise<void> {
  if (running < atOnce) { running++; return; }
  await new Promise<void>((resolve) => waiting.push(resolve));
}
/** The turn goes to the next photo that waits, or back. */
function done(): void { const next = waiting.shift(); if (next) next(); else running--; }
/** Photos being read now, and photos waiting for their turn. */
export const photoWorkLoad = (): { running: number; waiting: number } => ({ running, waiting: waiting.length });

/** Reads a photo in a worker thread: a picture outside `bounds` is not one this server takes. Resolves with what the
 *  work found; never rejects. */
export async function photoWork(photo: Buffer, limits: PhotoWorkLimits = PHOTO_WORK, bounds: PhotoBounds = PHOTO_LIMITS): Promise<PhotoWork> {
  await turn(limits.atOnce);
  const out: PhotoWork = { info: null, stripped: null, phash: null, invalid: null, stopped: false };
  try {
    // the worker gets its own copy of the bytes (a photo may be a slice of a larger body)
    const copy = new Uint8Array(photo).buffer;
    await new Promise<void>((resolve) => {
      let worker: Worker;
      try {
        worker = new Worker(new URL('./photo-worker.ts', import.meta.url), {
          workerData: { photo: copy, bounds: { side: bounds.side, pixels: bounds.pixels } }, transferList: [copy],
          // never under 32 MB: a worker that cannot even start inside its limit stops the whole process
          resourceLimits: { maxOldGenerationSizeMb: Math.max(32, limits.heapMb), maxYoungGenerationSizeMb: 16, stackSizeMb: 4 },
        });
      } catch { out.stopped = true; resolve(); return; }
      const timer = setTimeout(() => { out.stopped = true; void worker.terminate(); }, limits.ms);
      worker.on('message', (m: { info?: PhotoInfo; stripped?: Uint8Array; phash?: string | null; invalid?: string }) => {
        if (m.info) out.info = m.info;
        if (m.stripped) out.stripped = Buffer.from(m.stripped.buffer, m.stripped.byteOffset, m.stripped.byteLength);
        if ('phash' in m) out.phash = m.phash ?? null;
        if (m.invalid) out.invalid = m.invalid;
      });
      // a worker past its memory limit, or one that failed to start
      worker.on('error', () => { out.stopped = true; });
      worker.on('exit', () => { clearTimeout(timer); resolve(); });
    });
  } finally { done(); }
  return out;
}

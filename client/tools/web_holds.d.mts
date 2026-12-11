// The types of web_holds.mjs, for the TypeScript that imports it (the worlds' upload).

/** The bytes the web build must hold under no path (heldBytes). */
export interface HeldBytes {
  /** SHA-256 of the bytes -> the held file that holds them (its path, or "<path> (imported)" for an imported copy) */
  bytes: Map<string, string>;
  /** the held files' sizes: only a pck file of one of them is read */
  sizes: Set<number>;
  /** how many held files there are, and imported copies of them */
  files: number;
  imported: number;
}

export function webHolds(presets: string, name?: string): string[];
export function heldFiles(pck: string, holds: readonly string[]): string[];
export function heldBytes(client: string, holds: readonly string[]): HeldBytes;
export function heldCopies(pck: string, held: HeldBytes, holds: readonly string[]): Array<{ path: string; of: string }>;

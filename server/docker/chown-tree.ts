// The data folder for the image's user (docker/start.ts runs this as root, before it drops to that user). It never
// follows a link: anyone who could write in the folder could have put one there (to /etc, or to the server's own
// files), and a start as root must not hand what it points to to the image's user.
import { lchownSync, lstatSync, readdirSync, type Stats } from 'node:fs';
import { join, resolve, sep } from 'node:path';

type Chown = (path: string, uid: number, gid: number) => void;

/** Gives the folder `root` and everything in it to uid:gid; returns how many entries changed owner. Links are left as
 * they are and never followed, so nothing outside the folder changes. Refuses a root that is a link or not a folder,
 * and one that holds `keep` (the server's own files). `chown` is for tests. */
export function chownTree(root: string, uid: number, gid: number, keep: string[] = [], chown: Chown = lchownSync): number {
  const top = resolve(root);
  if (top === sep || keep.some((k) => resolve(k) === top || resolve(k).startsWith(top + sep))) throw new Error(`${top} holds the server's own files: not given away`);
  const first = lstatSync(top);
  if (first.isSymbolicLink() || !first.isDirectory()) throw new Error(`${top} is not a folder`);
  let changed = 0;
  const give = (p: string, s: Stats): void => { if (s.uid !== uid || s.gid !== gid) { chown(p, uid, gid); changed++; } };
  give(top, first);
  const folders = [top];
  while (folders.length) {
    const dir = folders.pop()!;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const p = join(dir, e.name);
      const s = lstatSync(p);
      if (s.isSymbolicLink()) continue; // it became a link after the listing
      give(p, s);
      if (s.isDirectory()) folders.push(p);
    }
  }
  return changed;
}

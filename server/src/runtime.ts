// What an office runs on: the parts that differ between a Node process (nodeRuntime below: the server as it always
// ran) and a host with no timers, threads or files of its own (a hosted world: one Durable Object on Cloudflare,
// built elsewhere). The office gets one at construction (Office's opts.runtime; Node's when none is given) and takes
// from it: how its timed work runs, how proof photos are read and where they and the files of looks are kept, how it calls
// its identity provider (its metadata, keys, token and revocation endpoints), the proof photos it takes, and where its AI service
// is (the proof checker, the Game Master's texts). The office's code is the same on every runtime: no part of it asks
// which one it runs on.
import type { IssuerDocs } from './auth.ts';
import type { ReportAnswer, ReportChange } from './member-changes.ts';
import { createReadStream, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AuthConfig } from './config.ts';
import type { SqlDriver } from './db/driver.ts';
import { backchannel } from './auth.ts';
import { PHOTO_LIMITS, thousands } from './activity/image.ts';
import { photoWork, type PhotoWork, type PhotoWorkLimits } from './activity/photo-work.ts';
import { checkerConfig, type CheckerConfig } from './activity/checker.ts';
import type { sendPieces } from './web.ts';

/** fetch's shape, for the calls to the identity provider. */
export type FetchHub = (url: string, init?: RequestInit) => Promise<Response>;

/** Runs the office's timed work (Office.start: its tick, the world matches' poll, each source's sync). Node runs each
 *  job on its own interval. A runtime without timers runs the jobs at its own wakes instead, and wakes when the
 *  office's planner says (Office.nextDue). */
export interface Scheduler {
  /** Runs `job` about every `ms` from now on; the answer stops it. */
  every(ms: number, job: () => void): () => void;
}

/** Where proof photos are kept, by name (a proof's thread id and .jpg or .png). */
export interface PhotoStore {
  /** Keeps a photo. Rejects with PhotosFull when the store has no room for it: the proof is then kept as a claim
   *  without its photo (proofs.ts). */
  put(name: string, bytes: Buffer): Promise<void>;
  /** The photo, or null when there is none (any more). */
  get(name: string): Promise<Buffer | null>;
  /** Removes a photo; nothing to do when there is none. The office does not wait for it (a day's photos that go, and
   *  "Delete all my activity"). */
  delete(name: string): Promise<void>;
}

/** A photo store's refusal when it has no room for a photo (a hosted world's photos have a size limit, all together).
 *  Its own words, never the store's: a person reads only the proof's reason (proofs.ts). Files on a disk never say
 *  it (filePhotos). */
export class PhotosFull extends Error {
  constructor() { super('the photo store is full'); this.name = 'PhotosFull'; }
}

/** Where the files of people's looks are kept (looks/looks.ts: logos and 3D models), by their id. What a file is and
 *  whose it is stands in the store (its table files); here are only the bytes, at most 4 MB of them. Each does its work
 *  before it answers where it can (files on a disk, a world's own database). */
export interface FileStore {
  /** Keeps a file; the same id has the same bytes, so a second time changes nothing. */
  put(id: string, bytes: Buffer): Promise<void>;
  /** The file, or null when there is none (any more). */
  get(id: string): Promise<Buffer | null>;
  /** The file of `size` bytes piece by piece, each read only when it is asked for, or null when there is none: what goes
   *  out to somebody (web.ts sendPieces) is never whole in memory. */
  pieces(id: string, size: number): Promise<AsyncIterable<Buffer> | null>;
  delete(id: string): Promise<void>;
}

/** The proof photos a runtime takes: the file's bytes, and the picture's pixels on a side and in all. A runtime may
 *  take less than the most (PROOF_PHOTO_BYTES, image.ts's PHOTO_LIMITS), never more: a larger limit counts as the
 *  most (photoBytes, and image.ts's checkSize for the pixels). */
export interface ProofLimits { imageBytes: number; side: number; pixels: number }

export interface Runtime {
  readonly scheduler: Scheduler;
  /** Reads a proof photo: what it is, its copy without metadata and its perceptual hash (image.ts), within this
   *  runtime's proofLimits; `limits`: the work's time, memory and turns where it runs apart (Node: a worker thread).
   *  Never rejects. */
  photoWork(photo: Buffer, limits: PhotoWorkLimits): Promise<PhotoWork>;
  readonly photos: PhotoStore;
  readonly files: FileStore;
  /** Sends an answer's body piece by piece, where node:http's own answers do not wait for their reader (a hosted world:
   *  what is written to one stays in memory until it is read). Without it: web.ts sendPieces, as on Node. */
  readonly sendPieces?: typeof sendPieces;
  /** Calls an address of the office's identity provider (auth oidc): its metadata, its keys, its token and revocation
   *  endpoints. Nothing else goes through it (spec/docs/auth.md: auth.backchannel_url). */
  readonly fetchHub: FetchHub;
  readonly proofLimits: ProofLimits;
  /** Where the AI service is, read at each use, or null: none (every proof then waits for a person). Without it, the
   *  environment says (OFFICE_AI_URL, OFFICE_AI_TOKEN: checker.ts), as on Node. */
  ai?(): CheckerConfig | null;
  /** The identity provider's documents (its metadata and keys), kept for many offices of one host: a World's
   *  isolate keeps one for all its Worlds. Without it, each office keeps its own (auth.ts IssuerDocs), as on Node. */
  readonly issuerDocs?: IssuerDocs;
  /** Whether the world hears it when a person is removed where its people are kept, read at each use: on Node, the
   *  world's own admin page removes them; a hosted world's hub tells its World (member-changes.ts), and says so in the
   *  configure the World holds. False where people are removed somewhere that does not tell the world (the Node hub's
   *  worlds: OFFICE_HEARS_REMOVALS=0; a hosted World whose configure does not say it): the world then gives out nothing
   *  that a removed person would keep (the world's manager's token: manager/manager.ts), and ends a token made before.
   *  Without it: true. */
  hearsRemovals?(): boolean;
  /** Where the office's people are kept, when that is not the office itself (a hosted world: its hub), which hears the
   *  changes the admin page makes (member-changes.ts reports). Without it, those changes are the office's own. */
  members?: MemberHost;
  /** The page where the office's people are invited and made admins, when they are kept elsewhere (a hosted world: its
   *  page at its hub), read at each use. The admin page's invite card opens it, and so do the apps (discovery's `invite`:
   *  this address with #invite, the id that the invite link has there): the link is there, and the office's own /join
   *  lets nobody new in. The page's address only, never the invite link: anyone with that can join.
   *  On Node: OFFICE_PEOPLE_PAGE. Without it, or null: the office's own /join. */
  peoplePage?(): string | null;
  /** The page of the League where the service that hosts the office ranks it (spec/docs/league.md), read at each use: a
   *  club's board page links to it. On Node: OFFICE_LEAGUE_PAGE. Without it, or null: no link. */
  leaguePage?(): string | null;
  /** Whether the world's manager may write the match colour for this sport (soccer, padel), read at each use: off
   *  until a sport's colour is turned on by the server's owner, after reading real answers for it
   *  (spec/docs/game-master.md, Match commentary). On Node: OFFICE_AI_COLOUR lists the sports, as "soccer,padel".
   *  Without it: off. The AI service's colour does not ask it. */
  colour?(sport: string): boolean;
}

/** Where an office's people are kept (Runtime.members), as the office tells it its admin page's changes. */
export interface MemberHost {
  /** Whether it hears such changes now, read at each use (a hosted world: while its hub's configure says so). Until it
   *  does, they wait, in order. */
  hears(): boolean;
  /** Tells it a change of the person who signs in as `subject` (the person claim's value), made at `at` (ms) by the
   *  admin who signs in as `by` (that place's rules of who acts hold: the owner acts on anyone, another admin takes
   *  out players only, and someone who is not an admin there acts on nobody). Its answer; rejects when it could not be
   *  told now (tried again later). */
  tell(subject: string, change: ReportChange, at: number, by: string): Promise<ReportAnswer>;
  /** The office's people there, by their value there: the people taken out of the office, with their names and when
   *  (ms), and the admins (its owner too), who may change its people. Rejects when that is not known now. */
  people(): Promise<{ removed: Array<{ subject: string; name: string; at: number }>; admins: string[] }>;
}

/** Whether the world's manager may write the match colour for `sport` (Runtime.colour): off without it. */
export const managerColour = (r: Runtime, sport: string): boolean => !!r.colour?.(sport);
/** The sports OFFICE_AI_COLOUR turns the manager's colour on for ("soccer,padel"): lower case, spaces ignored. */
export const colourSports = (v: string | undefined): string[] => (v || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

/** The AI service a runtime names (Runtime.ai), else the one the environment names. */
export const aiService = (r: Runtime): CheckerConfig | null => (r.ai ? r.ai() : checkerConfig());

/** Bytes as megabytes for people (5242880: "5"). */
export const megabytes = (bytes: number): string => String(+(bytes / (1024 * 1024)).toFixed(1));

/** The most a proof photo's file may be on any runtime: 5 MB. */
export const PROOF_PHOTO_BYTES = 5 * 1024 * 1024;
/** The bytes a proof photo may have with `l`: its own limit, at most PROOF_PHOTO_BYTES. */
export const photoBytes = (l: ProofLimits): number => Math.min(l.imageBytes, PROOF_PHOTO_BYTES);
/** What a proof photo may be with `l`, as the proof form's script takes it (activity/photo-fit.ts): its limits, at most
 *  the most there is. */
export const photoMost = (l: ProofLimits): { bytes: number; side: number; pixels: number } =>
  ({ bytes: photoBytes(l), side: Math.min(l.side, PHOTO_LIMITS.side), pixels: Math.min(l.pixels, PHOTO_LIMITS.pixels) });
/** The same for people: "at most 3 MB and 2,048 pixels a side", or "at most 5 MB and 40 megapixels" where the pixels in
 *  all are what stops a usual photo. */
export function photoMostWords(l: ProofLimits): string {
  const m = photoMost(l);
  return `at most ${megabytes(m.bytes)} MB and ${m.pixels < m.side * m.side ? `${+(m.pixels / 1e6).toFixed(1)} megapixels` : `${thousands(m.side)} pixels a side`}`;
}

/** A Node server's proof photos: the most there is (5 MB, and the most image.ts reads: 30,000 pixels a side, 40
 *  megapixels). */
export const NODE_PROOF_LIMITS: ProofLimits = { imageBytes: PROOF_PHOTO_BYTES, side: PHOTO_LIMITS.side, pixels: PHOTO_LIMITS.pixels };

/** Node's intervals. */
export const intervals: Scheduler = {
  every(ms, job) { const t = setInterval(job, ms); return () => clearInterval(t); },
};

/** A proof photo's name: a thread id and its type (proofs.ts). Nothing else is read, written or removed. */
export const PHOTO_NAME = /^[A-Za-z0-9_-]+\.(jpg|png)$/;

/** Proof photos as files in `dir` (<data>/proofs). Each call does its work before it returns, as the server always
 *  did. */
export function filePhotos(dir: string): PhotoStore {
  return {
    async put(name, bytes) {
      if (!PHOTO_NAME.test(name)) throw new Error('not a proof photo\'s name');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, name), bytes);
    },
    async get(name) {
      if (!PHOTO_NAME.test(name)) return null;
      try { return readFileSync(join(dir, name)); } catch { return null; }
    },
    async delete(name) {
      if (PHOTO_NAME.test(name)) rmSync(join(dir, name), { force: true });
    },
  };
}

/** The id of a look's file: f_ and 40 hex digits of its SHA-256 (looks/looks.ts). Nothing else is read, written or
 *  removed, so an id is never a way through the folders. */
export const FILE_ID = /^f_[0-9a-f]{40}$/;

/** The files of looks as files in `dir` (<data>/files): beside the database and not in it, which then stays small to copy.
 *  A file is written under another name first: a server that stops in the middle leaves no half of one. */
export function fileFolder(dir: string): FileStore {
  return {
    async put(id, bytes) {
      if (!FILE_ID.test(id)) throw new Error('not the id of a file');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${id}.new`), bytes);
      renameSync(join(dir, `${id}.new`), join(dir, id));
    },
    async get(id) {
      if (!FILE_ID.test(id)) return null;
      try { return readFileSync(join(dir, id)); } catch { return null; }
    },
    async pieces(id) {
      if (!FILE_ID.test(id)) return null;
      const file = createReadStream(join(dir, id));
      // open before the answer begins: a file that is not there is no answer that breaks off
      return new Promise((resolve) => { file.once('ready', () => resolve(file)); file.once('error', () => resolve(null)); });
    },
    async delete(id) {
      if (FILE_ID.test(id)) rmSync(join(dir, id), { force: true });
    },
  };
}

/** The files of looks in the office's own database, for a host without a disk (a hosted world: its Durable Object's
 *  SQLite). There and not in a bucket: a world has no way to one of its own, its files go with it when it goes, and a
 *  file and what is known of it are always of the same moment. A row there holds 2 MB at most, so a file lies in pieces
 *  of one. */
export function fileTable(sql: SqlDriver): FileStore {
  sql.exec('CREATE TABLE IF NOT EXISTS file_parts (id TEXT NOT NULL, part INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (id, part));');
  return {
    async put(id, bytes) {
      if (!FILE_ID.test(id)) throw new Error('not the id of a file');
      sql.nested(() => {
        sql.run('DELETE FROM file_parts WHERE id = ?', [id]);
        for (let part = 0; part * FILE_PIECE < bytes.length; part++) sql.run('INSERT INTO file_parts (id, part, bytes) VALUES (?,?,?)', [id, part, bytes.subarray(part * FILE_PIECE, (part + 1) * FILE_PIECE)]);
      });
    },
    async get(id) {
      const parts = FILE_ID.test(id) ? sql.all('SELECT bytes FROM file_parts WHERE id = ? ORDER BY part', [id]) : [];
      return parts.length ? Buffer.concat(parts.map((r) => r.bytes as Buffer)) : null;
    },
    async pieces(id, size) {
      if (!FILE_ID.test(id) || !sql.get('SELECT part FROM file_parts WHERE id = ? AND part = 0', [id])) return null;
      return (async function* () {
        for (let at = 0; at < size; at += SENT_PIECE) {
          const from = at % FILE_PIECE, long = Math.min(SENT_PIECE, size - at);
          const r = sql.get('SELECT substr(bytes, ?, ?) AS bytes FROM file_parts WHERE id = ? AND part = ?', [from + 1, long, id, Math.floor(at / FILE_PIECE)]);
          if ((r?.bytes as Buffer | undefined)?.length !== long) throw new Error('a file is not whole');
          yield r!.bytes as Buffer;
        }
      })();
    },
    async delete(id) {
      if (FILE_ID.test(id)) sql.run('DELETE FROM file_parts WHERE id = ?', [id]);
    },
  };
}
export const FILE_PIECE = 1024 * 1024;
/** What goes out at a time: a slow line takes this much well before its reader counts as gone (web.ts sendPieces). */
const SENT_PIECE = FILE_PIECE / 4;

/** The server on Node: intervals, the photo work in worker threads (photo-work.ts), the photos in <data>/proofs, the
 *  files of looks in <data>/files, the identity provider called with fetch (an address on its own origin through auth.backchannel_url when it is set:
 *  auth.ts), and NODE_PROOF_LIMITS. `o`: the office, read at each call (a config reload changes its auth). It hears
 *  removals, unless OFFICE_HEARS_REMOVALS is 0 (a host that removes people without telling the office: the Node hub's
 *  runner sets it). A host that keeps the people names its page for them in OFFICE_PEOPLE_PAGE (a web address; the
 *  Node hub's runner sets that too), and the page of its League in OFFICE_LEAGUE_PAGE. The manager's colour is on for
 *  the sports OFFICE_AI_COLOUR lists. */
export function nodeRuntime(o: { readonly dataDir: string; readonly cfg: { auth: AuthConfig } }, env: NodeJS.ProcessEnv = process.env): Runtime {
  const people = /^https?:\/\//i.test(env.OFFICE_PEOPLE_PAGE || '') ? env.OFFICE_PEOPLE_PAGE! : null;
  const league = /^https?:\/\//i.test(env.OFFICE_LEAGUE_PAGE || '') ? env.OFFICE_LEAGUE_PAGE! : null;
  return {
    scheduler: intervals,
    photoWork: (photo, limits) => photoWork(photo, limits, NODE_PROOF_LIMITS),
    photos: filePhotos(join(o.dataDir, 'proofs')),
    files: fileFolder(join(o.dataDir, 'files')),
    fetchHub: (url, init) => fetch(backchannel(o.cfg.auth, url), init),
    proofLimits: NODE_PROOF_LIMITS,
    ...(env.OFFICE_HEARS_REMOVALS === '0' ? { hearsRemovals: () => false } : {}),
    ...(people ? { peoplePage: () => people } : {}),
    ...(league ? { leaguePage: () => league } : {}),
    colour: (sport) => colourSports(env.OFFICE_AI_COLOUR).includes(sport),
  };
}

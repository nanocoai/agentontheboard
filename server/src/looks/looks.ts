// How somebody looks (spec/docs/looks.md): "Your agent, your face." The body, its colours, the eyes, a logo, or a 3D model of
// one's own instead of the body. Everybody chooses for themselves and for the agents that are theirs; an agent may choose for
// itself, with its own token; an admin may take a look away. A look is a few words, and up to two files it names.
//
// The files (a logo, a model) come from anybody in the office and go to everybody in it. So each is read before it is kept
// (picture.ts, svg.ts, model.ts), and there is a limit to what one person can send: an agent's files count for its owner,
// or a person with fifty agents would have fifty times the room. A file that no look uses goes after a day.
import { createHash } from 'node:crypto';
import type { Office } from '../office.ts';
import type { PersonConfig } from '../config.ts';
import { FILE_ID, megabytes } from '../runtime.ts';
import { DEFAULT_CASTS } from '../github-app.ts';
import { featureOn } from '../feed.ts';
import { DAY, MINUTE, iso } from '../time.ts';
import { log, errMsg } from '../log.ts';
import { FileError, pictureOnly, pictureType, type PictureType } from './picture.ts';
import { drawing } from './svg.ts';
import { MODEL, MODEL_TYPE, isModel, modelOnly } from './model.ts';

/** The six bodies every page has. */
export const BODIES: readonly string[] = DEFAULT_CASTS.map((c) => c.id.slice('default:'.length));
export const EYES: readonly string[] = Object.freeze(['oval', 'pill', 'round', 'dots', 'pixel', 'cat', 'visor', 'code']);
export const LOGO_AT: readonly string[] = Object.freeze(['chest', 'back', 'head']);
export const COLOURS = Object.freeze(['paint', 'trim', 'face', 'ink'] as const);
/** A model's place: how tall it is, how far above the floor, and where the face goes (metres). */
export const PLACE = Object.freeze({ tall: [0.4, 2.4], lift: [-1, 1], face: [-3, 3], size: [0.02, 1] } as const);
/** What may be sent: the bytes of a picture and of a drawing (a model's: MODEL.bytes), a picture's points on a side; the
 *  files of one person in a day, all of theirs, and all of the office's; and when one goes that no look uses. */
export const FILES = Object.freeze({ picture: 256 * 1024, drawing: 32 * 1024, side: 1024, day: 30, person: 40 * 1024 * 1024, office: 400 * 1024 * 1024 });
/** How often one look may change in a minute: each change goes to everybody who has the office open. */
export const CHANGES = 20;
export const SVG_TYPE = 'image/svg+xml';
export type FileType = PictureType | typeof SVG_TYPE | typeof MODEL_TYPE;
export interface FileDoc { id: string; size: number; type: FileType }

export interface Model { file: string; tall: number; turn: number; lift: number; face: [number, number, number, number] | null }
export interface Look { body?: string; paint?: string; trim?: string; face?: string; ink?: string; eyes?: string; logo?: string; logo_at?: string; model?: Model }
type No = { refused: [code: string, message: string] };
const no = (code: string, message: string): No => ({ refused: [code, message] });
const isDoc = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const FIELDS: ReadonlySet<string> = new Set(['body', ...COLOURS, 'eyes', 'logo', 'logo_at', 'model']);

/** What a file is, by its bytes, checked and cleaned: what is kept of it. */
export async function readFile(b: Buffer): Promise<{ type: FileType; bytes: Buffer }> {
  const most = (bytes: number, what: string): void => { if (b.length > bytes) throw new FileError(`${what} is at most ${bytes >= 1024 * 1024 ? `${megabytes(bytes)} MB` : `${bytes / 1024} kB`}.`, 413, 'too_large'); };
  if (!b.length) throw new FileError('The file is empty.');
  if (isModel(b)) { most(MODEL.bytes, 'A model'); return { type: MODEL_TYPE, bytes: await modelOnly(b) }; }
  if (pictureType(b)) { most(FILES.picture, 'A picture'); return pictureOnly(b, FILES.side); }
  // text that begins a drawing: after a mark of its encoding, white space, a first line or a remark
  if (/^\ufeff?\s*<(?:\?xml|svg|!--|!DOCTYPE)/i.test(b.toString('utf8', 0, 200))) { most(FILES.drawing, 'A drawing (SVG)'); return { type: SVG_TYPE, bytes: drawing(b) }; }
  throw new FileError('Send a picture (WebP, PNG, JPEG or SVG) or a 3D model (.glb).', 415, 'invalid');
}

export class Looks {
  private readonly o: Office;
  /** Everybody's look as it is kept, read once. */
  private all: Map<string, Look> | null = null;
  /** When each look changed in the last minute. */
  private times = new Map<string, number[]>();
  constructor(office: Office) { this.o = office; }

  on(): boolean { return featureOn(this.o, 'looks'); }
  /** Whether one may wear a logo, and whether a model of one's own may take the place of the body: an admin says so. */
  logos(): boolean { return this.on() && this.o.cfg.office.looks?.logos !== false; }
  models(): boolean { return this.on() && this.o.cfg.office.looks?.models !== false; }
  private takes(type: FileType): boolean { return type === MODEL_TYPE ? this.models() : this.logos(); }
  /** What the office turned off of a look, and what is left of it. */
  private part({ logo, logo_at, model, ...rest }: Look): { off: Look; on: Look } {
    const mark: Look = logo ? { logo, logo_at } : {}, own: Look = model ? { model } : {};
    return { off: { ...(this.logos() ? {} : mark), ...(this.models() ? {} : own) }, on: { ...rest, ...(this.logos() ? mark : {}), ...(this.models() ? own : {}) } };
  }

  private kept(): Map<string, Look> {
    return this.all ??= new Map(this.o.store.all('SELECT person, look FROM looks').map((r) => [String(r.person), JSON.parse(String(r.look)) as Look]));
  }
  /** How `person` looks, or null: as the office gave it. Without the logo or the model where the office turned them off. */
  of(person: string): Look | null {
    const look = this.on() ? this.kept().get(person) : undefined, seen = look && this.part(look).on;
    return seen && Object.keys(seen).length ? seen : null;
  }

  /** Whose look `me` may change: their own, their agents', and an admin everybody's. */
  may(me: string, admin: boolean, person: string): boolean { return me === person || admin || this.o.ids.people.get(person)?.owner === me; }

  /** A look as somebody asks for it, as it is kept: each field checked, and the files it names are here. */
  read(ask: unknown): Look | No {
    if (!isDoc(ask)) return no('invalid', 'A look is an object of fields.');
    const look: Look = {}, one = (v: unknown, of: readonly string[]): boolean => typeof v === 'string' && of.includes(v);
    const given = Object.entries(ask).filter(([, v]) => v !== undefined && v !== null), has = Object.fromEntries(given);
    const odd = Object.keys(ask).find((k) => !FIELDS.has(k));
    if (odd !== undefined) return no('invalid', `A look has no ${JSON.stringify(odd.slice(0, 30))}. It has ${[...FIELDS].join(', ')}.`);
    if (has.body !== undefined) { if (!one(has.body, BODIES)) return no('invalid', `body is one of ${BODIES.join(', ')}.`); look.body = String(has.body); }
    for (const k of COLOURS) if (has[k] !== undefined) { if (typeof has[k] !== 'string' || !/^#[0-9a-f]{6}$/i.test(has[k] as string)) return no('invalid', `${k} is a colour like #7fd6b4.`); look[k] = String(has[k]).toLowerCase(); }
    if (has.eyes !== undefined) { if (!one(has.eyes, EYES)) return no('invalid', `eyes is one of ${EYES.join(', ')}.`); look.eyes = String(has.eyes); }
    if (has.logo_at !== undefined && !one(has.logo_at, LOGO_AT)) return no('invalid', `logo_at is one of ${LOGO_AT.join(', ')}.`);
    if (has.logo !== undefined) {
      if (!this.logos()) return no('forbidden', 'This office turned logos off.');
      const f = this.known(has.logo);
      if (!f) return no('not_found', 'There is no such picture any more. Send it again.');
      if (f.type === MODEL_TYPE) return no('invalid', 'The logo is a picture, not a 3D model.');
      look.logo = f.id; look.logo_at = String(has.logo_at ?? 'chest');
    }
    if (has.model !== undefined) {
      const m = has.model;
      if (!this.models()) return no('forbidden', 'This office turned 3D models off.');
      if (!isDoc(m)) return no('invalid', 'model is { file, tall, turn, lift, face }.');
      const odd = Object.keys(m).find((k) => !['file', 'tall', 'turn', 'lift', 'face'].includes(k));
      if (odd !== undefined) return no('invalid', `A model has no ${JSON.stringify(odd.slice(0, 30))}. It has file, tall, turn, lift and face.`);
      const f = this.known(m.file);
      if (!f) return no('not_found', 'There is no such model any more. Send it again.');
      if (f.type !== MODEL_TYPE) return no('invalid', 'model.file is a 3D model (.glb), not a picture.');
      const near = (v: unknown, [least, most]: readonly [number, number]): number | null => (typeof v === 'number' && v >= least && v <= most ? Math.round(v * 1000) / 1000 : null);
      const tall = near(m.tall ?? 1.5, PLACE.tall), lift = near(m.lift ?? 0, PLACE.lift), turn = m.turn ?? 0;
      if (tall === null) return no('invalid', `tall is ${PLACE.tall[0]} to ${PLACE.tall[1]} metres.`);
      if (lift === null) return no('invalid', `lift is ${PLACE.lift[0]} to ${PLACE.lift[1]} metres.`);
      if (!Number.isInteger(turn) || Number(turn) < 0 || Number(turn) > 7) return no('invalid', 'turn is 0 to 7, in eighths of a full turn.');
      let face: Model['face'] = null;
      if (m.face !== undefined && m.face !== null) {
        const at = Array.isArray(m.face) && m.face.length === 4 ? m.face.map((v, i) => near(v, i < 3 ? PLACE.face : PLACE.size)) : [null];
        if (at.some((v) => v === null)) return no('invalid', `face is [x, y, z, size] in metres: each ${PLACE.face[0]} to ${PLACE.face[1]}, and a size of ${PLACE.size[0]} to ${PLACE.size[1]}.`);
        face = at as [number, number, number, number];
      }
      look.model = { file: f.id, tall, turn: Number(turn), lift, face };
    }
    return look;
  }

  /** Keeps the whole look of `person` (null: back to the one the office gave). What the office turned off stays as it was: who
   *  changes a colour meanwhile does not see it, and has it again when it is on. Whether it is another one. */
  put(person: string, look: Look | null, by: string, now: number): boolean | No {
    const S = this.o.store, is = this.kept().get(person), whole = look && { ...look, ...(is ? this.part(is).off : {}) }, next = whole && Object.keys(whole).length ? whole : undefined;
    if (JSON.stringify(is) === JSON.stringify(next)) return false;
    const times = (this.times.get(person) ?? []).filter((t) => now - t < MINUTE);
    if (times.length >= CHANGES) return no('rate_limited', `That look has changed ${CHANGES} times in a minute. Wait a moment.`);
    this.times.set(person, [...times, now]);
    // (read again after this: should the caller's transaction be undone, the memory would hold what was never kept)
    this.all = null;
    if (next) S.run('INSERT INTO looks (person, look, at, by_person) VALUES (?,?,?,?) ON CONFLICT(person) DO UPDATE SET look = excluded.look, at = excluded.at, by_person = excluded.by_person', person, JSON.stringify(next), iso(now), by);
    else S.run('DELETE FROM looks WHERE person = ?', person);
    return true;
  }

  /** put, and everybody's page hears of it: for who does not come through an action (tools.ts). */
  change(person: string, look: Look | null, by: string, now: number): boolean | No {
    const done = this.o.store.tx(() => this.put(person, look, by, now));
    if (done === true) this.o.changed(['people']);
    return done;
  }

  /** The feed's avatar of somebody with a look: the body and the colour too where older apps read them. A character out of
   *  a pack stays the character: the body is its stand-in. */
  avatar(p: PersonConfig, look: Look): { cast: string; colour?: string; look: Look } {
    const had = p.avatar?.cast, own = !had || had.startsWith('default:');
    return { cast: own ? `default:${look.body ?? had?.slice('default:'.length) ?? BODIES[0]}` : had, colour: look.paint ?? p.avatar?.colour, look };
  }

  // ---- files
  private known(id: unknown): FileDoc | null {
    const r = typeof id === 'string' && FILE_ID.test(id) ? this.o.store.get('SELECT id, size, type FROM files WHERE id = ?', id) : undefined;
    return r ? { id: String(r.id), size: Number(r.size), type: String(r.type) as FileType } : null;
  }
  /** Whose room for files a file takes: an agent's files are its owner's. */
  payer(person: string): string { return this.o.ids.people.get(person)?.owner ?? person; }
  /** Throws when `payer` has sent all their files of today, or there is no room for `size` more bytes. */
  room(payer: string, size: number, now: number): void {
    const S = this.o.store, n = (sql: string, ...v: string[]): number => Number(S.get(sql, ...v)?.n || 0);
    if (n('SELECT COUNT(*) AS n FROM files WHERE person = ? AND at > ?', payer, iso(now - DAY)) >= FILES.day) throw new FileError(`That were ${FILES.day} files in a day. Send more tomorrow.`, 429, 'rate_limited');
    if (n('SELECT SUM(size) AS n FROM files WHERE person = ?', payer) + size > FILES.person) throw new FileError(`Your files take more than ${megabytes(FILES.person)} MB. Those that no look uses go after a day.`, 429, 'rate_limited');
    if (n('SELECT SUM(size) AS n FROM files') + size > FILES.office) throw new FileError('This office has no room for more files now. Those that no look uses go after a day.', 429, 'rate_limited');
  }
  /** Checks a file that `person` sent, and keeps it. The same file twice is one file, whose day begins again. */
  async keep(person: string, sent: Buffer): Promise<FileDoc> {
    if (isModel(sent) ? !this.models() : !this.logos()) throw new FileError(`This office turned ${isModel(sent) ? '3D models' : 'logos'} off.`, 403, 'forbidden');
    const { type, bytes } = await readFile(sent), S = this.o.store, payer = this.payer(person), now = this.o.now();
    const doc: FileDoc = { id: 'f_' + createHash('sha256').update(bytes).digest('hex').slice(0, 40), size: bytes.length, type };
    const fresh = S.tx(() => {
      if (this.known(doc.id)) { S.run('UPDATE files SET at = ? WHERE id = ?', iso(now), doc.id); return false; }
      this.room(payer, doc.size, now);
      S.run('INSERT INTO files (id, type, size, person, at) VALUES (?,?,?,?,?)', doc.id, type, doc.size, payer, iso(now));
      return true;
    });
    // (the bytes again also when the file is known: a server that stopped between the two steps left only the first)
    try { await this.o.runtime.files.put(doc.id, bytes); }
    catch (e) { if (fresh) S.run('DELETE FROM files WHERE id = ?', doc.id); throw e; }
    return doc;
  }
  /** A file that somebody of the office may read, or null: also while the office has its kind turned off (api.ts sends it). */
  file(id: string): FileDoc | null { const f = this.known(id); return f && this.takes(f.type) ? f : null; }

  /** How somebody looked goes (Office.clean). */
  forget(person: string): void { this.o.store.run('DELETE FROM looks WHERE person = ?', person); this.all = null; }
  /** Each file goes that no look uses and that came `wait` ago (Office.clean). */
  clean(now: number, wait: number): void {
    const S = this.o.store, gone = S.tx(() => {
      const used = new Set([...this.kept().values()].flatMap((l) => [l.logo, l.model?.file]));
      const old = S.all('SELECT id FROM files WHERE at <= ?', iso(now - wait)).map((r) => String(r.id)).filter((id) => !used.has(id));
      for (const id of old) S.run('DELETE FROM files WHERE id = ?', id);
      return old;
    });
    for (const id of gone) this.o.runtime.files.delete(id).catch((e) => log.warn('a file of a look was not removed', { error: errMsg(e) }));
  }
}

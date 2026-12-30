// A drawing (SVG) for a look. A page shows it as a picture only (<img> or a canvas), where a browser runs nothing in it and
// loads nothing for it; and still none is taken that could. So this reads the whole file, strictly, and writes a new one with
// only what it knows: shapes, lines, gradients, clip paths and text, and the words that say how they look. What a design
// program notes for itself (remarks, the names of its layers, where the file was saved) stays behind. And as every letter
// that comes out is written here, a browser cannot read something else in it than this did.
//
// What would change the picture is not left out but refused, in one plain sentence: copies, patterns, masks, filters, dashes,
// pictures, style sheets. A part made of ten parts of ten parts ... is a few letters in the file and endless on the screen,
// for everybody who sees the logo. Without them a drawing is about as much work as it is long, but for two things that are
// counted (DRAWING.work): a gradient or a clip path that many parts use, and layers.
import { FileError } from './picture.ts';

/** deep, parts: how its parts may be nested, and how many they are; side: how large it may say it is. work: about how many
 *  letters a browser draws (what a part points at counts again each time, a clip path for each part under it); a layer
 *  (something half clear, or clipped) counts as so many. */
export const DRAWING = Object.freeze({ deep: 40, parts: 5000, side: 4096, work: 300_000, layer: 1000 });
const SVG = 'http://www.w3.org/2000/svg', XLINK = 'http://www.w3.org/1999/xlink';
const words = (all: string): ReadonlySet<string> => new Set(all.split(' '));
const SHAPES = words('path rect circle ellipse line polyline polygon'), GRADIENTS = words('linearGradient radialGradient');
const PARTS = words('svg g defs clipPath linearGradient radialGradient stop path rect circle ellipse line polyline polygon text tspan');
/** Parts that nobody sees: they stay behind with all that is in them, as each part of another language does (rdf:RDF). */
const UNSEEN = words('title desc metadata');
/** Where a part is and how large: only as attributes. */
const PLACE = words('d points x y x1 y1 x2 y2 cx cy r rx ry fx fy fr width height dx dy rotate textLength lengthAdjust gradientTransform gradientUnits spreadMethod offset clipPathUnits preserveAspectRatio xml:space');
/** How it looks: as attributes, or in style="…". */
const LOOK = words('fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit opacity color display visibility clip-path clip-rule stop-color stop-opacity '
  + 'paint-order vector-effect shape-rendering transform transform-origin transform-box font font-family font-size font-weight font-style font-stretch font-variant letter-spacing word-spacing white-space '
  + 'text-anchor text-decoration dominant-baseline alignment-baseline baseline-shift');
/** What would change the picture and is not taken, unless it says none. */
const NOT_TAKEN = words('filter mask marker marker-start marker-mid marker-end stroke-dasharray mix-blend-mode');
/** What may stand before a bracket in a value: colours and moves. */
const CALLS = words('rgb rgba hsl hsla hwb lab lch oklab oklch matrix translate translatex translatey scale scalex scaley rotate skew skewx skewy calc');
/** What a gradient or a clip path may be called, and how another part points at it. */
const NAME = /^[A-Za-z0-9_.:-]+$/, OWN = /^\s*url\(\s*(["']?)#([A-Za-z0-9_.:-]+)\1\s*\)/i;
const ADDRESS = /(?:^|[^a-z])(?:https?|ftp|file|data|blob|about|filesystem|wss?|javascript|vbscript):|\/\//i;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const PLAIN = 'Please export it as plain shapes or as PNG.';
const no = (message: string): FileError => new FileError(message);
const cannot = (): FileError => no('The drawing cannot be read: it is not a whole, correct SVG.');

/** The text that a value means: &amp; and &#38; are the same character, so nothing can hide behind them. */
function meant(raw: string): string {
  return raw.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));|&/gi, (_all, hex: string | undefined, dec: string | undefined, name: string | undefined) => {
    if (name !== undefined && Object.hasOwn(ENTITIES, name)) return ENTITIES[name];
    const n = hex !== undefined ? parseInt(hex, 16) : dec !== undefined ? parseInt(dec, 10) : NaN;
    if (!(n === 9 || n === 10 || n === 13 || (n >= 32 && n <= 0x10ffff)) || (n >= 0xd800 && n <= 0xdfff) || n === 0xfffe || n === 0xffff) throw cannot();
    return String.fromCodePoint(n);
  });
}
/** Text as it is written into a file. */
const written = (v: string): string => v.replace(/[&<>"]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));

/** One part of a drawing as it is kept. paints, clips: the gradients and the clip paths that it points at, by name. */
interface Part { name: string; seen: boolean; id: string | null; attrs: Map<string, string>; paints: string[]; clips: string[]; layer: boolean; kids: Array<Part | string> }

/** One word of a part with its value: the value as it is written, or null when the word stays behind. */
function kept(p: Part, name: string, v: string, attribute: boolean): string | null {
  if (NOT_TAKEN.has(name)) {
    if (/^\s*(?:none|normal)\s*$/i.test(v)) return null;
    throw no(`This drawing uses ${name}. ${PLAIN}`);
  }
  if (!LOOK.has(name) && !(attribute && PLACE.has(name))) return null;
  const odd = /[\\@{}]|\/\*/.exec(v)?.[0];
  if (odd) throw no(`This drawing has ${odd} in ${name}=…, which it does not need.`);
  const own = OWN.exec(v), rest = own ? v.slice(own[0].length) : v;
  if (ADDRESS.test(rest.replace(/[\s\u0000-\u001f\u007f-\u009f]/g, ''))) throw no(`This drawing has an address in ${name}=…. Nothing outside of it is taken.`);
  // (what stands before each bracket, looked for from there: one pattern over a long value would take minutes)
  for (let i = rest.indexOf('('); i >= 0; i = rest.indexOf('(', i + 1)) {
    const call = /([a-z][\w-]*)\s*$/i.exec(rest.slice(Math.max(0, i - 24), i))?.[1];
    if (call && /^url$/i.test(call)) throw no(`This drawing points to something outside of it (url(…) in ${name}=…). Only its own gradients and clip paths, url(#name), are taken.`);
    if (call && !CALLS.has(call.toLowerCase())) throw no(`This drawing uses ${call}(…) in ${name}=…. ${PLAIN}`);
  }
  if (name === 'opacity' && !/^\s*1(?:\.0*)?\s*$/.test(v)) p.layer = true;
  if (!own) return v;
  const uses = name === 'fill' || name === 'stroke' ? p.paints : name === 'clip-path' && p.name !== 'clipPath' ? p.clips : null;
  if (!uses) throw no(`This drawing uses url(#…) in ${name}=…. ${PLAIN}`);
  uses.push(own[2]);
  return `url(#${own[2]})${rest}`;
}

/** An attribute of a part that is seen: it goes into the part or stays behind, or the drawing is refused. */
function take(p: Part, name: string, v: string): void {
  const local = name.slice(name.indexOf(':') + 1).toLowerCase();
  if (local.startsWith('on')) throw no(`This drawing has ${name}=… in it. A drawing runs nothing.`);
  if (name === 'xmlns' && v !== SVG) throw no(`xmlns of <${p.name}> must be ${SVG}.`);
  if (name === 'id') { if (NAME.test(v)) p.id = v; return; }
  if (local === 'href' || local === 'src') {
    if (!v.startsWith('#') || !NAME.test(v.slice(1))) throw no(`This drawing points to something outside of it (${name}=…). Only its own gradients and clip paths are taken.`);
    // (a gradient that goes on with the colours of another one)
    if (GRADIENTS.has(p.name) && (name === 'href' || name === 'xlink:href')) { p.paints.push(v.slice(1)); if (name === 'href' || !p.attrs.has('xlink:href')) p.attrs.set('xlink:href', v); }
    return;
  }
  if (name === 'style') {
    const all = v.split(';').flatMap((one) => { const i = one.indexOf(':'), word = one.slice(0, Math.max(0, i)).trim().toLowerCase(), value = kept(p, word, one.slice(i + 1).trim(), false); return value === null ? [] : [`${word}:${value}`]; });
    if (all.length) p.attrs.set('style', all.join(';'));
    return;
  }
  const value = kept(p, name, v, true);
  if (value !== null) p.attrs.set(name, value);
}

/** Whether a part may stand in another one: a clip path is made of shapes alone, a gradient of its colours. */
function fits(part: string, inside: string): boolean {
  if (GRADIENTS.has(inside)) return part === 'stop';
  if (inside === 'clipPath') return SHAPES.has(part);
  if (inside === 'text' || inside === 'tspan') return part === 'tspan';
  return ['svg', 'g', 'defs'].includes(inside) && !['svg', 'stop', 'tspan'].includes(part);
}

/** A length in points: "64" or "64px". */
const points = (v: string | undefined): number | null => { const n = v === undefined ? null : /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/.exec(v); return n && +n[1] >= 1 && +n[1] <= DRAWING.side ? +n[1] : null; };
const isClip = (p: Part): boolean => p.name === 'clipPath', isGradient = (p: Part): boolean => GRADIENTS.has(p.name);
const tag = (p: Part): string => `<${p.name}${[...p.attrs].map(([k, v]) => ` ${k}="${written(v)}"`).join('')}`;

/** The drawing alone, checked, or FileError with what is wrong in plain words. */
export function drawing(bytes: Buffer): Buffer {
  let s: string;
  try { s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes); } catch { throw no('The drawing is not UTF-8 text.'); }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(s)) throw cannot();
  const root = read(s), own = new Map<string, Part>();
  // only what can be pointed at keeps its name, and each name is there once
  const named = (p: Part): void => {
    if (p.id !== null && (isClip(p) || isGradient(p))) {
      if (own.has(p.id)) throw no(`Two parts of this drawing have the same name (id="${p.id}").`);
      own.set(p.id, p);
      p.attrs.set('id', p.id);
    }
    for (const k of p.kids) if (typeof k !== 'string') named(k);
  };
  named(root);

  const long = new Map<Part, number>(), under = new Set<Part>();
  /** The letters of a gradient or a clip path that a part points at, with those of the gradient that it goes on with. */
  const letters = (name: string, ok: (p: Part) => boolean): number => {
    const p = own.get(name);
    if (!p || !ok(p)) throw no(`This drawing points to #${name}, and nothing in it that can be used there has this name.`);
    const known = long.get(p);
    if (known !== undefined) return known;
    if (under.has(p)) throw no('A part of this drawing is made of itself.');
    under.add(p);
    let n = tag(p).length;
    for (const k of p.kids) if (typeof k !== 'string') n += tag(k).length;
    if (isGradient(p)) for (const g of p.paints) n += letters(g, isGradient);
    under.delete(p);
    long.set(p, n);
    return n;
  };
  let work = 0, shapes = 0;
  /** Counts what it takes to draw a part and all that is in it. Returns how many parts that are. */
  const count = (p: Part, shown: boolean): number => {
    let parts = 1;
    work += tag(p).length + (p.layer ? DRAWING.layer : 0);
    if (shown && (SHAPES.has(p.name) || p.name === 'text')) shapes++;
    for (const k of p.kids) if (typeof k === 'string') work += k.length; else parts += count(k, shown && p.name !== 'defs' && !isClip(p));
    for (const g of p.paints) work += letters(g, isGradient);
    for (const c of p.clips) work += DRAWING.layer + letters(c, isClip) * parts;
    if (work > DRAWING.work) throw no(`This drawing is too much work for a small logo. ${PLAIN}`);
    return parts;
  };
  count(root, true);
  if (!shapes) throw no('There is nothing to see in this drawing.');
  const write = (p: Part): string => { const inside = p.kids.map((k) => (typeof k === 'string' ? written(k) : write(k))).join(''); return tag(p) + (inside ? `>${inside}</${p.name}>` : '/>'); };
  return Buffer.from(write(root), 'utf8');
}

/** The parts of a drawing, in order, each attribute checked, without what stays behind. */
function read(s: string): Part {
  const open: Part[] = [], prefixes = new Set(['xml', 'xmlns', 'xlink']);
  let at = 0, root: Part | null = null, ended = false, parts = 0;
  const word = (re: RegExp): RegExpExecArray | null => { re.lastIndex = at; const m = re.exec(s); if (m) at = re.lastIndex; return m; };
  word(/\s*<\?xml\s[^?<>]*\?>/y);
  while (at < s.length) {
    const text = word(/[^<]+/y)?.[0], inside = open.at(-1);
    if (text !== undefined) {
      const said = meant(text);
      if (!inside && said.trim()) throw cannot();
      if (inside?.seen && (inside.name === 'text' || inside.name === 'tspan')) inside.kids.push(said);
      continue;
    }
    if (word(/<!--(?:(?!--)[\s\S])*-->/y)) continue;
    if (s.startsWith('<!--', at)) throw cannot();
    // (the first line of older programs: without a [ nothing is defined in it)
    if (!root && word(/<!DOCTYPE\s+svg\b[^<>[\]]*>/y)) continue;
    if (s.startsWith('<!', at)) throw no('Leave out what begins with <! (DOCTYPE, ENTITY, CDATA): a drawing does not need it.');
    if (s.startsWith('<?', at)) throw no('Leave out what begins with <?: a drawing does not need it.');
    const close = word(/<\/([A-Za-z][\w.:-]*)\s*>/y);
    if (close) {
      if (open.pop()?.name !== close[1]) throw cannot();
      if (!open.length) ended = true;
      continue;
    }
    const name = word(/<([A-Za-z_][\w.:-]*)/y)?.[1];
    if (!name || ended) throw cannot();
    if (!root && name !== 'svg') throw no('A drawing begins with <svg …>.');
    const p: Part = { name, seen: (inside?.seen ?? true) && !UNSEEN.has(name) && !name.includes(':'), id: null, attrs: new Map(), paints: [], clips: [], layer: false, kids: [] };
    if (p.seen && !PARTS.has(name)) throw no(refusal(name));
    if (p.seen && inside && !fits(name, inside.name)) throw no(`This drawing has <${name}> in <${inside.name}>, where it does not belong. ${PLAIN}`);
    if (open.length >= DRAWING.deep) throw no(`This drawing is more than ${DRAWING.deep} parts deep.`);
    if (++parts > DRAWING.parts) throw no(`This drawing has more than ${DRAWING.parts} parts.`);
    const said = new Map<string, string>();
    for (;;) {
      const a = word(/\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y);
      if (!a) break;
      if (said.has(a[1])) throw cannot();
      said.set(a[1], meant(a[2] ?? a[3]));
    }
    const last = word(/\s*(\/?)>/y);
    if (!last) throw cannot();
    for (const k of said.keys()) if (k.startsWith('xmlns:')) prefixes.add(k.slice(6));
    for (const k of [name, ...said.keys()]) if (k.includes(':') && !prefixes.has(k.slice(0, k.indexOf(':')))) throw cannot();
    if (p.seen) {
      if (!root) frame(p, said);
      for (const [k, v] of said) take(p, k, v);
      if (p.clips.length && inside?.name === 'clipPath') throw no(`This drawing has a clip path in a clip path. ${PLAIN}`);
      inside?.kids.push(p);
    }
    root ??= p;
    if (!last[1]) open.push(p); else if (!open.length) ended = true;
  }
  if (!root || !ended) throw cannot();
  return root;
}
const refusal = (name: string): string => (name === 'use' || name === 'symbol' ? `This drawing uses copies (<${name}>). ${PLAIN}`
  : name === 'image' ? 'This drawing has a picture in it (<image>). Send the picture itself: PNG, JPEG or WebP.'
    : name === 'style' ? 'This drawing has <style> in it. Put the colours on the shapes themselves (fill="…"), or export it as PNG.'
      : `This drawing has <${name.slice(0, 40)}> in it. ${PLAIN}`);

/** The first tag gets what some browsers need before they draw a file into a picture: its namespace, a size and a viewBox. */
function frame(p: Part, said: Map<string, string>): void {
  const box = said.get('viewBox')?.trim().split(/[\s,]+/).map(Number) ?? null;
  if (box && !(box.length === 4 && box.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6) && box[2] > 0 && box[3] > 0)) throw no('viewBox is four numbers: left, top, width and height, as in viewBox="0 0 100 100".');
  let wide = points(said.get('width')), tall = points(said.get('height'));
  if (!box && !(wide && tall)) throw no('Give the drawing a viewBox, as in <svg viewBox="0 0 100 100">.');
  if (box && !(wide && tall)) { const k = 256 / Math.max(box[2], box[3]); wide = Math.max(1, Math.round(box[2] * k)); tall = Math.max(1, Math.round(box[3] * k)); }
  p.attrs = new Map([['xmlns', SVG], ['xmlns:xlink', XLINK], ['width', String(wide)], ['height', String(tall)], ['viewBox', box ? box.join(' ') : `0 0 ${wide} ${tall}`]]);
  said.delete('width'); said.delete('height');
}

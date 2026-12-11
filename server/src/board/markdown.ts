// Safe Markdown for the board page. Every text is HTML-escaped first, so no HTML from a post reaches the page; then a
// small part of Markdown is drawn: paragraphs and line breaks, headings, lists, quotes, code, emphasis, @-mentions and
// links. Links go only to https, http and mailto addresses (anything else stays text); an image becomes a link to its
// address, so no picture from another site ever loads.
import { esc } from '../web.ts';

const SCHEMES = new Set(['https:', 'http:', 'mailto:']);
const MAX_QUOTE_DEPTH = 3;
/** Addresses one post may turn into links: past it they stay text, so a post made of addresses costs the page its
 *  length, not a link (and an address check) for each of them. */
export const MAX_LINKS = 200;
/** What one post may still spend while it is drawn. */
interface Budget { links: number }

/** An address a link may go to (absolute https, http or mailto), normalized; null for anything else. */
export function safeUrl(raw: string): string | null {
  const s = raw.trim();
  if (!/^(?:https?:\/\/|mailto:)/i.test(s)) return null;
  // URL.parse answers null for an address it cannot read (new URL throws, which costs about 20 times as much)
  const u = URL.parse(s);
  return u && SCHEMES.has(u.protocol) ? u.href : null;
}

const unesc = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const link = (url: string, label: string): string => `<a href="${esc(url)}" rel="nofollow noopener noreferrer">${label}</a>`;

/** One line of text: escaped, then code spans, links, emphasis and mentions. `budget`: the post's links left. */
export function inline(raw: string, budget: Budget = { links: MAX_LINKS }): string {
  const keep: string[] = [];
  // a held piece may hold earlier ones (a code span inside a link's text): they go back in before it is held, so the
  // one pass at the end leaves no placeholder behind
  const back = (html: string): string => html.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => keep[Number(i)] ?? '');
  const hold = (html: string): string => `\u0000${keep.push(back(html)) - 1}\u0000`;
  // s.replace(re, f) for links, until the post has no links left: then the rest of the line stays as it is, unread
  const links = (s: string, re: RegExp, f: (m: RegExpExecArray) => string): string => {
    let out = '', at = 0;
    for (let m: RegExpExecArray | null; budget.links > 0 && (m = re.exec(s));) { budget.links--; out += s.slice(at, m.index) + f(m); at = m.index + m[0].length; }
    return at ? out + s.slice(at) : s;
  };
  let s = esc(raw.replace(/\u0000/g, '\ufffd'));
  s = s.replace(/`([^`\n]+)`/g, (_m, code: string) => hold(`<code>${code}</code>`));
  // [text](url) and ![alt](url) (a url may hold one level of brackets): the url is read as written (unescaped),
  // checked, and escaped again for the attribute; a url that is refused leaves the text alone. A text holds no "[":
  // else each "[" of a long run would read on to the end of the run, the square of its length
  s = links(s, /(!?)\[([^[\]\n]{0,300})\]\(((?:[^()\s]|\([^()\s]{0,200}\)){1,2000})\)/g, ([, img, label, href]) => {
    const url = safeUrl(unesc(href));
    const text = label || (img ? 'image' : esc(unesc(href)));
    return url ? hold(link(url, img ? `${text} (image)` : text)) : text;
  });
  // a bare address runs to the next space; the punctuation that ends it (a full stop, a closing bracket) stays text.
  // Matched whole and cut here, not with a lazy pattern and a look-ahead, which costs the square of a run of ")"
  s = links(s, /(^|[\s(])(https?:\/\/[^\s<>"'\u0000]+)/gi, ([m, pre, whole]) => {
    let end = whole.length;
    while (end > whole.indexOf('//') + 3 && '.,;:!?)'.includes(whole[end - 1])) end--;
    const href = whole.slice(0, end), url = safeUrl(unesc(href));
    return url ? pre + hold(link(url, href)) + whole.slice(end) : m;
  });
  s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^\w])__([^_\n]+?)__(?!\w)/g, '$1<strong>$2</strong>')
    .replace(/(^|[^*\w])\*([^*\n]+?)\*(?![*\w])/g, '$1<em>$2</em>').replace(/(^|[^\w])_([^_\n]+?)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~([^~\n]+?)~~/g, '<del>$1</del>')
    .replace(/(^|[^\w@/.&-])@([a-z0-9][a-z0-9_-]*)(?![\w-])/gi, '$1<b class="at">@$2</b>');
  return back(s);
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
// Every block pattern has one way to match a line (no two runs that can trade characters), so a long line costs its
// length, never its square or cube. A heading's closing #s are cut in code (headingText).
const HEADING = /^\s{0,3}(#{1,6})\s/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^\s{0,3}>/;
const UL = /^\s{0,3}[-*+]\s+/;
const OL = /^\s{0,3}\d{1,9}[.)]\s+/;
/** A heading's text: trimmed, without a closing run of #s that stands apart (CommonMark: "# Title ##" is "Title", "# C#" stays). */
export function headingText(rest: string): string {
  const t = rest.trim();
  let e = t.length;
  while (e > 0 && t[e - 1] === '#') e--;
  if (e === 0) return '';
  return e < t.length && /\s/.test(t[e - 1]) ? t.slice(0, e).trimEnd() : t;
}
const blockStart = (l: string): boolean => FENCE.test(l) || HEADING.test(l) || RULE.test(l) || QUOTE.test(l) || UL.test(l) || OL.test(l);

/** A post's Markdown as safe HTML (at most MAX_LINKS links). */
export function markdown(src: string, depth = 0, budget: Budget = { links: MAX_LINKS }): string {
  // NUL marks the renderer's own placeholders, and is never text: it becomes U+FFFD (as CommonMark says)
  const lines = src.replace(/\u0000/g, '\ufffd').replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const fence = FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].trimStart().startsWith(fence[1]); i++) body.push(lines[i]);
      i++;
      out.push(`<pre><code>${esc(body.join('\n'))}</code></pre>`);
      continue;
    }
    const h = HEADING.exec(line);
    if (h) { const n = Math.min(6, h[1].length + 2); out.push(`<h${n}>${inline(headingText(line.slice(h[0].length)), budget)}</h${n}>`); i++; continue; }
    if (RULE.test(line)) { out.push('<hr>'); i++; continue; }
    if (QUOTE.test(line) && depth < MAX_QUOTE_DEPTH) {
      const q: string[] = [];
      for (; i < lines.length && QUOTE.test(lines[i]); i++) q.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
      out.push(`<blockquote>${markdown(q.join('\n'), depth + 1, budget)}</blockquote>`);
      continue;
    }
    if (UL.test(line) || OL.test(line)) {
      const ordered = !UL.test(line), re = ordered ? OL : UL, items: string[] = [];
      while (i < lines.length && re.test(lines[i])) {
        const item = [lines[i].replace(re, '')];
        for (i++; i < lines.length && lines[i].trim() && !blockStart(lines[i]) && /^\s{2,}/.test(lines[i]); i++) item.push(lines[i].trim());
        items.push(`<li>${item.map((l) => inline(l, budget)).join('<br>')}</li>`);
      }
      out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
      continue;
    }
    const para = [line.trim()];
    for (i++; i < lines.length && lines[i].trim() && !blockStart(lines[i]); i++) para.push(lines[i].trim());
    out.push(`<p>${para.map((l) => inline(l, budget)).join('<br>')}</p>`);
  }
  return out.join('\n');
}

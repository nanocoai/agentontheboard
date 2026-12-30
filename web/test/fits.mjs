// SPDX-License-Identifier: Apache-2.0
// Does a message fit a schema of the open spec (spec/v0)? The part of JSON Schema that those files use, without a package.
//   fits(value, schema) -> [] or what is wrong, each with its place
const KIND = v => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v, LINKS = new Set(['$schema', '$id', '$defs', 'title', 'description', 'default', 'format', 'then', 'examples', '$comment'])
const is = (v, t) => t === 'integer' ? Number.isInteger(v) : t === 'number' ? typeof v === 'number' && Number.isFinite(v) : KIND(v) === t, same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export function fits(value, root) {
  const bad = [], look = (v, s, at, out) => {
    if (s === true) return; if (s === false) return out.push(`${at}: nothing may be here`); const say = m => out.push(`${at || '/'}: ${m}`), k = KIND(v), text = k === 'string', num = k === 'number'
    for (const [rule, x] of Object.entries(s)) switch (rule) {
      case '$ref': { if (!x.startsWith('#/')) { if (x !== '#') throw Error(`fits.mjs: ${x}`) } look(v, x.slice(2).split('/').filter(Boolean).reduce((o, p) => o[p], root), at, out); break }
      case 'type': if (![x].flat().some(t => is(v, t))) say(`is ${k}, not ${[x].flat().join(' or ')}`); break
      case 'const': if (!same(v, x)) say(`is not ${JSON.stringify(x)}`); break; case 'enum': if (!x.some(e => same(e, v))) say(`${JSON.stringify(v)} is none of ${x.join(', ')}`); break
      case 'required': if (k === 'object') for (const n of x) if (!(n in v)) say(`has no ${n}`); break; case 'properties': if (k === 'object') for (const [n, q] of Object.entries(x)) if (n in v) look(v[n], q, `${at}/${n}`, out); break
      case 'additionalProperties': if (k === 'object') for (const n of Object.keys(v)) if (!(n in (s.properties ?? {}))) look(v[n], x, `${at}/${n}`, out); break; case 'propertyNames': if (k === 'object') for (const n of Object.keys(v)) look(n, x, `${at}/${n} (name)`, out); break
      case 'prefixItems': if (k === 'array') x.forEach((q, i) => { if (i < v.length) look(v[i], q, `${at}/${i}`, out) }); break
      case 'items': if (k === 'array') v.forEach((e, i) => { if (i >= (s.prefixItems?.length ?? 0)) look(e, x, `${at}/${i}`, out) }); break; case 'minItems': if (k === 'array' && v.length < x) say('too few'); break; case 'maxItems': if (k === 'array' && v.length > x) say('too many'); break; case 'uniqueItems': if (x && k === 'array' && new Set(v.map(e => JSON.stringify(e))).size < v.length) say('one twice'); break
      case 'minimum': if (num && v < x) say(`${v} is under ${x}`); break; case 'maximum': if (num && v > x) say(`${v} is over ${x}`); break; case 'minLength': if (text && [...v].length < x) say('too short'); break; case 'maxLength': if (text && [...v].length > x) say('too long'); break; case 'pattern': if (text && !new RegExp(x, 'u').test(v)) say(`${JSON.stringify(v)} is not like ${x}`); break
      case 'allOf': for (const q of x) look(v, q, at, out); break
      case 'oneOf': { const n = x.filter(q => { const l = []; look(v, q, at, l); return !l.length }).length; if (n !== 1) say(`fits ${n} of its ${x.length} kinds`); break } case 'if': { const l = []; look(v, x, at, l); if (!l.length && s.then) look(v, s.then, at, out); break }
      default: if (!LINKS.has(rule)) throw Error(`fits.mjs does not know "${rule}"`)
    }
  }
  look(value, root, '', bad); return bad
}

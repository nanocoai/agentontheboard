// The WebSocket close codes a server sends, read from its code with TypeScript's parser, for the tests that check them
// against spec/docs/transport.md: live-sock.test.ts for the server's own, and the hosted worlds' static test for the
// World's (which closes through a function of its own).
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';

/** The codes of every close call in the TypeScript files under `dir` (tests, type declarations and folders whose name
 *  starts with a dot aside: tools' own, such as wrangler's): a `.close(` whose first argument is not a function, and a
 *  call of a function named in `wrappers` (a function that closes a socket for its caller), whose code is the argument
 *  at the index given. A code is read as a number, a const of the file (or a property of a const object of them), or
 *  either side of a `?:`, on whatever line of the call. A call whose code it cannot read is in `unread`, as file and
 *  call. `reasons`: each code with the text it is sent with, where that is written in the call (the next argument). */
export function closeCodes(dir: string, wrappers: Readonly<Record<string, number>> = {}): { codes: Set<string>; unread: string[]; reasons: Array<[code: string, reason: string]> } {
  const codes = new Set<string>(), unread: string[] = [], reasons: Array<[string, string]> = [];
  const files = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.endsWith('.d.ts') && !f.split(sep).some((p) => p.startsWith('.'))).sort();
  for (const f of files) {
    const file = join(dir, f), src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const consts = new Map<string, ts.Expression>();
    const findConsts = (n: ts.Node): void => {
      if (ts.isVariableDeclarationList(n) && n.flags & ts.NodeFlags.Const) for (const d of n.declarations) if (ts.isIdentifier(d.name) && d.initializer) consts.set(d.name.text, d.initializer);
      ts.forEachChild(n, findConsts);
    };
    findConsts(src);
    const plain = (e: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e) ? plain(e.expression) : e);
    const values = (x: ts.Expression, depth = 0): string[] | null => {
      const e = plain(x);
      if (depth > 8) return null;
      if (ts.isNumericLiteral(e)) return [e.text];
      if (ts.isConditionalExpression(e)) { const a = values(e.whenTrue, depth + 1), b = values(e.whenFalse, depth + 1); return a && b ? [...a, ...b] : null; }
      if (ts.isIdentifier(e)) { const v = consts.get(e.text); return v ? values(v, depth + 1) : null; }
      if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression)) {
        const obj = consts.get(e.expression.text), o = obj && plain(obj);
        const p = o && ts.isObjectLiteralExpression(o) ? o.properties.find((q) => ts.isPropertyAssignment(q) && q.name.getText(src) === e.name.text) : undefined;
        return p && ts.isPropertyAssignment(p) ? values(p.initializer, depth + 1) : null;
      }
      return null;
    };
    /** The index of the code argument when `n` is a close call. */
    const codeAt = (n: ts.CallExpression): number | undefined => {
      const callee = n.expression, name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
      if (Object.hasOwn(wrappers, name)) return wrappers[name];
      return ts.isPropertyAccessExpression(callee) && name === 'close' ? 0 : undefined;
    };
    const visit = (n: ts.Node): void => {
      const at = ts.isCallExpression(n) ? codeAt(n) : undefined, call = n as ts.CallExpression;
      const code = at === undefined ? undefined : call.arguments[at];
      // a function is a server's close callback (server.close(() => ...)), not a code
      if (code && !ts.isArrowFunction(plain(code)) && !ts.isFunctionExpression(plain(code))) {
        const v = values(code), reason = call.arguments[at! + 1] && plain(call.arguments[at! + 1]);
        if (v) {
          for (const c of v) codes.add(c);
          if (reason && ts.isStringLiteralLike(reason)) for (const c of v) reasons.push([c, reason.text]);
        } else unread.push(`${relative(dir, file)}: ${n.getText(src).replace(/\s+/g, ' ')}`);
      }
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  return { codes, unread, reasons };
}

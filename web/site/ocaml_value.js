// Valeur d'une expression numérique écrite en OCaml, et valeurs nommées du modèle
// (« let pas = longueur /. float (trous + 1) in ») : on les tape dans une cote comme un paramètre.
import { visibleAt } from './part_defs.js';

const TOKEN = /\s*(?:(\d[\d_]*(?:\.\d*)?(?:[eE][-+]?\d+)?)|((?:Float\.)?[a-z_][\w']*)|(~?[-+]\.?|[*/]\.?|[()]))/gy;
const float = (v) => ({ v, int: false }), whole = (v) => ({ v, int: true });
const both = (f) => [2, (a, b) => a.int === b.int && { v: f(a.v, b.v), int: a.int }], real = (f) => [1, (a) => !a.int && float(f(a.v))], toFloat = [1, (a) => a.int && float(a.v)];
const FUNS = { float: toFloat, float_of_int: toFloat, 'Float.of_int': toFloat, min: both(Math.min), max: both(Math.max), 'Float.min': [2, (a, b) => !a.int && !b.int && float(Math.min(a.v, b.v))], 'Float.max': [2, (a, b) => !a.int && !b.int && float(Math.max(a.v, b.v))],
  int_of_float: [1, (a) => !a.int && whole(Math.trunc(a.v))], 'Float.to_int': [1, (a) => !a.int && whole(Math.trunc(a.v))], sqrt: real(Math.sqrt), cos: real(Math.cos), sin: real(Math.sin), tan: real(Math.tan), abs_float: real(Math.abs), 'Float.abs': real(Math.abs), 'Float.round': real((x) => Math.sign(x) * Math.round(Math.abs(x))) };
const OPS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };

// known : [{ name, value, integer }]. Rend { v, int } si le texte est une expression bien typée, sinon null.
export function ocamlValue(text, known) {
  const toks = []; let m; TOKEN.lastIndex = 0;
  const end = text.trimEnd().length; while (TOKEN.lastIndex < end) { m = TOKEN.exec(text); if (!m) return null; toks.push({ num: m[1], id: m[2], op: m[3] }); }
  let k = 0; const fail = () => { throw new SyntaxError(text); }, op = (...l) => l.includes(toks[k]?.op), starts = () => toks[k] && (toks[k].num || toks[k].id || op('('));
  const atom = () => {
    const t = toks[k++]; if (!t) fail();
    if (t.num) return { v: Number(t.num.replace(/_/g, '')), int: !/[.eE]/.test(t.num) };
    if (t.op === '(') { const r = sum(); if (!op(')')) fail(); k++; return r; }
    if (t.id === 'Float.pi') return float(Math.PI);
    const p = t.id && known.findLast((x) => x.name === t.id); if (!p) fail();
    return { v: p.value, int: !!p.integer };
  };
  const apply = () => {
    const f = !known.some((x) => x.name === toks[k]?.id) && Object.hasOwn(FUNS, toks[k]?.id ?? '') && FUNS[toks[k].id];
    let r; if (f) { k++; const args = []; while (args.length < f[0]) args.push(atom()); r = f[1](...args); } else r = atom();
    if (!r || starts()) fail(); return r;
  };
  const unary = () => { if (!op('-', '-.', '~-', '~-.', '+', '+.')) return apply(); const o = toks[k++].op, lit = toks[k]?.num, r = unary(); if (o.endsWith('.') ? r.int : !r.int && !lit) fail(); return o.includes('-') ? { ...r, v: -r.v } : r; };
  const chain = (next, ops) => () => {
    let a = next();
    while (op(...ops)) { const o = toks[k++].op, b = next(), int = !o.endsWith('.'); if (a.int !== int || b.int !== int) fail(); const v = OPS[o[0]](a.v, b.v); a = { v: int ? Math.trunc(v) : v, int }; }
    return a;
  };
  const sum = chain(chain(unary, ['*', '*.', '/', '/.']), ['+', '+.', '-', '-.']);
  try { const r = sum(); return k === toks.length && Number.isFinite(r.v) ? r : null; } catch (e) { if (e instanceof SyntaxError) return null; throw e; }
}

// Paramètres, et valeurs nommées qui se lisent à la position at du code.
export function namedValues(code, at, params) {
  const out = [...params], seen = [...visibleAt(code, at).values()].sort((a, b) => a.start - b.start);
  for (const b of seen) {
    if (b.ext === 'param') continue;
    const r = !b.fn && !b.ext && !b.star && ocamlValue(code.slice(b.from, b.to), out), k = out.findIndex((p) => p.name === b.id); if (k >= 0) out.splice(k, 1); // le nom est repris
    if (r) out.push({ name: b.id, value: r.v, integer: r.int });
  }
  return out;
}

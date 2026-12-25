// Étapes d'une pièce : celles dont sa forme se sert, où qu'elles soient écrites. L'éditeur écrit les
// étapes juste avant leur pièce ; une personne déclare souvent toutes ses pièces à la fin.
import { bindings, partDefs, original, lineOf, spine, visibleAt } from './part_defs.js';

// Lignes entre la définition de pièce précédente (ou le début de model) et la sienne.
export function regionOf(code, d) {
  const defs = partDefs(code), prev = defs.filter((x) => x.start < d.start).at(-1), m = /^let model\b[^\n]*=\s*\n/m.exec(code);
  return { from: prev ? code.indexOf('\n', prev.end) + 1 : m ? m.index + m[0].length : 0, to: d.start };
}
// Liaisons (Set) dont dépend la définition de d, de proche en proche ; un nom repris désigne la dernière écrite avant.
export function needs(code, d) {
  const all = bindings(code), own = original(partDefs(code), d), seen = new Set(), todo = [own.binding];
  while (todo.length) {
    const b = todo.pop();
    for (const w of new Set(b.words.map((x) => x.t))) {
      const x = /^[a-z_]/.test(w) && all.filter((y) => y.id === w && y.start < b.start).at(-1);
      if (x && !seen.has(x)) { seen.add(x); todo.push(x); }
    }
  }
  return seen;
}
// Étapes (parmi names) dont dépend le solide de la pièce d.
export const stepsOf = (code, d, names) => new Set([...needs(code, d)].filter((b) => b.ext && b.ext !== 'param' && names.includes(b.id)).map((b) => b.id));

const step = (b) => b.group.to != null && b.ext && b.ext !== 'param';
// { from, to } (où s'écrivent ses étapes), has(i) (ce qui est écrit en i est à elle), at (ses liaisons),
// only (celles qui ne servent qu'à elle). Une étape qui sert à plusieurs pièces reste à celle qu'elle précède, sauf si les
// pièces sont déclarées ensemble, à la fin : elle est alors à toutes celles qui s'en servent.
let memo = { code: null };
export function scopeOf(code, d) {
  if (memo.code !== code) memo = { code, of: new Map() };
  if (memo.of.has(d.id)) return memo.of.get(d.id);
  const r = regionOf(code, d), defs = partDefs(code), o = original(defs, d), inside = (b) => b.start >= r.from && b.start < r.to;
  const mine = new Set([...needs(code, d)].filter((b) => b.ext !== 'param')), others = new Set(defs.filter((x) => x.id !== d.id && original(defs, x) !== o).flatMap((x) => [...needs(code, x)]));
  const only = [...mine].filter((b) => !others.has(b)), apart = only.some((b) => step(b) && !inside(b)) || !bindings(code).some((b) => step(b) && inside(b));
  const at = bindings(code).filter((b) => (inside(b) && (mine.has(b) || !others.has(b))) || (mine.has(b) && (apart || !others.has(b))));
  const lines = at.map((b) => [lineOf(code, b.start), lineOf(code, b.to)]);
  const s = { ...r, at, only, has: (i) => (i >= r.from && i < r.to && !bindings(code).some((b) => i >= b.start && i < b.to)) || at.some((b) => i >= b.start && i < b.to), hasLine: (n) => lines.some(([a, b]) => n >= a && n <= b) };
  memo.of.set(d.id, s); return s;
}

// Journal tel qu'on peut le nommer à la position at. Une étape écrite dans une fonction (ou après at) y reste, au
// même rang, mais marquée hidden et sans ses faces : la citer ne compilerait pas. Si « let* x = f … » reçoit
// l'étape que f rend, elle est ajoutée à la fin sous le nom x.
export function nameable(code, journal, at) {
  if (!journal?.features) return journal;
  const seen = visibleAt(code, at), all = bindings(code), on = (b, f) => f.loc.line >= lineOf(code, b.start) && f.loc.line <= lineOf(code, b.to);
  const from = (f) => (f.loc ? all.filter((b) => b.id === f.name && b.ext && on(b, f)).at(-1) : null);
  const features = journal.features.map((f) => { const b = from(f); return !b || seen.get(b.id) === b ? f : { ...f, hidden: true, faces: null, rounds: null }; });
  for (const x of seen.values()) {
    const w = x.star ? spine(x.words) : [], g = w.length && all.filter((b) => b.fn && b.id === w[0].t && b.start < x.start).at(-1), out = g && /\breturn\s+([a-z_][\w']*)$/.exec(code.slice(g.from, g.to))?.[1];
    const made = out ? journal.features.filter((f) => f.name === out && f.loc && on(g, f)) : [];
    if (made.length === 1) features.push({ ...made[0], name: x.id }); // appelée deux fois : on ne sait pas laquelle
  }
  return { ...journal, features };
}

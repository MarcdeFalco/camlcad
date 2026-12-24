// Esquisse écrite ou retouchée dans le code, rouverte à la souris. L'éditeur part de ce que
// l'esquisse a dessiné en s'évaluant (journal, voir Cad.Drawn), pas de son texte ; le worker
// (Sketch_patch) reporte ensuite dans le code les seules retouches faites ici, et refuse, en disant
// pourquoi, ce qui ne peut pas s'y écrire. Chaque élément garde donc son rang d'origine (ed.trace).
import { fromSolver } from './sketch_angle.js';
import { loopPoints } from './sketch_arcs.js';
import { key } from './sketch_cycles.js';
import { sameTopology } from './face_names.js';

const SORTS = ['p', 'l', 'c', 'a', 'e'];

// Esquisse du journal → structures de l'éditeur (sketch.js). args : texte des valeurs dans le code.
export function fromJournal(s, args = []) {
  const pts = s.points.map(([x, y, fixed]) => ({ x, y, fixed })), lines = s.lines.map((l) => [...l]), disks = new Set(s.disks);
  const circles = s.circles.map(([c, r], i) => ({ c, r, ...(disks.has(i) ? {} : { guide: true }) })); // tracé, mais hors de la région
  const arcs = s.arcs.map(([c, a, b, e]) => ({ c, a, b, ...(e == null ? {} : { e }) })), ellipses = s.ellipses.map(([c, a, ry]) => ({ c, a, ry }));
  const loops = structuredClone(s.loops), ed = { pts, lines, circles, arcs, ellipses };
  // Contour de points sans lignes (« loop [ a; b; c ] ») : ses côtés se voient et se cotent quand même.
  const has = new Set(lines.map(([a, b]) => key(a, b))), own = lines.length;
  for (const l of loops) for (const [a, b] of straight(ed, l)) if (!has.has(key(a, b))) { has.add(key(a, b)); lines.push([a, b]); }
  const cons = s.constraints.flatMap(([kind, refs, value], o) => {
    if (kind === 'fix') return []; // le point est déjà fixe
    const expr = args[o] != null && !/^\(?-?[\d._]+(e[-+]?\d+)?\)?$/i.test(args[o].trim()) ? bare(args[o].trim()) : null;
    return [fromSolver({ kind, refs: [...refs], ...(value == null ? {} : { value }), ...(expr ? { expr } : {}), o }, lines)];
  });
  return { pts, lines, circles, arcs, ellipses, cons, loops, own };
}
// Expression sans ses parenthèses extérieures.
function bare(e) {
  if (!e.startsWith('(') || !e.endsWith(')')) return e;
  let d = 0;
  for (let i = 0; i < e.length - 1; i++) { if (e[i] === '(') d++; if (e[i] === ')' && --d === 0) return e; }
  return e.slice(1, -1);
}
// Côtés droits d'un contour : entre deux points qui se suivent, ou du bout d'une courbe à un point.
function straight(ed, l) {
  const ends = (it) => (typeof it === 'number' ? [it, it] : it.s ? [it.s[0], it.s.at(-1)] : it.a != null ? [ed.arcs[it.a].a, ed.arcs[it.a].b] : [ed.arcs[it.r].b, ed.arcs[it.r].a]);
  return l.map((it, i) => [ends(it)[1], ends(l[(i + 1) % l.length])[0]]).filter(([a, b]) => a !== b);
}

// Rangs d'origine au moment d'ouvrir, à joindre à ed.trace.
export const startRanks = (data) => ({
  li: data.lines.map((_, i) => (i < data.own ? i : null)), ghost: data.lines.map((_, i) => i >= data.own),
  c: data.circles.map((_, i) => i), a: data.arcs.map((_, i) => i), e: data.ellipses.map((_, i) => i),
});

const rank = (ed, k, i) => ed.trace[k === 'l' ? 'li' : k][i] ?? -1;
// Ce que le worker doit savoir pour reporter l'esquisse dans son code.
export function sourceOf(ed) {
  const s = ed.source, n = { p: ed.pts, l: ed.lines, c: ed.circles, a: ed.arcs, e: ed.ellipses };
  const inLoop = new Set(ed.loops.flatMap((l) => { const q = loopPoints(ed, l); return q.map((p, i) => key(p, q[(i + 1) % q.length])); }));
  return {
    name: s.name, code: s.code, ...Object.fromEntries(SORTS.map((k) => [k, n[k].map((_, i) => rank(ed, k, i))])), k: ed.cons.map((c) => c.o ?? -1),
    ghosts: ed.lines.flatMap(([a, b], i) => (ed.trace.ghost[i] && inLoop.has(key(a, b)) ? [i] : [])), guides: ed.circles.flatMap((c, i) => (c.guide ? [i] : [])),
  };
}
// Rien d'ajouté ni d'ôté au tracé : les contours du code valent encore, sans nouvelle découpe.
export const sameDrawing = (ed) => sameTopology(ed.trace) && SORTS.every((k) => ({ p: ed.pts, l: ed.lines, c: ed.circles, a: ed.arcs, e: ed.ellipses })[k].every((_, i) => rank(ed, k, i) >= 0 || (k === 'l' && ed.trace.ghost[i])));

// Nom d'un élément dans le code, ou null.
export const codeName = (ed, k, i) => (ed.source ? ed.source.names[k]?.[rank(ed, k, i)] ?? null : null);
// Élément fabriqué par une fonction ou une boucle du code : dessiné en gris, sans prise directe.
export const madeByCode = (ed, k, i) => !!ed.source && rank(ed, k, i) >= 0 && codeName(ed, k, i) == null;

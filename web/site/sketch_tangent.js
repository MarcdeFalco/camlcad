// Arc tangent (Black Book ch. 2, Tangent Arc) : partant du bout d'une ligne ou d'un arc, un arc
// qui le prolonge sans cassure et finit au point cliqué (ou au rayon tapé, du côté du curseur).
// Un arc est { c, a, b } parcouru de a vers b dans le sens trigonométrique.

import { axisSnap } from './sketch_snap.js';

const add = (ed, x, y) => (ed.pts.push({ x, y, fixed: false }), ed.pts.length - 1);
const cons = (ed, kind, refs, value) => ed.cons.push(value === undefined ? { kind, refs } : { kind, refs, value });
const unit = (x, y) => { const n = Math.hypot(x, y) || 1; return { x: x / n, y: y / n }; };

// Direction dans laquelle on quitte la courbe qui finit en a : { dir, line } ou { dir, arc }, ou
// null. Un arc l'emporte sur une ligne (l'arc tangent suit souvent un autre arc tangent).
export function tangentAt(ed, a) {
  const P = ed.pts[a];
  for (let k = ed.arcs.length - 1; k >= 0; k--) {
    const { c, a: s, b: e } = ed.arcs[k];
    if (s !== a && e !== a) continue;
    const C = ed.pts[c], rx = P.x - C.x, ry = P.y - C.y;
    return { dir: e === a ? unit(-ry, rx) : unit(ry, -rx), arc: k }; // fin : sens trigonométrique ; début : à rebours
  }
  for (let l = ed.lines.length - 1; l >= 0; l--) {
    const [p, q] = ed.lines[l];
    if (p !== a && q !== a) continue;
    const O = ed.pts[p === a ? q : p];
    return { dir: unit(P.x - O.x, P.y - O.y), line: l };
  }
  return null;
}

// Géométrie de l'arc partant de A dans la direction d, passant par q (ou de rayon R, du côté
// de q) : { C, r, end, left } (left : il tourne à gauche, sens trigonométrique), ou null.
export function tangentGeom(A, d, q, R = null) {
  const n = { x: -d.y, y: d.x }, w = { x: q.x - A.x, y: q.y - A.y }, wn = w.x * n.x + w.y * n.y;
  if (Math.abs(wn) < 1e-9) return null;
  const left = wn > 0, r = R ?? (w.x * w.x + w.y * w.y) / (2 * Math.abs(wn));
  if (!(r > 1e-9)) return null;
  const s = left ? 1 : -1, C = { x: A.x + s * r * n.x, y: A.y + s * r * n.y };
  const u = unit(q.x - C.x, q.y - C.y), end = R == null ? { x: q.x, y: q.y } : { x: C.x + r * u.x, y: C.y + r * u.y };
  return { C, r, end, left };
}

// Points de l'arc (élastique), de A à la fin.
export function tangentRubber(ed, a, q) {
  const t = tangentAt(ed, a), A = ed.pts[a];
  const g = t && tangentGeom(A, t.dir, q);
  if (!g) return [A, q];
  const TAU = 2 * Math.PI, a0 = Math.atan2(A.y - g.C.y, A.x - g.C.x), a1 = Math.atan2(g.end.y - g.C.y, g.end.x - g.C.x);
  const span = g.left ? (((a1 - a0) % TAU) + TAU) % TAU : -((((a0 - a1) % TAU) + TAU) % TAU);
  return Array.from({ length: 41 }, (_, k) => ({ x: g.C.x + g.r * Math.cos(a0 + (span * k) / 40), y: g.C.y + g.r * Math.sin(a0 + (span * k) / 40) }));
}

// Crée l'arc tangent en a, jusqu'à q (point accroché) ou de rayon R (fin du côté du curseur) ;
// tangence contrainte (ligne : tangent_arc ; arc : centres et point commun alignés, sur une
// ligne de construction). Rend l'indice de l'arc, ou -1.
export function tangentArc(ed, a, q, R = null) {
  const t = tangentAt(ed, a);
  if (!t) return -1;
  const n0 = ed.pts.length, nc = ed.cons.length, b0 = R == null ? ed.pointAt(q) : null; // fin accrochée d'abord, l'arc passe par elle
  const g = tangentGeom(ed.pts[a], t.dir, b0 == null ? q : ed.pts[b0], R);
  if (!g || b0 === a) { ed.pts.length = n0; ed.cons.length = nc; return -1; }
  // Rayon tapé, fin près d'un axe du repère : la fin sur l'axe (le cercle coupe l'axe au plus près).
  const ax = R != null && axisSnap(ed, g.end);
  if (ax) {
    const onX = ax.cons[0][0] === 'vdistance', u = onX ? g.C.y : g.C.x, h = R * R - u * u;
    if (h >= 0) { const v = Math.sqrt(h), base = onX ? g.C.x : g.C.y, w = [base - v, base + v].sort((p, q) => Math.abs(p - (onX ? g.end.x : g.end.y)) - Math.abs(q - (onX ? g.end.x : g.end.y)))[0]; g.end = onX ? { x: w, y: 0 } : { x: 0, y: w }; }
  }
  const near = R != null && !ax && ed.nearest(g.end); // rayon tapé, fin sur un point existant (le bout d'une ligne) : ce point
  const b = b0 ?? (near && near.kind === 'p' && near.i !== a ? near.i : add(ed, g.end.x, g.end.y));
  if (ax && b0 == null) cons(ed, ax.cons[0][0], [ax.cons[0][1], b], 0);
  const c = add(ed, g.C.x, g.C.y), k = ed.arcs.push(g.left ? { c, a, b } : { c, a: b, b: a }) - 1;
  ed.openArcs = new Set([...(ed.openArcs ?? []), k]); // arc de profil (contour à refermer)
  if (t.line != null) cons(ed, 'tangent_arc', [t.line, k]);
  else { const l = ed.lines.push([ed.arcs[t.arc].c, c]) - 1; cons(ed, 'on_line', [a, l]); }
  if (R != null) cons(ed, 'arc_radius', [k], R);
  return k;
}

// Points d'intérêt où le curseur s'accroche en esquisse, comme dans un modeleur : origine du
// plan, milieux de lignes, intersections de deux courbes (lignes, cercles, arcs), sommets de
// la face d'appui ou de la pièce projetée. Les points existants (extrémités, centres) passent
// avant ; les points quelconques sur une courbe viennent après (inferPoint). Le point posé
// garde le lien : fixe à l'origine, milieu de la ligne, « sur la ligne » ou « sur le cercle »
// de chaque courbe à une intersection.
import { faceVertex } from './sketch_tools.js';
import { cornerCode } from './face_names.js';
import { arcGeo, circleGeo, ellipseGeo, freeOvals, angleAt, pointOn, tangentPoints, lineTs, meet, ccwd, TAU } from './sketch_curves.js';

const onArc = (g, X) => { const t = ccwd(angleAt(g, X) - g.ta); return t <= g.span + 1e-6 || t > TAU - 1e-6; };

// Accroche sous le curseur q (coordonnées du plan) : { x, y, kind, cons } ou null.
// kind : 'origin' | 'inter' | 'mid' | 'quad' | 'tan' | 'face' | 'axis' ; cons : contraintes [kind, courbe ou point, valeur?] du point posé.
export function snapPoint(ed, q) {
  if (!q) return null;
  const t = ed.tol(), P = (i) => ed.pts[i], hits = [];
  const consider = (X, kind, cons = []) => { const d = Math.hypot(X.x - q.x, X.y - q.y); if (d < t) hits.push({ x: X.x, y: X.y, kind, cons, d }); };
  consider({ x: 0, y: 0 }, 'origin');
  const curves = [
    ...ed.lines.map(([a, b], i) => ({ l: i, A: P(a), B: P(b) })),
    ...ed.circles.map((_, i) => ({ c: i, g: circleGeo(ed, i) })),
    ...freeOvals(ed).map((i) => ({ e: i, g: ellipseGeo(ed, i) })),
    ...ed.arcs.map((_, k) => ({ k, g: arcGeo(ed, k) })),
  ];
  for (const u of curves) if (u.l != null) consider({ x: (u.A.x + u.B.x) / 2, y: (u.A.y + u.B.y) / 2 }, 'mid', [['midpoint', u.l]]); // milieu d'une ligne
  // Quadrants d'un cercle (haut, bas, gauche, droite) : sur le cercle, aligné sur le centre.
  ed.circles.forEach((c, i) => {
    const C = P(c.c);
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) consider({ x: C.x + dx * c.r, y: C.y + dy * c.r }, 'quad', [['on_circle', i], [dx ? 'vdistance' : 'hdistance', c.c, 0]]);
  });
  // Ellipse : bouts des axes (alignés sur le centre si les axes sont ceux du plan) et, quand on
  // tire une ligne, points où elle lui est tangente (la ligne posée le restera, voir polyClick).
  const from = ed.tool === 'poly' && ed.chain ? P(ed.chain[ed.chain.length - 1]) : null;
  for (const i of freeOvals(ed)) {
    const g = ellipseGeo(ed, i), c = ed.ellipses[i].c;
    for (const k of [1, 2, 3]) { const X = pointOn(g, (k * Math.PI) / 2), dx = Math.abs(X.x - g.C.x) < 1e-6, dy = Math.abs(X.y - g.C.y) < 1e-6; consider(X, 'quad', [['on_ellipse', i], ...(dx || dy ? [[dx ? 'hdistance' : 'vdistance', c, 0]] : [])]); }
    if (from) for (const X of tangentPoints(g, from)) consider(X, 'tan', [['on_ellipse', i]]);
  }
  const tag = (u) => (u.l != null ? [['on_line', u.l]] : u.c != null ? [['on_circle', u.c]] : u.e != null ? [['on_ellipse', u.e]] : []);
  const keep = (u, X) => u.k == null || onArc(u.g, X);
  for (let i = 0; i < curves.length; i++) for (let j = i + 1; j < curves.length; j++) {
    const u = curves[i], v = curves[j];
    let xs = [];
    if (u.l != null && v.l != null) {
      const r = { x: u.B.x - u.A.x, y: u.B.y - u.A.y }, s = { x: v.B.x - v.A.x, y: v.B.y - v.A.y }, den = r.x * s.y - r.y * s.x;
      if (Math.abs(den) < 1e-12) continue;
      const w = { x: v.A.x - u.A.x, y: v.A.y - u.A.y }, a = (w.x * s.y - w.y * s.x) / den, b = (w.x * r.y - w.y * r.x) / den;
      if (a > 1e-6 && a < 1 - 1e-6 && b > 1e-6 && b < 1 - 1e-6) xs = [{ x: u.A.x + a * r.x, y: u.A.y + a * r.y }]; // croisement, pas un sommet commun
    } else if (u.l != null || v.l != null) {
      const L = u.l != null ? u : v, K = u.l != null ? v : u;
      xs = lineTs(L.A, L.B, K.g).map((s) => ({ x: L.A.x + s * (L.B.x - L.A.x), y: L.A.y + s * (L.B.y - L.A.y) })).filter((X) => keep(K, X));
    } else {
      xs = meet(u.g, v.g).filter((X) => keep(u, X) && keep(v, X));
    }
    for (const X of xs) consider(X, 'inter', [...tag(u), ...tag(v)]);
  }
  // Croisement au milieu de deux lignes : le même point, l'intersection l'emporte (liée aux deux).
  hits.sort((a, b) => (Math.abs(a.d - b.d) < 1e-6 ? (b.kind === 'inter') - (a.kind === 'inter') : a.d - b.d));
  if (hits.length) return hits[0];
  const f = faceVertex(ed, q);
  if (f) return { ...f, kind: 'face', cons: [] };
  if (ed.nearest(q)) return null;
  // Dans le vide, près d'un axe du repère : tenu dessus si l'esquisse a son origine, sinon posé (une cote peut l'en écarter).
  const a = axisSnap(ed, q);
  const grid = document.getElementById('snap-grid')?.checked, free = (v) => (grid ? Math.round(v) : v); // le long de l'axe : au millimètre, comme dans le vide
  if (a) return { ...a, kind: 'axis' };
  const ax = Math.abs(q.x) < t / 2, ay = Math.abs(q.y) < t / 2;
  return ax || ay ? { x: ax ? 0 : free(q.x), y: ay ? 0 : free(q.y), kind: 'axis', cons: [] } : null;
}

// Axes du repère (le x et le y projetés d'un modeleur), en dernier recours (rien d'autre sous le
// curseur), et seulement si l'esquisse a déjà son point fixe à l'origine : le point posé garde
// le y (axe x) ou le x (axe y) de l'origine, et l'autre cote suit la grille si elle accroche. Rend { x, y, cons: [[kind, origine, 0]] } ou null.
export function axisSnap(ed, q) {
  if (!q) return null;
  const o = ed.pts.findIndex((p) => p.fixed && Math.hypot(p.x, p.y) < 1e-9);
  if (o < 0) return null;
  const on = document.getElementById('snap-grid')?.checked, free = (v) => (on ? Math.round(v) : v);
  const t = ed.tol() * 0.6, ax = Math.abs(q.x), ay = Math.abs(q.y);
  if (ay < t && ay <= ax) return { x: free(q.x), y: 0, cons: [['vdistance', o, 0]] };
  if (ax < t) return { x: 0, y: free(q.y), cons: [['hdistance', o, 0]] };
  return null;
}

// Second clic d'un outil (coin opposé, rayon…) : au millimètre si la grille accroche et que rien
// d'autre n'est sous le curseur.
export function gridPoint(ed, q) {
  if (!q || !document.getElementById('snap-grid')?.checked || ed.nearest(q) || snapPoint(ed, q)) return q;
  return { x: Math.round(q.x), y: Math.round(q.y) };
}

// Point accroché à un sommet de la face d'appui (plan « Face.on ») : libre, mais placé par
// deux écarts à l'origine écrits « Face.point_x / point_y feature "face" "p3" » (il suit la face
// quand un paramètre l'allonge ou la déplace). Rend son indice, ou null.
export function faceCornerPoint(ed, v) {
  const fc = ed.faceCorners, i = fc ? fc.pts.findIndex((p) => Math.hypot(p.x - v.x, p.y - v.y) < 1e-2) : -1;
  if (i < 0) return null;
  let o = ed.pts.findIndex((p) => p.fixed && Math.hypot(p.x, p.y) < 1e-9);
  if (o < 0) o = ed.pts.push({ x: 0, y: 0, fixed: true }) - 1;
  const P = fc.pts[i], p = ed.pts.push({ x: P.x, y: P.y, fixed: false }) - 1;
  ed.cons.push({ kind: 'hdistance', refs: [o, p], value: P.x, expr: cornerCode(fc.face, 'x', i) }, { kind: 'vdistance', refs: [o, p], value: P.y, expr: cornerCode(fc.face, 'y', i) });
  return p;
}

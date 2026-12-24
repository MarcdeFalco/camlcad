// Congé entre deux courbes sans sommet commun (cercle et cercle, cercle et ligne, deux lignes
// écartées), comme dans un modeleur : clic sur la première, clic sur la seconde, rayon. Les
// clics choisissent la solution : celle dont les contacts en sont le plus près. Une ligne
// s'arrête au contact (elle est prolongée au besoin) ; un cercle reste entier et se coupe en
// régions à l'extrusion.
import { fillet } from './sketch_arcs.js';

const cons = (ed, kind, refs, value) => ed.cons.push(value === undefined ? { kind, refs } : { kind, refs, value });
const add = (ed, P) => ed.pts.push({ x: P.x, y: P.y, fixed: false }) - 1;
const dist = (P, Q) => Math.hypot(P.x - Q.x, P.y - Q.y);
const key = ([a, b]) => (a < b ? `${a},${b}` : `${b},${a}`);

// Lieux des centres d'un cercle de rayon r tangent à la courbe : droites ou cercles.
function loci(ed, { kind, i }, r) {
  if (kind === 'l') {
    const [A, B] = ed.lines[i].map((p) => ed.pts[p]), L = dist(A, B) || 1, u = { x: (B.x - A.x) / L, y: (B.y - A.y) / L };
    return [r, -r].map((s) => ({ P: { x: A.x - s * u.y, y: A.y + s * u.x }, u }));
  }
  const c = ed.circles[i], C = ed.pts[c.c];
  return [c.r + r, Math.abs(c.r - r)].filter((R) => R > 1e-6).map((R) => ({ C, R }));
}
function meet(a, b) {
  if (a.u && b.u) {
    const den = a.u.x * b.u.y - a.u.y * b.u.x; if (Math.abs(den) < 1e-9) return [];
    const t = ((b.P.x - a.P.x) * b.u.y - (b.P.y - a.P.y) * b.u.x) / den;
    return [{ x: a.P.x + t * a.u.x, y: a.P.y + t * a.u.y }];
  }
  if (b.u) return meet(b, a);
  if (a.u) {
    const w = { x: a.P.x - b.C.x, y: a.P.y - b.C.y }, m = w.x * a.u.x + w.y * a.u.y, disc = m * m - (w.x * w.x + w.y * w.y - b.R * b.R);
    return disc < 0 ? [] : [-1, 1].map((s) => { const t = -m + s * Math.sqrt(disc); return { x: a.P.x + t * a.u.x, y: a.P.y + t * a.u.y }; });
  }
  const d = dist(a.C, b.C); if (d < 1e-9 || d > a.R + b.R || d < Math.abs(a.R - b.R)) return [];
  const k = (a.R * a.R - b.R * b.R + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a.R * a.R - k * k)), u = { x: (b.C.x - a.C.x) / d, y: (b.C.y - a.C.y) / d };
  return [-1, 1].map((s) => ({ x: a.C.x + k * u.x - s * h * u.y, y: a.C.y + k * u.y + s * h * u.x }));
}
// Contact du cercle de centre O et de rayon r avec la courbe.
function contact(ed, { kind, i }, O, r) {
  if (kind === 'l') {
    const [A, B] = ed.lines[i].map((p) => ed.pts[p]), L2 = (B.x - A.x) ** 2 + (B.y - A.y) ** 2 || 1, t = ((O.x - A.x) * (B.x - A.x) + (O.y - A.y) * (B.y - A.y)) / L2;
    return { x: A.x + t * (B.x - A.x), y: A.y + t * (B.y - A.y) };
  }
  const c = ed.circles[i], C = ed.pts[c.c], d = dist(O, C) || 1;
  const T = [1, -1].map((s) => ({ x: C.x + (s * c.r * (O.x - C.x)) / d, y: C.y + (s * c.r * (O.y - C.y)) / d }));
  return Math.abs(dist(T[0], O) - r) < Math.abs(dist(T[1], O) - r) ? T[0] : T[1];
}

// Congé de rayon r entre les courbes A et B ({ kind: 'l' | 'c', i, q : point cliqué }).
// Rend null si fait, sinon un message.
export function filletCurves(ed, A, B, r) {
  let best = null;
  for (const a of loci(ed, A, r)) for (const b of loci(ed, B, r)) for (const O of meet(a, b)) {
    const T = [contact(ed, A, O, r), contact(ed, B, O, r)], cost = dist(T[0], A.q) + dist(T[1], B.q);
    if (dist(T[0], T[1]) > 1e-6 && (!best || cost < best.cost)) best = { O, T, cost };
  }
  if (!best) return 'Congé : aucun arc de ce rayon ne touche les deux courbes.';
  const c = add(ed, best.O), [t1, t2] = best.T.map((T) => add(ed, T));
  const ang = (T) => Math.atan2(T.y - best.O.y, T.x - best.O.x), TAU = 2 * Math.PI, sw = (((ang(best.T[1]) - ang(best.T[0])) % TAU) + TAU) % TAU;
  const f = ed.arcs.push(sw < Math.PI ? { c, a: t1, b: t2 } : { c, a: t2, b: t1 }) - 1;
  ed.openArcs = new Set([...(ed.openArcs ?? []), f]);
  [[A, t1], [B, t2]].forEach(([{ kind, i, q }, t]) => {
    if (kind === 'c') { // contact sur le cercle et sur la ligne des centres
      cons(ed, 'on_circle', [t, i]); cons(ed, 'on_line', [t, ed.lines.push([ed.circles[i].c, c]) - 1]);
      return;
    }
    // Ligne : le côté cliqué reste ; l'autre extrémité devient un point de sa droite.
    const [a, b] = ed.lines[i], T = ed.pts[t], pa = ed.pts[a], side = (P) => (P.x - T.x) * (pa.x - ed.pts[b].x) + (P.y - T.y) * (pa.y - ed.pts[b].y);
    const cut = side(q) > 0 ? b : a, old = key(ed.lines[i]);
    ed.lines[i] = cut === b ? [a, t] : [t, b];
    if (ed.openProfile) ed.openProfile = ed.openProfile.map((x) => (x === old ? key(ed.lines[i]) : x));
    for (const x of ed.cons) if (x.kind === 'length' && x.refs[0] === i) { x.kind = 'distance'; x.refs = [a, b]; }
    cons(ed, 'on_line', [cut, i]); cons(ed, 'tangent_arc', [i, f]);
  });
  cons(ed, 'arc_radius', [f], r);
  return null;
}

// Clic de l'outil Congé (ou Chanfrein) : un sommet entre deux lignes, sinon deux courbes.
export function filletClick(ed, q) {
  const ch = ed.tool === 'chamfer', ask = (o) => { ed.asking = { kind: ed.tool, label: ch ? 'Longueur du chanfrein' : 'Rayon du congé', value: ch ? 2 : 3, refs: [], ...o }; };
  const n = ed.nearest(q), first = ed.filletFrom; ed.filletFrom = null; ed.toolError = null;
  if (!n) { ed.sel = []; return; }
  if (n.kind === 'p') { ed.sel = [{ kind: 'p', i: n.i }]; ask({ refs: [n.i] }); return; }
  if (ch) return;
  if (n.kind === 'a') { ed.toolError = 'Congé : cliquez un sommet, une ligne ou un cercle.'; return; }
  const cur = { kind: n.kind, i: n.i, q };
  if (!first || (first.kind === cur.kind && first.i === cur.i)) { ed.filletFrom = cur; ed.sel = [{ kind: n.kind, i: n.i }]; return; }
  ed.sel = [first, cur].map(({ kind, i }) => ({ kind, i })); ask({ curves: [first, cur] });
}
export function filletApply(ed, { refs, value, curves }, chamfer) {
  if (!(Number.isFinite(value) && value > 0)) return 'Congé : rayon invalide.';
  return curves ? filletCurves(ed, ...curves, value) : fillet(ed, refs[0], value, chamfer);
}

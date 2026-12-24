// Géométrie des courbes d'une esquisse : cercles, ellipses et leurs arcs (sens trigonométrique).
// Un arc { c, a, b } est porté par un cercle ; avec e, par l'ellipse n° e (même centre c). Une
// géométrie g vaut { C, ta, span } avec { r } (cercle) ou { ux, uy, ra, rb } (ellipse : direction
// du grand axe et demi-axes). Dans le repère de l'ellipse, réduit à ses demi-axes, elle est le
// cercle unité : les droites restent des droites, les mêmes calculs servent aux deux.
export const TAU = 2 * Math.PI, ccwd = (x) => ((x % TAU) + TAU) % TAU;

export const circleGeo = (ed, i) => ({ C: ed.pts[ed.circles[i].c], r: ed.circles[i].r, ta: 0, span: TAU });
export function ellipseGeo(ed, i) {
  const e = ed.ellipses[i], C = ed.pts[e.c], A = ed.pts[e.a], ra = Math.hypot(A.x - C.x, A.y - C.y) || 1;
  return { C, ra, rb: e.ry, ux: (A.x - C.x) / ra, uy: (A.y - C.y) / ra, ta: 0, span: TAU };
}
// Coordonnées réduites (cercle unité), angle et point d'une courbe.
export function unit(g, P) {
  const x = P.x - g.C.x, y = P.y - g.C.y;
  return g.ra ? { x: (x * g.ux + y * g.uy) / g.ra, y: (y * g.ux - x * g.uy) / g.rb } : { x: x / g.r, y: y / g.r };
}
export const angleAt = (g, P) => { const u = unit(g, P); return Math.atan2(u.y, u.x); };
export function pointOn(g, th) {
  if (!g.ra) return { x: g.C.x + g.r * Math.cos(th), y: g.C.y + g.r * Math.sin(th) };
  const a = g.ra * Math.cos(th), b = g.rb * Math.sin(th); return { x: g.C.x + a * g.ux - b * g.uy, y: g.C.y + a * g.uy + b * g.ux };
}
// Écart signé de P à la courbe entière (au premier ordre pour une ellipse).
export function offCurve(g, P) {
  const u = unit(g, P), n = Math.hypot(u.x, u.y);
  if (!g.ra) return (n - 1) * g.r;
  return n < 1e-9 ? -Math.min(g.ra, g.rb) : ((n - 1) * n) / Math.hypot(u.x / g.ra, u.y / g.rb);
}
export function arcGeo(ed, k) {
  const { c, a, b, e } = ed.arcs[k], A = ed.pts[a], C = ed.pts[c];
  const g = e != null ? ellipseGeo(ed, e) : { C, r: Math.hypot(A.x - C.x, A.y - C.y) };
  g.ta = angleAt(g, A); g.span = ccwd(angleAt(g, ed.pts[b]) - g.ta) || TAU;
  return g;
}
// Ellipse entière (elle fait une région) : aucun arc ne la porte ; sinon elle n'est qu'un support.
export const ovalFree = (ed, i) => !ed.arcs.some((a) => a.e === i);
export const freeOvals = (ed) => (ed.ellipses ?? []).map((_, i) => i).filter((i) => ovalFree(ed, i));

// Paramètres t ∈ [lo, hi] où le segment [P, Q] coupe la courbe entière.
export function lineTs(P0, Q0, g, lo = 1e-6, hi = 1 - 1e-6) {
  const P = unit(g, P0), Q = unit(g, Q0), dx = Q.x - P.x, dy = Q.y - P.y, qa = dx * dx + dy * dy, qb = 2 * (P.x * dx + P.y * dy), disc = qb * qb - 4 * qa * (P.x * P.x + P.y * P.y - 1);
  if (qa < 1e-15 || disc <= 0) return [];
  return [(-qb - Math.sqrt(disc)) / (2 * qa), (-qb + Math.sqrt(disc)) / (2 * qa)].filter((t) => t > lo && t < hi);
}
// Points communs à deux courbes entières. Deux cercles : aucun, un au contact, ou deux ; avec
// une ellipse, les traversées franches seulement (changements de signe, affinés par dichotomie).
export function meet(g, h) {
  if (g.ra || h.ra) {
    const [u, v] = g.ra ? [g, h] : [h, g], f = (t) => offCurve(v, pointOn(u, t)), N = 144, out = [];
    for (let i = 0; i < N; i++) {
      let a = ((i + 0.37) * TAU) / N, b = ((i + 1.37) * TAU) / N; const fa = f(a);
      if ((fa > 0) === (f(b) > 0)) continue;
      for (let k = 0; k < 50; k++) { const m = (a + b) / 2; if ((f(m) > 0) === (fa > 0)) a = m; else b = m; }
      out.push(pointOn(u, a));
    }
    return out;
  }
  const { C, r } = g, dx = h.C.x - C.x, dy = h.C.y - C.y, d = Math.hypot(dx, dy);
  if (d < 1e-9 || d > r + h.r + 1e-6 || d < Math.abs(r - h.r) - 1e-6) return [];
  const a = (r * r - h.r * h.r + d * d) / (2 * d), w = Math.sqrt(Math.max(0, r * r - a * a)), mx = C.x + (a * dx) / d, my = C.y + (a * dy) / d;
  return (w < 1e-7 ? [0] : [-1, 1]).map((s) => ({ x: mx - (s * w * dy) / d, y: my + (s * w * dx) / d }));
}
// Points de contact des tangentes menées de A (hors de la courbe).
export function tangentPoints(g, A) {
  const u = unit(g, A), d = Math.hypot(u.x, u.y);
  if (d <= 1 + 1e-9) return [];
  const t = Math.atan2(u.y, u.x), w = Math.acos(1 / d);
  return [t - w, t + w].map((x) => pointOn(g, x));
}

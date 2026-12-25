// Placer un perçage sur une face comme dans un modeleur : le clic donne l'endroit, puis la
// position se règle par ses distances à deux bords de la face (ou au centre d'un bord rond).
// Géométrie plane, dans le repère de la face ; contours : faceLoops (planes.js).

// Bords droits d'un contour : segments alignés réunis (une arête coupée par un triangle voisin).
function edges(loop) {
  const n = loop.length, dir = (i) => { const a = loop[i], b = loop[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / L, y: (b.y - a.y) / L, L }; };
  const bend = (i) => { const u = dir((i + n - 1) % n), v = dir(i); return Math.abs(u.x * v.y - u.y * v.x) > 1e-4 || u.x * v.x + u.y * v.y < 0; };
  const corners = loop.map((_, i) => i).filter(bend);
  return corners.map((i, k) => ({ a: loop[i], b: loop[corners[(k + 1) % corners.length]] }));
}

// Contour rond (cercle facetté du maillage) : centre et rayon, ou null.
export function roundLoop(loop) {
  if (loop.length < 12) return null;
  // Centre : milieu de la boîte englobante (les sommets d'un cercle ne sont pas toujours équirépartis).
  const X = loop.map((p) => p.x), Y = loop.map((p) => p.y), c = { x: (Math.min(...X) + Math.max(...X)) / 2, y: (Math.min(...Y) + Math.max(...Y)) / 2 };
  const R = loop.map((p) => Math.hypot(p.x - c.x, p.y - c.y)), r = Math.max(...R);
  return r - Math.min(...R) < 0.01 * r ? { x: c.x, y: c.y, r } : null;
}

// Cercle dont un arc de plus d'un demi-tour borde le contour (disque entamé par une nervure,
// bout arrondi d'un bras) : centre et rayon, ou null.
export function roundArc(loop) {
  const n = loop.length;
  if (n < 12) return null;
  let best = null, most = 0.5;
  for (const k of [Math.floor(n / 8), Math.floor(n / 4)]) for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + k) % n], c = loop[(i + 2 * k) % n];
    const D = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    if (Math.abs(D) < 1e-9) continue;
    const A = a.x * a.x + a.y * a.y, B = b.x * b.x + b.y * b.y, C = c.x * c.x + c.y * c.y;
    const x = (A * (b.y - c.y) + B * (c.y - a.y) + C * (a.y - b.y)) / D, y = (A * (c.x - b.x) + B * (a.x - c.x) + C * (b.x - a.x)) / D, r = Math.hypot(a.x - x, a.y - y);
    const on = (p) => Math.abs(Math.hypot(p.x - x, p.y - y) - r) < 2e-3 * r;
    const turn = loop.reduce((s, p, j) => { const q = loop[(j + 1) % n], d = Math.hypot(q.x - p.x, q.y - p.y); return s + (d < 0.6 * r && on(p) && on(q) ? 2 * Math.asin(d / (2 * r)) : 0); }, 0) / (2 * Math.PI);
    if (turn > most + 1e-3) { most = turn; best = { x, y, r }; }
  }
  return best;
}

// Références du point p : { center } près du centre d'un bord rond, sinon { edges: [e1, e2] },
// les deux bords droits les plus proches et non parallèles ; {} s'il n'y en a pas.
export function holeRefs(loops, p) {
  // Le plus petit des bords ronds concentriques : lamer un trou de l'anneau, c'est le trou qu'on nomme.
  const round = loops.map((l) => roundLoop(l) ?? roundArc(l)).filter((c) => c && Math.hypot(p.x - c.x, p.y - c.y) < 0.2 * c.r).sort((a, b) => a.r - b.r);
  if (round.length) return { center: round[0] };
  const near = loops.flatMap((l) => (roundLoop(l) ? [] : edges(l))).map(({ a, b }) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y), u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, t = (p.x - a.x) * u.x + (p.y - a.y) * u.y;
    let n = { x: -u.y, y: u.x }, d = (p.x - a.x) * n.x + (p.y - a.y) * n.y;
    if (d < 0) { n = { x: -n.x, y: -n.y }; d = -d; } // normale vers le point
    return { a, b, n, u, d, L, on: t >= 0 && t <= L };
  }).filter((e) => e.on && e.L > 1e-3).sort((e, f) => e.d - f.d);
  const e1 = near[0], e2 = near.find((e) => Math.abs(e.u.x * e1.u.y - e.u.y * e1.u.x) > 0.17); // à plus de 10°
  return e1 && e2 ? { edges: [e1, e2] } : {};
}

// Point aux distances d1, d2 des deux bords (du côté du clic).
export function atDistances([e, f], d1, d2) {
  const c1 = d1 + e.a.x * e.n.x + e.a.y * e.n.y, c2 = d2 + f.a.x * f.n.x + f.a.y * f.n.y, D = e.n.x * f.n.y - e.n.y * f.n.x;
  return { x: (c1 * f.n.y - c2 * e.n.y) / D, y: (e.n.x * c2 - f.n.x * c1) / D };
}

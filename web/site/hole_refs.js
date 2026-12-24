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

// Références du point p : { center } près du centre d'un bord rond, sinon { edges: [e1, e2] },
// les deux bords droits les plus proches et non parallèles ; {} s'il n'y en a pas.
export function holeRefs(loops, p) {
  for (const l of loops) {
    const c = roundLoop(l);
    if (c && Math.hypot(p.x - c.x, p.y - c.y) < 0.2 * c.r) return { center: c };
  }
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

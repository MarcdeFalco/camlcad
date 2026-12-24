// Face cylindrique du maillage sous un clic : les facettes voisines d'une même surface, leur
// axe, leur rayon et leur étendue (Black Book ch. 4, Thread : choisir la face à fileter).
import * as THREE from 'three';
import { planarFace } from './planes.js';

// { axis, center (sur l'axe, au bas), r, h, outer (arbre) ou non (trou) }, ou null.
export function cylinderFace(mesh, tri) {
  const V = mesh.vertices, T = mesh.triangles;
  planarFace(mesh, tri); // remplit mesh.edges (arête → triangles)
  const p = (i) => new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]);
  const normal = (t) => { const a = p(T[3 * t]); return p(T[3 * t + 1]).sub(a).cross(p(T[3 * t + 2]).sub(a)).normalize(); };
  const around = (t) => [0, 1, 2].flatMap((k) => { const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)]; return (mesh.edges.get(i < j ? `${i},${j}` : `${j},${i}`) ?? []).filter((u) => u !== t).map((u) => ({ u, i, j })); });
  // Surface lisse : on passe d'une facette à l'autre si l'angle est faible (< 32°).
  const n0 = normal(tri), smooth = (a, b) => a.dot(b) > 0.848;
  let axis = null;
  const seen = new Map([[tri, n0]]), stack = [tri];
  while (stack.length) {
    const t = stack.pop(), n = seen.get(t);
    for (const { u, i, j } of around(t)) {
      if (seen.has(u)) continue;
      const m = normal(u);
      if (!smooth(n, m)) continue;
      if (n.dot(m) < 1 - 1e-7) { // facettes distinctes : leur arête commune est parallèle à l'axe
        const e = p(j).sub(p(i)).normalize();
        if (!axis) axis = e; else if (Math.abs(e.dot(axis)) < 0.9999) continue;
      }
      if (axis && Math.abs(m.dot(axis)) > 1e-3) continue;
      seen.set(u, m); stack.push(u);
    }
  }
  if (!axis || [...seen.values()].some((n) => Math.abs(n.dot(axis)) > 1e-3)) return null;
  const k = Math.max(...axis.toArray().map(Math.abs));
  if (axis.toArray().find((c) => Math.abs(c) === k) < 0) axis.negate(); // vers +x, +y ou +z
  // Centre : deux plans médiateurs suffiraient ; moindres carrés sur les sommets, plus stable.
  const x = new THREE.Vector3(Math.abs(axis.x) < 0.9 ? 1 : 0, Math.abs(axis.x) < 0.9 ? 0 : 1, 0); x.addScaledVector(axis, -x.dot(axis)).normalize();
  const y = axis.clone().cross(x), ids = new Set([...seen.keys()].flatMap((t) => [T[3 * t], T[3 * t + 1], T[3 * t + 2]]));
  const pts = [...ids].map(p), Q = pts.map((q) => [q.dot(x), q.dot(y), q.dot(axis)]), o = Q[0];
  let a = 0, b = 0, c = 0, d = 0, e = 0;
  for (const q of Q) { const u = q[0] - o[0], v = q[1] - o[1], w = (u * u + v * v) / 2; a += u * u; b += u * v; c += v * v; d += u * w; e += v * w; }
  // Cercle par o : u·cx + v·cy = (u² + v²)/2 pour chaque sommet.
  const det = a * c - b * b;
  if (Math.abs(det) < 1e-9) return null;
  const cx = o[0] + (d * c - e * b) / det, cy = o[1] + (a * e - b * d) / det;
  const R = Q.map((q) => Math.hypot(q[0] - cx, q[1] - cy)), r = Math.max(...R), z = Q.map((q) => q[2]), lo = Math.min(...z), hi = Math.max(...z);
  if (r - Math.min(...R) > 0.02 * r || hi - lo < 1e-6) return null;
  const center = x.clone().multiplyScalar(cx).addScaledVector(y, cy).addScaledVector(axis, lo), t0 = p(T[3 * tri]);
  return { axis, center, r, h: hi - lo, outer: t0.sub(center).dot(n0) > 0 };
}

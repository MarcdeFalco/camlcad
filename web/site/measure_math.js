// Distances entre deux éléments désignés (mesh_entities.js), déjà placés dans le même repère.
import * as THREE from 'three';
import { triangleOf } from './mesh_entities.js';

// Élément posé dans le monde par la matrice M (déplacement) de sa pièce : { kind, prims, … }, où
// prims est la liste de ses points, segments ou triangles.
export function place(ent, mesh, M) {
  const p = (v) => v.clone().applyMatrix4(M), d = (v) => v.clone().transformDirection(M), out = { ...ent };
  for (const k of ['p', 'center', 'origin']) if (ent[k]) out[k] = p(ent[k]);
  for (const k of ['axis', 'normal', 'dir']) if (ent[k]) out[k] = d(ent[k]);
  if (ent.tris) out.prims = ent.tris.map((t) => triangleOf(mesh, t).map(p));
  else { const q = ent.pts.map(p); out.prims = q.length === 1 ? [q] : q.slice(1).map((x, i) => [q[i], x]); }
  return out;
}

function segSeg(p, q, r, s) { // points les plus proches de deux segments
  const d1 = q.clone().sub(p), d2 = s.clone().sub(r), w = p.clone().sub(r), a = d1.lengthSq(), e = d2.lengthSq(), f = d2.dot(w), c = d1.dot(w), b = d1.dot(d2), den = a * e - b * b;
  const cl = (x) => Math.min(1, Math.max(0, x));
  let u = e === 0 ? (a > 0 ? cl(-c / a) : 0) : den > 1e-12 * a * e ? cl((b * f - c * e) / den) : 0, // e = 0 : un point
     v = e > 0 ? (b * u + f) / e : 0;
  if (v < 0 || v > 1) { v = cl(v); u = a > 0 ? cl((b * v - c) / a) : 0; }
  return [p.clone().addScaledVector(d1, u), r.clone().addScaledVector(d2, v)];
}
const tri = new THREE.Triangle();
function pairs(A, B) { // couples de points candidats entre deux points, segments ou triangles
  const out = [], sides = (X) => (X.length === 3 ? [[X[0], X[1]], [X[1], X[2]], [X[2], X[0]]] : [[X[0], X[X.length - 1]]]);
  for (const [a, b] of sides(A)) for (const [c, d] of sides(B)) out.push(segSeg(a, b, c, d));
  const foot = (p, T) => tri.set(...T).closestPointToPoint(p, new THREE.Vector3());
  if (B.length === 3) for (const p of A) out.push([p, foot(p, B)]);
  if (A.length === 3) for (const p of B) out.push([foot(p, A), p]);
  // Arête qui traverse un triangle : ils se touchent.
  const cross = (E, T, flip) => { if (T.length !== 3) return; for (const [a, b] of sides(E)) { const dir = b.clone().sub(a), l = dir.length(); if (!l) continue; const h = new THREE.Ray(a, dir.divideScalar(l)).intersectTriangle(...T, false, new THREE.Vector3()); if (h && h.distanceTo(a) <= l) out.push(flip ? [h, h.clone()] : [h.clone(), h]); } };
  cross(A, B); cross(B, A, true);
  return out;
}
// Plus courte distance : { d, a, b }. Les boîtes trop éloignées sont sautées.
export function closest(A, B) {
  const box = (l) => l.map((q) => ({ q, b: new THREE.Box3().setFromPoints(q) })), bs = box(B.prims);
  let best = { d: Infinity };
  const gap = (x, y) => Math.hypot(...['x', 'y', 'z'].map((k) => Math.max(0, x.min[k] - y.max[k], y.min[k] - x.max[k])));
  const all = new THREE.Box3(); for (const y of bs) all.union(y.b);
  for (const x of box(A.prims).sort((u, v) => gap(u.b, all) - gap(v.b, all))) {
    if (gap(x.b, all) >= best.d) break;
    for (const y of bs) if (gap(x.b, y.b) < best.d) for (const [a, b] of pairs(x.q, y.q)) { const d = a.distanceTo(b); if (d < best.d) best = { d, a, b }; }
  }
  return best;
}

const angle = (u, v) => (Math.acos(Math.min(1, Math.abs(u.dot(v)))) * 180) / Math.PI; // entre droites : 0 à 90°
const PAR = 0.01; // degrés
const lineGap = (p, u, q) => { const w = q.clone().sub(p); return w.addScaledVector(u, -w.dot(u)).length(); };

// Relations utiles entre deux éléments : [{ label, value, unit }].
export function relations(A, B) {
  const out = [], add = (label, value, unit = 'mm') => out.push({ label, value, unit }), ax = (e) => e.axis, dirOf = (e) => e.axis ?? e.dir;
  if (ax(A) && ax(B)) {
    const t = angle(A.axis, B.axis);
    if (t < PAR) {
      const e = lineGap(A.center, A.axis, B.center);
      add('Entraxe', e);
if (e < 0.01) { // coaxiaux : le jeu d'un axe dans son alésage (négatif : serré), sinon la différence
        const j = A.hole ? A.r - B.r : B.r - A.r;
        if (A.kind === 'cylinder' && B.kind === 'cylinder' && A.hole !== B.hole) add('Jeu au diamètre', 2 * j); else if (Math.abs(j) > 5e-3) add('Écart des diamètres', 2 * Math.abs(j));
      }
    } else { add('Angle entre les axes', t, '°'); add('Entre les centres', A.center.distanceTo(B.center)); }
    return out;
  }
  for (const [P, D] of [[A, B], [B, A]]) if (P.kind === 'plane') {
    if (D.kind === 'plane') {
      const c = P.normal.dot(D.normal), t = (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
      if (angle(P.normal, D.normal) < PAR) add('Faces parallèles, écart', Math.abs(D.origin.clone().sub(P.origin).dot(P.normal))); else add('Angle entre les faces', t, '°');
      return out;
    }
    const u = dirOf(D);
    if (u) { const t = 90 - angle(u, P.normal), q = D.center ?? D.prims[0][0]; if (t < PAR) add(D.axis ? 'De l’axe à la face' : 'De l’arête à la face', Math.abs(q.clone().sub(P.origin).dot(P.normal))); else add(D.axis ? 'Angle de l’axe et de la face' : 'Angle de l’arête et de la face', t, '°'); }
    if (D.kind === 'vertex') add('Du point au plan de la face', Math.abs(D.p.clone().sub(P.origin).dot(P.normal)));
    return out;
  }
  const [u, v] = [dirOf(A), dirOf(B)];
  if (u && v) { const t = angle(u, v); if (t < PAR) add(A.axis || B.axis ? 'De l’axe à l’arête' : 'Arêtes parallèles, écart', lineGap(A.center ?? A.prims[0][0], u, B.center ?? B.prims[0][0])); else add(A.axis || B.axis ? 'Angle de l’axe et de l’arête' : 'Angle entre les arêtes', t, '°'); }
  for (const [V, D] of [[A, B], [B, A]]) if (V.kind === 'vertex' && D.axis) add('Du point à l’axe', lineGap(D.center, D.axis, V.p));
  return out;
}

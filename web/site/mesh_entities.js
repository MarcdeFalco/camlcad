// Ce qu'on désigne d'un clic sur un maillage : sommet, arête droite, arc ou cercle, face plane,
// cylindre (axe ou alésage). Le maillage n'a que des triangles : les surfaces et les arêtes sont
// reconnues par leurs angles, dans le repère de la pièce. Sert à mesurer (measure.js).
import * as THREE from 'three';
import { planarFace } from './planes.js';

const DEG = Math.PI / 180;
// Au-delà, une arête est vive. Un cercle a au moins 12 côtés (Cad.Eval) : ils tournent de 30° au plus.
const SHARP = 31 * DEG, FLAT = 0.05 * DEG;
const tol = (r) => 2e-3 + 2e-4 * r; // sommets en float32, coordonnées de quelques centaines de mm

export const vertexOf = (m, i) => new THREE.Vector3(m.vertices[3 * i], m.vertices[3 * i + 1], m.vertices[3 * i + 2]);
export const triangleOf = (m, t) => [0, 1, 2].map((k) => vertexOf(m, m.triangles[3 * t + k]));

// Normales, arêtes (deux triangles, angle entre eux), arêtes vives par sommet ; gardé avec le maillage.
export function topology(m) {
  if (m.topo) return m.topo;
  const T = m.triangles, nt = T.length / 3, normals = [], edges = new Map(), byTri = Array.from({ length: nt }, () => []);
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = triangleOf(m, t);
    normals.push(b.sub(a).cross(c.sub(a)).normalize());
    for (let k = 0; k < 3; k++) {
      const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)], key = i < j ? `${i},${j}` : `${j},${i}`;
      let e = edges.get(key);
      if (!e) edges.set(key, (e = { i, j, tris: [], angle: Math.PI }));
      e.tris.push(t); byTri[t].push(e);
    }
  }
  const sharp = [], at = new Map();
  for (const e of edges.values()) {
    // Triangle réduit à une arête : sa normale ne veut rien dire, l'arête n'est pas vive.
    if (e.tris.length === 2) { const [a, b] = e.tris.map((t) => normals[t]); e.angle = a.lengthSq() && b.lengthSq() ? a.angleTo(b) : 0; }
    if (e.angle <= SHARP) continue;
    sharp.push(e);
    for (const v of [e.i, e.j]) (at.get(v) ?? at.set(v, []).get(v)).push(e);
  }
  return (m.topo = { normals, byTri, sharp, at });
}

// Cercle par trois points : { center, axis, r }, ou null s'ils sont alignés.
function circle3(a, b, c) {
  const u = b.clone().sub(a), v = c.clone().sub(a), n = u.clone().cross(v), d = 2 * n.lengthSq();
  if (n.length() < 1e-9 * u.length() * v.length() || !d) return null;
  const o = n.clone().cross(u).multiplyScalar(v.lengthSq()).add(v.clone().cross(n).multiplyScalar(u.lengthSq())).multiplyScalar(1 / d);
  return { center: o.clone().add(a), axis: n.normalize(), r: o.length() };
}

// ---------- Faces ----------
// Cylindre porté par la facette plane [face] : voisines à peine tournées, à la même distance de l'axe.
function cylinderAt(m, face) {
  const { normals, byTri } = topology(m), own = new Set(face.tris), tried = [];
  for (const t of face.tris) for (const e of byTri[t]) {
    if (e.angle <= FLAT || e.angle > SHARP) continue;
    const n0 = normals[t], a = vertexOf(m, e.i), axis = vertexOf(m, e.j).sub(a).normalize();
    if (tried.some((x) => Math.abs(x.dot(axis)) > 0.99999)) continue;
    tried.push(axis);
    const next = planarFace(m, e.tris.find((x) => !own.has(x)) ?? t);
    // Dans le plan perpendiculaire à l'axe, la facette est une corde : p0 – arête, l'autre : arête – p2.
    const far = (tris, n) => { let best = null, d = 0; const dir = n.clone().cross(axis); for (const x of tris) for (const p of triangleOf(m, x)) { const s = p.sub(a).dot(dir); if (Math.abs(s) > Math.abs(d)) { d = s; best = dir.clone().multiplyScalar(s); } } return best; };
    const p0 = far(face.tris, n0), p2 = far(next.tris, normals[next.tris[0]]);
    const c = p0 && p2 && circle3(p0, new THREE.Vector3(), p2);
    if (!c || c.r > 1e4) continue;
    const center = c.center.add(a), side = Math.sign(n0.dot(a.clone().sub(center))), h = Math.abs(n0.dot(a.clone().sub(center)));
    const on = (x) => Math.abs(normals[x].dot(axis)) < 1e-3 && Math.abs(side * normals[x].dot(vertexOf(m, m.triangles[3 * x]).sub(center)) - h) < tol(c.r) + 0.002 * c.r;
    const seen = new Set(face.tris), stack = [...face.tris], dirs = [n0];
    while (stack.length) for (const f of byTri[stack.pop()]) {
      if (f.angle > SHARP) continue;
      for (const x of f.tris) if (!seen.has(x) && on(x)) { seen.add(x); stack.push(x); if (!dirs.some((d) => d.dot(normals[x]) > 0.99999)) dirs.push(normals[x]); }
    }
    if (dirs.length < 3) continue; // deux facettes : un angle, pas un cylindre
    let lo = Infinity, hi = -Infinity;
    for (const x of seen) for (const p of triangleOf(m, x)) { const s = p.sub(center).dot(axis); lo = Math.min(lo, s); hi = Math.max(hi, s); }
    return { kind: 'cylinder', tris: [...seen], center: center.clone().addScaledVector(axis, (lo + hi) / 2), axis, r: c.r, length: hi - lo, hole: side < 0 };
  }
  return null;
}
const areaOf = (m, tris) => tris.reduce((s, t) => { const [a, b, c] = triangleOf(m, t); return s + b.sub(a).cross(c.sub(a)).length() / 2; }, 0);

export function faceEntity(m, tri) {
  const face = planarFace(m, tri), { byTri, normals } = topology(m), cyl = cylinderAt(m, face);
  if (cyl) return cyl;
  // Facette d'une surface courbe quelconque (sphère, lissage) : une voisine à peine tournée, de même
  // taille. Un plan bordé de congés n'a que des voisines bien plus petites que lui.
  const own = new Set(face.tris);
  const curved = face.tris.some((t) => byTri[t].some((e) => e.angle > FLAT && e.angle <= SHARP && areaOf(m, planarFace(m, e.tris.find((x) => !own.has(x)) ?? t).tris) > face.area / 4));
  return curved ? { kind: 'curved', tris: [tri] } : { kind: 'plane', tris: face.tris, normal: normals[tri].clone(), origin: vertexOf(m, m.triangles[3 * tri]), area: face.area };
}

// ---------- Arêtes ----------
// Suite d'arêtes vives depuis l'arête e : droite si elles s'alignent, cercle si au moins trois
// se suivent sur le même cercle. { kind: 'line' | 'circle', pts, ends? , … }
export function edgeEntity(m, e) {
  const { at } = topology(m), P = (i) => vertexOf(m, i);
  const others = (v, used) => (at.get(v) ?? []).filter((x) => !used.has(x)).map((x) => ({ e: x, v: x.i === v ? x.j : x.i }));
  const line = new THREE.Line3(P(e.i), P(e.j)), dir = P(e.j).sub(P(e.i)).normalize(), used = new Set([e]);
  const grow = (v, sign) => { // sommet au bout de la portion droite
    for (;;) {
      const p = P(v), n = others(v, used).find((x) => { const q = P(x.v); return q.clone().sub(p).dot(dir) * sign > 0 && line.closestPointToPoint(q, false, new THREE.Vector3()).distanceTo(q) < 1e-3; });
      if (!n) return v;
      used.add(n.e); v = n.v;
    }
  };
  const b = grow(e.j, 1), a = grow(e.i, -1);
  const turn = (p, q, r) => q.clone().sub(p).angleTo(r.clone().sub(q));
  const arc = (from, to) => {
    for (const n of others(to, used)) {
      const p = P(from), q = P(to), r = P(n.v);
      if (turn(p, q, r) > SHARP || turn(p, q, r) < FLAT) continue;
      const c = circle3(p, q, r);
      if (!c || c.r > 1e4) continue;
      const on = (x) => { const d = x.clone().sub(c.center); return Math.abs(d.length() - c.r) < tol(c.r) && Math.abs(d.dot(c.axis)) < tol(c.r); };
      const seen = new Set(used), run = (v, prev) => { const out = []; for (;;) { const k = others(v, seen).find((x) => on(P(x.v)) && turn(prev, P(v), P(x.v)) <= SHARP); if (!k) return out; seen.add(k.e); prev = P(v); v = k.v; out.push(v); if (out.length > 5000) return out; } };
      const fwd = run(to, p), back = run(from, q), ids = [...back.reverse(), from, to, ...fwd];
      if (ids.length < 4) continue; // deux côtés : un simple coin
      const closed = ids[0] === ids[ids.length - 1];
      return { kind: 'circle', pts: ids.map(P), center: c.center, axis: c.axis, r: c.r, closed, ends: closed ? [] : [P(ids[0]), P(ids[ids.length - 1])] };
    }
    return null;
  };
  return arc(a, b) ?? arc(b, a) ?? { kind: 'line', pts: [P(a), P(b)], ends: [P(a), P(b)], dir, length: P(a).distanceTo(P(b)) };
}

// Élément désigné : ray (THREE.Ray) et hit ({ point, faceIndex, distance } ou null) dans le repère
// de la pièce, px : taille d'un pixel (mm) à la distance d de l'œil. Sommet à moins de 9 pixels, sinon arête à
// moins de 6, sinon face. Une arête cachée par la pièce, ou retirée par une coupe (visible(point) faux), ne compte pas.
export function entityAt(m, ray, hit, px, visible = () => true) {
  const { sharp } = topology(m), onRay = new THREE.Vector3(), onEdge = new THREE.Vector3();
  let best = null, score = Infinity, u0 = null;
  for (const e of sharp) {
    const d = Math.sqrt(Math.max(0, ray.distanceSqToSegment(vertexOf(m, e.i), vertexOf(m, e.j), onRay, onEdge))), depth = onRay.distanceTo(ray.origin), u = px(depth);
    if (d > 6 * u || (hit && depth > hit.distance + 12 * u) || !visible(onEdge)) continue;
    const s = d / u + depth / (4 * (u0 ??= u)); // à visée égale, l'arête de devant (les deux bords d'un trou vu de face)
    if (s < score) { score = s; best = e; }
  }
  if (best) {
    const ent = edgeEntity(m, best);
    for (const p of ent.ends) { const u = px(p.distanceTo(ray.origin)); if (ray.distanceToPoint(p) < 9 * u && visible(p)) return { kind: 'vertex', p, pts: [p] }; }
    return ent;
  }
  return hit ? faceEntity(m, hit.faceIndex) : null;
}

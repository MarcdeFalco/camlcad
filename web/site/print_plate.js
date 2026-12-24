// Plateau d'un assemblage : chaque pièce (ou groupe de pièces encastrées) posée sur une face,
// côte à côte, comme l'export 3MF la donnera. Même rotation et mêmes rangées que
// src/export/threemf.ml (turn, pack). Fonctions pures.
import * as THREE from 'three';

const COS45 = Math.SQRT1_2 + 1e-4;
const DOWN = new THREE.Vector3(0, 0, -1);

// Rotation qui tourne la direction n vers le bas, par le plus petit angle (demi-tour autour de x si n monte).
export function turn(n) {
  const v = n.clone().normalize();
  if (Math.hypot(v.x, v.y) < 1e-9) return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), v.z > 0 ? Math.PI : 0);
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-v.y, v.x, 0).normalize(), Math.acos(-v.z));
}

// Groupes de pièces solidaires (Cad_mech.Rigid.groups) : rangs des pièces, dans leur ordre.
export function rigidGroups(n, links) {
  const up = Array.from({ length: n }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i]; return i; };
  for (const l of links) if (l.kind === 'fixed') { const [a, b] = [root(l.a), root(l.b)]; up[Math.max(a, b)] = Math.min(a, b); }
  const out = new Map(); for (let i = 0; i < n; i++) { const r = root(i); if (!out.has(r)) out.set(r, []); out.get(r).push(i); }
  return [...out.values()];
}

// Pièces d'un groupe en un maillage, dans le repère de la première ; tri(t) : [pièce, triangle de cette pièce].
export function groupMesh(parts, group) {
  const back = parts[group[0]].matrix.clone().invert(), vertices = [], triangles = [], starts = [], v = new THREE.Vector3();
  for (const i of group) {
    const p = parts[i], rel = back.clone().multiply(p.matrix), from = vertices.length / 3; starts.push(triangles.length / 3);
    for (let k = 0; k < p.vertices.length; k += 3) { v.fromArray(p.vertices, k).applyMatrix4(rel); vertices.push(v.x, v.y, v.z); }
    for (const t of p.triangles) triangles.push(t + from);
  }
  const tri = (t) => { let k = starts.length - 1; while (starts[k] > t) k--; return [group[k], t - starts[k]]; };
  return { vertices, triangles, tri };
}
// Direction du groupe tournée vers le plateau, dans le repère de sa première pièce : celle de la
// première pièce qui en a une (downs : une direction ou null par pièce).
export function groupDown(parts, group, downs) {
  const i = group.find((k) => downs[k]); if (i == null) return null;
  return downs[i].clone().transformDirection(parts[group[0]].matrix.clone().invert().multiply(parts[i].matrix));
}

// Le plateau : maillage de tous les groupes couchés, en rangées de [width] mm, centré ;
// tri(t) : [pièce, triangle], bodies : un corps par groupe, size : encombrement.
export function layPlate(parts, groups, downs, { gap = 5, width = 200 } = {}) {
  const V = [], T = [], body = [], names = [], starts = [], metas = []; let x = 0, y = 0, depth = 0;
  for (const g of groups) {
    const m = groupMesh(parts, g); if (!m.triangles.length) continue;
    const down = groupDown(parts, g, downs), q = down ? turn(down) : new THREE.Quaternion(), pts = [], v = new THREE.Vector3(), box = new THREE.Box3();
    for (let k = 0; k < m.vertices.length; k += 3) { v.fromArray(m.vertices, k).applyQuaternion(q); box.expandByPoint(v); pts.push(v.x, v.y, v.z); }
    const w = box.max.x - box.min.x, d = box.max.y - box.min.y;
    if (x > 0 && x + w > width) { x = 0; y += depth + gap; depth = 0; }
    const from = V.length / 3; starts.push(T.length / 3); metas.push(m);
    for (let k = 0; k < pts.length; k += 3) V.push(pts[k] + x - box.min.x, pts[k + 1] + y - box.min.y, pts[k + 2] - box.min.z);
    for (const t of m.triangles) T.push(t + from);
    for (let t = 0; t < m.triangles.length / 3; t++) body.push(names.length);
    names.push(parts[g[0]].name); x += w + gap; depth = Math.max(depth, d);
  }
  const all = new THREE.Box3().setFromArray(V), s = all.getSize(new THREE.Vector3()), cx = (all.min.x + all.max.x) / 2, cy = (all.min.y + all.max.y) / 2;
  for (let k = 0; k < V.length; k += 3) { V[k] -= cx; V[k + 1] -= cy; }
  const tri = (t) => { let k = starts.length - 1; while (starts[k] > t) k--; return metas[k].tri(t - starts[k]); };
  return { vertices: Float32Array.from(V), triangles: Uint32Array.from(T), size: s.toArray(), bodies: { count: names.length, body, names }, tri };
}

// Meilleure face à poser : la pièce tient dessus (tout est du même côté), avec le plus d'appui et
// le moins de surplombs. → triangle de cette face, ou null si la pièce est aussi bien comme dessinée.
export function bestFace({ vertices: V, triangles: T }) {
  const tris = [], found = new Map(), p = (i) => new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]);
  for (let t = 0; t < T.length; t += 3) {
    const a = p(T[t]), n = p(T[t + 1]).sub(a).cross(p(T[t + 2]).sub(a)), area = n.length() / 2; if (area < 1e-9) continue;
    n.normalize(); const d = n.dot(a), key = [n.x, n.y, n.z].map((x) => Math.round(x * 1e3) + 0).join() + `,${Math.round(d * 50) + 0}`;
    tris.push({ n, a, area }); const f = found.get(key); if (f) f.area += area; else found.set(key, { n, d, area, tri: t / 3 });
  }
  const support = (n) => { let m = -Infinity; for (let k = 0; k < V.length; k += 3) m = Math.max(m, n.x * V[k] + n.y * V[k + 1] + n.z * V[k + 2]); return m; };
  const cost = (n, d) => { let c = 0; for (const t of tris) { const s = t.n.dot(n); if (s > 0.9999 && d - n.dot(t.a) < 0.02) c -= t.area; else if (s > COS45) c += t.area; } return c; };
  const total = tris.reduce((s, t) => s + t.area, 0); let best = { cost: cost(DOWN, support(DOWN)) - 0.01 * total, tri: null }; // à peu près égales : on ne retourne pas
  for (const f of [...found.values()].sort((a, b) => b.area - a.area).slice(0, 40)) {
    if (f.n.z < -0.9999 || support(f.n) > f.d + 0.02) continue;
    const c = cost(f.n, f.d); if (c < best.cost) best = { cost: c, tri: f.tri };
  }
  return best.tri;
}

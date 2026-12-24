// Réparation d'un maillage importé : le noyau n'accepte qu'une surface fermée et bien orientée
// (sinon il rend un solide vide, sans rien dire). Sommets presque confondus soudés, triangles nuls ou
// en double retirés, faces retournées remises à l'endroit, trous bouchés.
import * as THREE from 'three';

const at = (V, i) => new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]);

// Soude les sommets à moins de eps (0 : seulement les égaux) ; rend les triangles non nuls.
function weld(V, T, eps) {
  const id = new Int32Array(V.length / 3), out = [], cells = new Map(), c = (x) => (eps ? Math.floor(x / eps) : x + 0);
  for (let i = 0; i < id.length; i++) {
    const p = [V[3 * i], V[3 * i + 1], V[3 * i + 2]], k = p.map(c); let found = -1;
    if (!eps) found = cells.get(k.join()) ?? -1;
    else for (let d = 0; d < 27 && found < 0; d++) for (const j of cells.get([k[0] + (d % 3) - 1, k[1] + (Math.floor(d / 3) % 3) - 1, k[2] + Math.floor(d / 9) - 1].join()) ?? [])
      if (Math.hypot(out[3 * j] - p[0], out[3 * j + 1] - p[1], out[3 * j + 2] - p[2]) <= eps) { found = j; break; }
    if (found < 0) { found = out.length / 3; out.push(...p); if (!eps) cells.set(k.join(), found); else (cells.get(k.join()) ?? cells.set(k.join(), []).get(k.join())).push(found); }
    id[i] = found;
  }
  const tris = [];
  for (let t = 0; t < T.length; t += 3) { const q = [id[T[t]], id[T[t + 1]], id[T[t + 2]]]; if (q[0] !== q[1] && q[1] !== q[2] && q[2] !== q[0]) tris.push(q); }
  return { V: out, tris };
}
// Triangles en double : un seul gardé ; deux triangles opposés (pellicule) : les deux retirés.
function unique(tris) {
  const seen = new Map();
  for (const q of tris) { const m = q.indexOf(Math.min(...q)), r = [q[m], q[(m + 1) % 3], q[(m + 2) % 3]], odd = r[1] > r[2], k = [...q].sort((a, b) => a - b).join(), s = seen.get(k) ?? seen.set(k, [0, 0, q, q]).get(k); s[odd ? 1 : 0]++; s[odd ? 3 : 2] = q; }
  const out = [];
  for (const [a, b, qa, qb] of seen.values()) if (!(a && b)) out.push(a ? qa : qb);
  return out;
}
const key = (i, j) => (i < j ? `${i},${j}` : `${j},${i}`);
function edgesOf(tris) {
  const m = new Map();
  tris.forEach((q, t) => { for (let k = 0; k < 3; k++) { const i = q[k], j = q[(k + 1) % 3], e = m.get(key(i, j)) ?? m.set(key(i, j), []).get(key(i, j)); e.push([t, i, j]); } });
  return m;
}
// Arêtes orientées sans vis-à-vis : [i, j], dans le sens du triangle qui les porte.
const open = (tris) => [...edgesOf(tris).values()].flatMap((e) => { const s = e.reduce((n, [, i, j]) => n + (i < j ? 1 : -1), 0); return s ? e.filter(([, i, j]) => (i < j) === s > 0).slice(0, Math.abs(s)).map(([, i, j]) => [i, j]) : []; });

// Triangles voisins orientés pareil (la minorité est retournée), puis volume positif.
function orient(V, tris) {
  const E = edgesOf(tris), side = new Int8Array(tris.length); let flipped = 0;
  for (let s = 0; s < tris.length; s++) {
    if (side[s]) continue;
    side[s] = 1; const comp = [s];
    for (let h = 0; h < comp.length; h++) for (let k = 0, q = tris[comp[h]]; k < 3; k++) {
      const e = E.get(key(q[k], q[(k + 1) % 3]));
      if (e.length !== 2) continue;
      const o = e[0][0] === comp[h] ? e[1] : e[0], me = e[0][0] === comp[h] ? e[0] : e[1];
      if (!side[o[0]]) { side[o[0]] = o[1] === me[1] ? -side[comp[h]] : side[comp[h]]; comp.push(o[0]); }
    }
    const minus = comp.filter((t) => side[t] < 0).length, wrong = minus * 2 > comp.length ? 1 : -1;
    for (const t of comp) if (side[t] === wrong) { tris[t] = [tris[t][0], tris[t][2], tris[t][1]]; flipped++; }
  }
  const vol = tris.reduce((s, [a, b, c]) => s + at(V, a).dot(at(V, b).cross(at(V, c))), 0);
  if (vol < 0) { for (let t = 0; t < tris.length; t++) tris[t] = [tris[t][0], tris[t][2], tris[t][1]]; flipped = tris.length - flipped; }
  return flipped;
}
// Bords des trous, dans le sens du bouchon (contraire des triangles voisins).
function loops(edges) {
  const next = new Map(); for (const [i, j] of edges) (next.get(j) ?? next.set(j, []).get(j)).push(i);
  const out = [];
  for (const start of next.keys()) while (next.get(start)?.length) {
    const l = [start]; let v = next.get(start).pop();
    while (v !== start && v != null) { const back = l.indexOf(v); if (back >= 0) { out.push(l.splice(back)); } l.push(v); v = next.get(v)?.pop(); }
    if (v == null) return null; // bord qui ne se referme pas
    if (l.length > 2) out.push(l);
  }
  return out;
}
function describeHole(V, l) {
  const P = l.map((i) => at(V, i)), n = new THREE.Vector3(), c = new THREE.Vector3(), box = new THREE.Box3().setFromPoints(P);
  P.forEach((p, k) => { n.add(p.clone().cross(P[(k + 1) % P.length])); c.add(p); });
  c.multiplyScalar(1 / P.length); n.normalize();
  const size = box.getSize(new THREE.Vector3()).length(), bend = n.lengthSq() ? Math.max(...P.map((p) => Math.abs(p.clone().sub(c).dot(n)))) : 0;
  return { l, P, n, size, flat: bend < 0.01 * size };
}
function fill({ l, P, n }) {
  const fan = () => l.slice(2).map((x, k) => [l[0], l[k + 1], x]);
  if (!n.lengthSq()) return fan(); // bord aplati (arête fendue) : bouchon sans surface
  const u = new THREE.Vector3(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize(), v = n.clone().cross(u);
  const f = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p.dot(u), p.dot(v))), []).map((q) => q.map((k) => l[k]));
  return f.length === l.length - 2 ? f : fan();
}

// { V, T, notes, holes, edges } : maillage réparé, ce qui a été fait (phrases), trous laissés
// ouverts ({ size } en mm) et leurs arêtes ([[a, b]] en points). Un trou se bouche d'office s'il est plan ou
// petit (moins d'un vingtième de la pièce) ; [force] : tous.
export function repairMesh({ V, T }, force = false) {
  const box = new THREE.Box3().setFromArray(V), diag = box.getSize(new THREE.Vector3()).length(), notes = [], count = (n, one, many) => n && notes.push(n > 1 ? many.replace('#', n) : one);
  let m = weld(V, T, 0), tris = unique(m.tris), left = open(tris).length;
  const n0 = m.tris.length;
  for (const k of [1e-6, 1e-5, 1e-4]) {
    if (!left) break;
    const w = weld(m.V, m.tris.flat(), k * diag), u = unique(w.tris), o = open(u).length;
    if (o < left) { count(m.V.length / 3 - w.V.length / 3, 'un sommet soudé', '# sommets soudés'); m = w; tris = u; left = o; }
  }
  count(n0 - tris.length, 'un triangle nul ou en double retiré', '# triangles nuls ou en double retirés');
  if (!tris.length) return { V: m.V, T: [], notes, holes: [], edges: [] };
  count(orient(m.V, tris), 'un triangle retourné remis à l’endroit', '# triangles retournés remis à l’endroit');
  let holes = [];
  const edges = open(tris), ls = edges.length ? loops(edges) : [];
  if (ls) {
    const all = ls.map((l) => describeHole(m.V, l)), ok = all.filter((h) => force || h.flat || h.size < diag / 20);
    for (const h of ok) tris.push(...fill(h));
    count(ok.length, 'un trou bouché', '# trous bouchés');
    holes = all.filter((h) => !ok.includes(h));
  }
  const rest = open(tris);
  return { V: m.V, T: tris.flat(), notes, holes, edges: rest.map(([i, j]) => [at(m.V, i), at(m.V, j)]) };
}

export function toStl({ V, T }) {
  const n = T.length / 3, out = new DataView(new ArrayBuffer(84 + 50 * n));
  out.setUint32(80, n, true);
  for (let i = 0; i < T.length; i++) for (let c = 0; c < 3; c++) out.setFloat32(84 + 50 * Math.floor(i / 3) + 12 + 12 * (i % 3) + 4 * c, V[3 * T[i] + c], true);
  return new Uint8Array(out.buffer);
}

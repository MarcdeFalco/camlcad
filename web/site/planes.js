// Faces planes de la pièce et plans d'origine : repères d'esquisse et leur code.
import * as THREE from 'three';

const fmt = (x) => Number((Math.round(x * 100) / 100).toFixed(2)).toString();
const lit = (x) => { const s = fmt(x === 0 ? 0 : x); return (s.includes('.') ? s : s + '.') ; };
const litp = (x) => (x < 0 ? `(${lit(x)})` : lit(x));
const v3 = (v) => `(Geom.V3.v ${litp(v.x)} ${litp(v.y)} ${litp(v.z)})`;

// ---------- Faces planes ----------
// Triangles coplanaires connexes au triangle touché (arêtes partagées).
export function planarFace(mesh, tri) {
  const V = mesh.vertices, T = mesh.triangles, nt = T.length / 3;
  const p = (i) => new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]);
  const normal = (t) => {
    const a = p(T[3 * t]), b = p(T[3 * t + 1]), c = p(T[3 * t + 2]);
    return { n: b.clone().sub(a).cross(c.clone().sub(a)), a };
  };
  if (!mesh.edges) {
    mesh.edges = new Map();
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
      const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)];
      const key = i < j ? `${i},${j}` : `${j},${i}`;
      (mesh.edges.get(key) || mesh.edges.set(key, []).get(key)).push(t);
    }
  }
  const { n: n0raw, a: a0 } = normal(tri);
  const n0 = n0raw.clone().normalize(), d0 = n0.dot(a0);
  const seen = new Set([tri]), stack = [tri], tris = [];
  let area = 0; const centroid = new THREE.Vector3();
  while (stack.length) {
    const t = stack.pop(); tris.push(t);
    const { n } = normal(t), ar = n.length() / 2;
    const c = p(T[3 * t]).add(p(T[3 * t + 1])).add(p(T[3 * t + 2])).multiplyScalar(1 / 3);
    centroid.addScaledVector(c, ar); area += ar;
    for (let k = 0; k < 3; k++) {
      const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)];
      for (const u of mesh.edges.get(i < j ? `${i},${j}` : `${j},${i}`)) {
        if (seen.has(u)) continue;
        const { n, a } = normal(u);
        if (n.length() < 1e-12) continue;
        if (n.clone().normalize().dot(n0) > 1 - 1e-6 && Math.abs(n0.dot(a) - d0) < 1e-4) { seen.add(u); stack.push(u); }
      }
    }
  }
  centroid.multiplyScalar(1 / area);
  // Repère : z = normale ; face couchée : x = projection de l'axe x du monde ; face debout :
  // y = verticale du monde (l'esquisse n'est pas à l'envers, comme dans un modeleur), x = y ∧ z.
  let x = new THREE.Vector3(1, 0, 0);
  if (Math.abs(n0.z) < 0.9) x = new THREE.Vector3(0, 0, 1).addScaledVector(n0, -n0.z).normalize().cross(n0);
  x.addScaledVector(n0, -x.dot(n0)).normalize();
  const round = (v, k) => v.set(...v.toArray().map((c) => Math.round(c * k) / k + 0));
  // Origine : projection de l'origine du monde sur la face (cotes de l'esquisse dans le repère
  // de la pièce, comme dans un modeleur), sauf si elle tombe très loin de la face.
  const proj = n0.clone().multiplyScalar(d0), far = proj.distanceTo(centroid) > 10 * Math.sqrt(area);
  return { tris, frame: frameOf(round(far ? centroid : proj, 100), round(x, 1e6), round(n0.clone(), 1e6)), area, plane: { n: n0.clone(), p: a0.clone() }, far };
}

// Repère d'esquisse d'un plan (normale sortante n, point p) : la règle ci-dessus, sans arrondi,
// la même que Cad.Face.frame_of_plane (le code et l'éditeur tombent sur le même repère).
export function frameOfPlane(n0, p) {
  const n = n0.clone().normalize(), origin = n.clone().multiplyScalar(n.dot(p));
  const x = Math.abs(n.z) < 0.9 ? new THREE.Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize().cross(n) : new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x);
  x.addScaledVector(n, -x.dot(n)).normalize();
  return frameOf(origin, x, n);
}
const faceVec = (a, i) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
// Plan d'esquisse paramétrique d'une face cliquée : la première feature du journal qui porte ce
// plan (faces de Cad.Face.planes) → « Face.frame feature k », qui suit les paramètres. Sinon
// (face hors de l'arbre, ou origine ramenée au centre d'une face lointaine) : le repère littéral.
export function faceSketch(journal, f) {
  return (!f.far && f.plane && faceRef(journal?.features ?? [], f.plane)) || { frame: f.frame, code: frameCode(f.frame) };
}
export function faceRef(features, plane) {
  for (const ft of features) {
    if (ft.suppressed) continue;
    const k = (ft.faces ?? []).findIndex((a) => faceVec(a, 0).distanceTo(plane.n) < 1e-4 && Math.abs(plane.n.dot(faceVec(a, 3).sub(plane.p))) < 1e-3);
    if (k >= 0) { const a = ft.faces[k]; return { frame: frameOfPlane(faceVec(a, 0), faceVec(a, 3)), code: `Face.frame ${ft.name} ${k}`, ref: [ft.name, k] }; }
  }
  return null;
}
// Repère écrit pour une commande sur la face f : « Face.frame feature k » si elle est reconnue
// (fs = faceSketch : la commande suit la face), sinon littéral ; to(p) : point (x, y) du repère
// de la face cliquée → repère écrit.
export function faceRepere(f, fs) {
  if (!fs?.ref) return { code: frameCode(f.frame), to: (p) => p };
  const F = fs.frame, o = f.frame.origin;
  return { code: fs.code, to: (p) => { const w = o.clone().addScaledVector(f.frame.x, p.x).addScaledVector(f.frame.y, p.y).sub(F.origin); return { x: w.dot(F.x), y: w.dot(F.y) }; } };
}
// Plans « let planN = Face.frame feature k in » du code, repères pris dans le journal.
export function facePlanes(code, journal) {
  const out = {};
  for (const m of code.matchAll(/let\s+([a-z_][\w']*)\s*=\s*Face\.frame\s+([a-z_][\w']*)\s+(\d+)\s+in\b/g)) {
    const a = journal?.features?.find((ft) => ft.name === m[2])?.faces?.[Number(m[3])];
    if (a) out[m[1]] = { frame: frameOfPlane(faceVec(a, 0), faceVec(a, 3)), code: m[1], label: m[1], face: true };
  }
  return out;
}

export function frameOf(origin, x, z) {
  const y = z.clone().cross(x);
  return { origin, x, y, z };
}

export const basePlanes = {
  XY: { frame: frameOf(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)), code: 'Geom.Plane.xy' },
  YZ: { frame: frameOf(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)), code: 'Geom.Plane.yz' },
  // Vu de face comme dans un modeleur : x = X, y = Z (Geom.Plane.xz).
  XZ: { frame: frameOf(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)), code: 'Geom.Plane.xz' },
};
export const frameCode = (f) => `Geom.Frame.make ~origin:${v3(f.origin)} ~x:${v3(f.x)} ~z:${v3(f.z)}`;

// Repère à partir de neuf nombres (origine, x, z), comme « Geom.Frame.make » littéral.
export const frameFromNumbers = (n) => frameOf(new THREE.Vector3(n[0], n[1], n[2]), new THREE.Vector3(n[3], n[4], n[5]), new THREE.Vector3(n[6], n[7], n[8]));

// Contours d'une face plane (planarFace) dans son repère : arêtes vues une seule fois,
// chaînées en boucles ; la plus grande d'abord (contour extérieur), puis les trous.
export function faceLoops(mesh, face) {
  const V = mesh.vertices, T = mesh.triangles, count = new Map();
  const key = (i, j) => (i < j ? `${i},${j}` : `${j},${i}`);
  for (const t of face.tris) for (let k = 0; k < 3; k++) {
    const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)], kk = key(i, j);
    count.set(kk, count.has(kk) ? null : [i, j]);
  }
  const next = new Map();
  for (const e of count.values()) if (e) next.set(e[0], e[1]);
  const f = face.frame, loops = [];
  // Sommets confondus (maillage indexé par Manifold : normalement uniques) : on suit next.
  const seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let i = start;
    while (i != null && !seen.has(i)) { seen.add(i); const p = new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]).sub(f.origin); loop.push({ x: p.dot(f.x), y: p.dot(f.y) }); i = next.get(i); }
    if (loop.length >= 3) loops.push(loop);
  }
  const area = (l) => Math.abs(l.reduce((s, p, k) => s + p.x * l[(k + 1) % l.length].y - l[(k + 1) % l.length].x * p.y, 0)) / 2;
  return loops.sort((a, b) => area(b) - area(a));
}

// Contour fermé rond ? → { c, r } dans le plan de la face.
export function loopCircle(l) {
  if (l.length < 12) return null;
  // Centre aux moindres carrés : exact même si les sommets sont mal répartis sur le cercle.
  const n = l.length, mx = l.reduce((s, p) => s + p.x, 0) / n, my = l.reduce((s, p) => s + p.y, 0) / n; let uu = 0, vv = 0, uv = 0, a = 0, b = 0;
  for (const p of l) { const u = p.x - mx, v = p.y - my, w = u * u + v * v; uu += u * u; vv += v * v; uv += u * v; a += (u * w) / 2; b += (v * w) / 2; }
  const det = uu * vv - uv * uv; if (det < 1e-12) return null;
  const c = { x: mx + (a * vv - b * uv) / det, y: my + (b * uu - a * uv) / det }, d = l.map((p) => Math.hypot(p.x - c.x, p.y - c.y)), r = Math.max(...d);
  return r - Math.min(...d) < 0.01 * r ? { c, r } : null;
}

// Sommets de la pièce projetés sur le plan d'esquisse (repère f), sans doublons : ils
// accrochent le curseur comme les arêtes projetées d'un modeleur (esquisse sur un plan milieu).
export function modelPoints(mesh, f) {
  const seen = new Set(), out = [];
  const { corners, edges } = sharp(mesh), h = (p) => (p[0] - f.origin.x) * f.z.x + (p[1] - f.origin.y) * f.z.y + (p[2] - f.origin.z) * f.z.z;
  // Arêtes vives qui percent le plan d'esquisse : le point de percée accroche aussi.
  const pierced = edges.flatMap(([p, q]) => { const a = h(p), b = h(q); return Math.abs(a) < 1e-6 ? (Math.abs(b) < 1e-6 ? [] : [p]) : Math.abs(b) < 1e-6 ? [q] : a * b < 0 ? [p.map((x, k) => x + ((q[k] - x) * a) / (a - b))] : []; });
  for (const [px, py, pz] of [...corners, ...pierced]) {
    const dx = px - f.origin.x, dy = py - f.origin.y, dz = pz - f.origin.z;
    const x = Math.round((dx * f.x.x + dy * f.x.y + dz * f.x.z) * 100) / 100, y = Math.round((dx * f.y.x + dy * f.y.y + dz * f.y.z) * 100) / 100, k = `${x},${y}`;
    if (!seen.has(k)) { seen.add(k); out.push({ x, y }); }
  }
  return out;
}

// Vrais sommets d'un maillage : bouts d'arêtes vives (> 20°) qui changent de direction. Les
// facettes d'une sphère, d'un cylindre ou d'un bord rond n'en sont pas : on ne s'y accroche pas.
const sharpOf = new WeakMap();
function sharp(mesh) {
  const V = mesh?.vertices, T = mesh?.triangles; if (!V || !T || V.length > 3 * 20000) return { corners: [], edges: [] };
  if (sharpOf.has(mesh)) return sharpOf.get(mesh); const lines = [];
  const ids = new Map(), at = [], id = (i) => { const p = [V[3 * i], V[3 * i + 1], V[3 * i + 2]], k = p.map((x) => Math.round(x * 1e4)).join(); if (!ids.has(k)) { ids.set(k, at.length); at.push(p); } return ids.get(k); };
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], edges = new Map(), ends = new Map();
  for (let t = 0; t < T.length; t += 3) {
    const v = [id(T[t]), id(T[t + 1]), id(T[t + 2])], a = minus(at[v[1]], at[v[0]]), b = minus(at[v[2]], at[v[0]]);
    const n = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
    for (let e = 0; e < 3; e++) {
      const p = Math.min(v[e], v[(e + 1) % 3]), q = Math.max(v[e], v[(e + 1) % 3]), m = edges.get(`${p},${q}`);
      if (!m) edges.set(`${p},${q}`, n);
      else if (dot(m, n) < 0.94) { lines.push([at[p], at[q]]); const d = unit(minus(at[q], at[p])); for (const [w, u, o] of [[p, d, q], [q, d.map((x) => -x), p]]) { if (!ends.has(w)) ends.set(w, []); ends.get(w).push({ u, o }); } }
    }
  }
  // Virage (degrés) d'une ligne d'arêtes en un sommet ; un coude faible (< 20°) est une facette d'arc
  // si un sommet voisin tourne à peu près autant, un vrai sommet sinon (deux droites à 170°).
  const turn = (w) => { const e = ends.get(w); return e.length !== 2 ? 180 : (Math.acos(Math.max(-1, Math.min(1, -dot(e[0].u, e[1].u)))) * 180) / Math.PI; };
  const corner = ([w, e]) => { const a = turn(w); return a > 20 || (a > 1 && !e.some(({ o }) => { const b = turn(o); return b > 0.4 * a && b < 2.5 * a; })); };
  const out = { corners: [...ends].filter(corner).map(([w]) => at[w]), edges: lines };
  sharpOf.set(mesh, out); return out;
}

// Le plan d'une esquisse est-il une face de la pièce, tournée vers side·z ? (une poche qui en part
// doit alors dépasser un peu ; partie d'un plan intérieur, elle commence exactement au plan)
export function openAt(mesh, f, side) {
  const V = mesh?.vertices, T = mesh?.triangles; if (!V || !T) return true;
  const n = f.z, h = (i) => (V[3 * i] - f.origin.x) * n.x + (V[3 * i + 1] - f.origin.y) * n.y + (V[3 * i + 2] - f.origin.z) * n.z;
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t], T[t + 1], T[t + 2]]; if (Math.abs(h(a)) > 1e-4 || Math.abs(h(b)) > 1e-4 || Math.abs(h(c)) > 1e-4) continue;
    const d = (i, k) => V[3 * i + k] - V[3 * a + k], u = [d(b, 0), d(b, 1), d(b, 2)], v = [d(c, 0), d(c, 1), d(c, 2)];
    if (((u[1] * v[2] - u[2] * v[1]) * n.x + (u[2] * v[0] - u[0] * v[2]) * n.y + (u[0] * v[1] - u[1] * v[0]) * n.z) * side > 0) return true;
  }
  return false;
}

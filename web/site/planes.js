// Faces planes de la pièce et plans d'origine : repères d'esquisse et leur code.
import * as THREE from 'three';
import { faceIndex, designation, FACE_REF, cornerCode as pointCode } from './face_names.js';

// Points au micromètre, directions à 1e-5 (au centième, un plan incliné dévierait d'un demi-degré).
const lit = (x, k) => { const s = String(Math.round(x * k) / k + 0), t = s.includes('.') ? s : s + '.'; return x < 0 && t !== '0.' ? `(${t})` : t; };
const v3 = (v, k) => `(Geom.V3.v ${lit(v.x, k)} ${lit(v.y, k)} ${lit(v.z, k)})`;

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
        // Dans le plan : les trois sommets, pas la normale du triangle. Un triangle très effilé (entre
        // deux cercles facettés de pas différents) a une normale faussée par les flottants 32 bits, ou
        // nulle : la tester coupait la face en morceaux (bas d'un anneau réduit à une tranche).
        const { n } = normal(u), on = [0, 1, 2].every((k) => Math.abs(n0.dot(p(T[3 * u + k])) - d0) < 1e-4);
        if (on && (n.length() < 1e-12 || n.dot(n0) > 0)) { seen.add(u); stack.push(u); }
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
// Repère de la face k d'une étape ; up = { k, neg } : y tourné vers une autre face (Cad.Face.on f "nom^autre").
function namedFrame({ ft, k, up }) {
  const a = ft.faces[k], F = frameOfPlane(faceVec(a, 0), faceVec(a, 3));
  if (!up) return F;
  const m = faceVec(ft.faces[up.k], 0), y = m.addScaledVector(F.z, -m.dot(F.z)).multiplyScalar(up.neg ? -1 : 1);
  return y.length() < 1e-6 ? F : frameOf(F.origin, y.normalize().cross(F.z), F.z);
}
// Face en pente : son repère tournerait de 90° si un paramètre la faisait passer de debout à
// couchée. On écrit donc une face vers laquelle pointe déjà son axe y (« ^haut », « ^-haut »), de
// préférence un bout ou une face de boîte, sinon un flanc. '' si aucune ne convient.
function orientation(ft, k) {
  const a = ft.faces[k], F = frameOfPlane(faceVec(a, 0), faceVec(a, 3)), nz = Math.abs(F.z.z);
  if (nz < 1e-6 || nz > 1 - 1e-9) return '';
  let best = '';
  ft.faces.forEach((b, i) => {
    const n = ft.face_names?.[i]; if (!n || (best && /p\d+-p\d+$/.test(n))) return;
    const m = faceVec(b, 0), y = m.addScaledVector(F.z, -m.dot(F.z)); if (y.length() < 0.1) return;
    const c = y.normalize().dot(F.y);
    if (Math.abs(c) > 1 - 1e-9 && (!best || /p\d+-p\d+$/.test(best))) best = `^${c < 0 ? '-' : ''}${n}`;
  });
  return best;
}
// Plan d'esquisse paramétrique d'une face cliquée : la première feature du journal qui porte ce
// plan (faces de Cad.Face.planes) → « Face.on feature "haut" », qui suit les paramètres (par numéro,
// « Face.frame feature k », si son nom est ambigu). Sinon (face hors de l'arbre, facette d'arc, ou origine ramenée au centre d'une face lointaine) : le repère littéral.
// far : accepter aussi une petite face loin de l'origine (son repère est l'origine projetée : gênant
// pour y dessiner, sans effet pour une commande qui y reporte ses points, voir faceRepere).
export function faceSketch(journal, f, far = false) {
  return ((far || !f.far) && f.plane && faceRef(journal?.features ?? [], f.plane)) || { frame: f.frame, code: frameCode(f.frame) };
}
export function faceRef(features, plane) {
  for (const ft of features) {
    if (ft.suppressed) continue;
    const k = (ft.faces ?? []).findIndex((a, i) => designation(ft, i) && faceVec(a, 0).distanceTo(plane.n) < 1e-4 && Math.abs(plane.n.dot(faceVec(a, 3).sub(plane.p))) < 1e-3);
    if (k >= 0) { const a = ft.faces[k], r = designation(ft, k), arg = r.on === 'on' ? r.arg.replace(/"$/, `${orientation(ft, k)}"`) : r.arg; return { frame: frameOfPlane(faceVec(a, 0), faceVec(a, 3)), code: `Face.${r.on} ${ft.name} ${arg}`, ref: [ft.name, arg], upto: (plane) => `Face.${r.upto} ${plane} ${ft.name} ${r.arg}` }; }
  }
  return null;
}
// Repère écrit pour une commande sur la face f : « Face.on feature "nom" » si elle est reconnue
// (fs = faceSketch : la commande suit la face), sinon littéral ; to(p) : point (x, y) du repère
// de la face cliquée → repère écrit.
export function faceRepere(f, fs) {
  if (!fs?.ref) return { code: frameCode(f.frame), to: (p) => p };
  const F = fs.frame, o = f.frame.origin;
  return { code: fs.code, to: (p) => { const w = o.clone().addScaledVector(f.frame.x, p.x).addScaledVector(f.frame.y, p.y).sub(F.origin); return { x: w.dot(F.x), y: w.dot(F.y) }; } };
}
// Plans « let planN = Face.on feature "nom" in » (ou Face.frame feature k) du code, repères pris dans le journal.
export function facePlanes(code, journal) {
  const out = {};
  for (const m of code.matchAll(new RegExp(`let\\s+([a-z_][\\w']*)\\s*=\\s*(${FACE_REF})\\s+in\\b`, 'g'))) {
    const r = faceIndex(journal, m[2]);
    if (r) out[m[1]] = { frame: namedFrame(r), code: m[1], label: m[1], face: true, ref: m[2] };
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
export const frameCode = (f) => `Geom.Frame.make ~origin:${v3(f.origin, 1e3)} ~x:${v3(f.x, 1e5)} ~z:${v3(f.z, 1e5)}`;

// Repère à partir de neuf nombres (origine, x, z), comme « Geom.Frame.make » littéral.
export const frameFromNumbers = (n) => frameOf(new THREE.Vector3(n[0], n[1], n[2]), new THREE.Vector3(n[3], n[4], n[5]), new THREE.Vector3(n[6], n[7], n[8]));

// Contours d'une face plane (planarFace) dans son repère : arêtes vues une seule fois,
// chaînées en boucles ; la plus grande d'abord (contour extérieur), puis les trous.
export function faceLoops(mesh, face) {
  // Au micron d'abord ; si des morceaux ne se referment pas d'eux-mêmes, au centième.
  const fine = boundaryLoops(mesh, face, 1e-3);
  return fine.clean ? fine.loops : boundaryLoops(mesh, face, 0.01).loops;
}
function boundaryLoops(mesh, face, tol) {
  const V = mesh.vertices, T = mesh.triangles, count = new Map();
  const key = (i, j) => (i < j ? `${i},${j}` : `${j},${i}`);
  for (const t of face.tris) for (let k = 0; k < 3; k++) {
    const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)], kk = key(i, j);
    count.set(kk, count.has(kk) ? null : [i, j]);
  }
  const f = face.frame, loops = [];
  const at = (i) => { const p = new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]).sub(f.origin); return { x: p.dot(f.x), y: p.dot(f.y) }; };
  // Puis jonctions en T (un sommet d'un côté posé au milieu d'une arête de l'autre, après une coque ou
  // un congé) : l'arête est coupée à ce sommet, puis les arêtes parcourues dans les deux sens
  // s'annulent ; sans cela, des éclats d'un centième et des contours mêlés.
  // Sommets confondus à tol près (indices distincts après une coque) : un seul.
  const P = new Map(), canon = new Map(), reps = [];
  const one = (i) => {
    if (canon.has(i)) return canon.get(i);
    const q = at(i), r = reps.find((k) => Math.hypot(P.get(k).x - q.x, P.get(k).y - q.y) < tol);
    if (r == null) { P.set(i, q); reps.push(i); }
    canon.set(i, r ?? i); return r ?? i;
  };
  let edges = [...count.values()].filter(Boolean).map(([i, j]) => [one(i), one(j)]).filter(([i, j]) => i !== j);
  for (let pass = 0, split = true; split && pass < 8; pass++) {
    split = false;
    edges = edges.flatMap(([i, j]) => {
      const a = P.get(i), b = P.get(j), L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
      if (L2 < 1e-12) return [[i, j]];
      let best = null, bt = 1;
      for (const [m, q] of P) {
        if (m === i || m === j) continue;
        const t = ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / L2;
        if (t <= 1e-6 || t >= 1 - 1e-6 || t >= bt) continue;
        if (Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / Math.sqrt(L2) < 0.01) { best = m; bt = t; }
      }
      if (best == null) return [[i, j]];
      split = true; return [[i, best], [best, j]];
    });
  }
  const dir = new Map(); for (const [i, j] of edges) dir.set(`${i},${j}`, (dir.get(`${i},${j}`) ?? 0) + 1);
  // Arêtes de bord parcourues une à une (un sommet peut en porter plusieurs : contours qui se
  // touchent) ; les morceaux qui ne se referment pas sont raboutés bout à bout.
  const out = new Map();
  for (const [i, j] of edges) if (!dir.get(`${j},${i}`)) out.set(i, [...(out.get(i) ?? []), j]);
  const chains = [];
  for (const start of out.keys()) {
    while (out.get(start)?.length) {
      const c = [start]; let i = start, j;
      for (; (j = out.get(i)?.shift()) != null && j !== start; i = j) c.push(j);
      chains.push({ c, closed: j === start });
    }
  }
  const near = (a, b) => Math.hypot(P.get(a).x - P.get(b).x, P.get(a).y - P.get(b).y) < 0.05;
  let clean = chains.every((u) => u.closed);
  for (let joined = true; joined; ) {
    joined = false;
    for (const u of chains) for (const v of chains) {
      if (u === v || !u.c.length || !v.c.length || near(u.c[0], u.c.at(-1))) continue;
      if (near(u.c.at(-1), v.c[0])) { u.c.push(...v.c); v.c = []; joined = true; clean = false; }
    }
  }
  for (const { c } of chains) if (c.length >= 3) loops.push(c.map((i) => P.get(i)));
  const area = (l) => Math.abs(l.reduce((s, p, k) => s + p.x * l[(k + 1) % l.length].y - l[(k + 1) % l.length].x * p.y, 0)) / 2;
  // Deux faces confondues (deux corps qui se touchent, vus ensemble) : chaque contour une fois.
  const box = (l) => [Math.min(...l.map((p) => p.x)), Math.min(...l.map((p) => p.y)), Math.max(...l.map((p) => p.x)), Math.max(...l.map((p) => p.y))];
  const kept = [];
  for (const l of loops.sort((a, b) => area(b) - area(a))) {
    const b = box(l), A = area(l);
    const per = l.reduce((a, p, k) => a + Math.hypot(l[(k + 1) % l.length].x - p.x, l[(k + 1) % l.length].y - p.y), 0);
    if (A < 0.05 * per) { clean = false; continue; } // éclat d'un centième le long d'un bord
    if (!kept.some((k) => Math.abs(area(k) - A) <= 0.01 * A && box(k).every((v, n) => Math.abs(v - b[n]) < 0.05))) kept.push(l);
  }
  return { loops: kept, clean };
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

// Sommets qui accrochent, parmi ceux du maillage : coins (trois arêtes vives, ou deux qui
// tournent), quadrants des bords ronds (là où le bord projeté rebrousse en x ou en y), et
// points où une arête vive touche le plan d'esquisse. Les
// sommets d'une surface courbe, dus au seul découpage en triangles, n'en sont pas.
function snapVertices(mesh, X, Y, Z) {
  const V = mesh.vertices, T = mesh.triangles, edge = new Map(), at = new Map(), n = V.length / 3, normal = (t) => {
    const [a, b, c] = [T[t], T[t + 1], T[t + 2]].map((i) => 3 * i), u = [0, 1, 2].map((k) => V[b + k] - V[a + k]), v = [0, 1, 2].map((k) => V[c + k] - V[a + k]);
    const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...w); return l < 1e-9 ? null : w.map((x) => x / l); // triangle réduit à une arête
  };
  const link = (i, j) => { for (const [a, b] of [[i, j], [j, i]]) (at.get(a) ?? at.set(a, []).get(a)).push(b); };
  for (let t = 0; t < T.length; t += 3) {
    const m = normal(t); if (!m) continue;
    for (let k = 0; k < 3; k++) {
      const i = T[t + k], j = T[t + ((k + 1) % 3)], id = Math.min(i, j) * n + Math.max(i, j), o = edge.get(id);
      if (!o) edge.set(id, m); else if (o[0] * m[0] + o[1] * m[1] + o[2] * m[2] < 0.9) link(i, j); // arête vive : plus de 25°
    }
  }
  const back = (a, p, b) => { const d = p - a, e = b - p; return Math.abs(d) + Math.abs(e) > 1e-4 && d * e <= 1e-9; };
  return [...at].filter(([p, nb]) => {
    if (nb.length !== 2 || Math.abs(Z(p)) < 1e-3) return true;
    const [a, b] = nb, d = [0, 1, 2].map((k) => V[3 * p + k] - V[3 * a + k]), e = [0, 1, 2].map((k) => V[3 * b + k] - V[3 * p + k]);
    const l = Math.hypot(...d), m = Math.hypot(...e), turn = d[0] * e[0] + d[1] * e[1] + d[2] * e[2];
    if (turn < (Math.min(l, m) > 5 ? 0.9925 : 0.86) * l * m) return true; // tourne de plus de 30° (7° entre deux longs côtés : un grand rond est découpé plus fin)
    return back(X(a), X(p), X(b)) || back(Y(a), Y(p), Y(b));
  }).map(([p]) => p);
}

// Pièce projetée sur le plan d'esquisse (repère f), sans doublons : tous ses sommets cadrent la
// vue ; ceux de `snaps` accrochent le curseur, comme les arêtes projetées d'un modeleur.
export function modelPoints(mesh, f) {
  const V = mesh?.vertices; if (!V || V.length > 3 * 20000) return [];
  const along = (a) => (i) => (V[3 * i] - f.origin.x) * a.x + (V[3 * i + 1] - f.origin.y) * a.y + (V[3 * i + 2] - f.origin.z) * a.z, X = along(f.x), Y = along(f.y), Z = along(f.z);
  const project = (ids) => { const seen = new Map(), r = (v) => Math.round(v * 100) / 100; for (const i of ids) { const x = r(X(i)), y = r(Y(i)); seen.set(`${x},${y}`, { x, y }); } return [...seen.values()]; };
  const all = Array.from({ length: V.length / 3 }, (_, i) => i), out = project(all);
  out.front = all.reduce((m, i) => Math.max(m, Z(i)), 0); // ce que la pièce dépasse devant le plan (vers la caméra)
  out.snaps = project(snapVertices(mesh, X, Y, Z));
  return out;
}

// Sommets de la face qui porte l'esquisse (plan « Face.on feature "nom" », écrit tel quel ou par
// un plan nommé), en coordonnées du plan : { face (faceIndex), pts: [{ x, y }] }, ou null.
// Un point accroché à l'un d'eux s'écrit « Face.point_x feature "nom" "p3" » : il suit la face.
export function faceCorners(journal, planeCode, planes, f) {
  const face = faceIndex(journal, /^Face\./.test(planeCode ?? '') ? planeCode : planes?.[planeCode]?.ref ?? '');
  if (!face) return null;
  const a = face.ft.faces[face.k], pts = [];
  for (let i = 6; i + 2 < a.length; i += 3) { const d = faceVec(a, i).sub(f.origin); pts.push({ x: d.dot(f.x), y: d.dot(f.y) }); }
  return { face, pts };
}

// Coordonnée d'un bord de face écrite par un de ses sommets : code(k, v) = « Face.point_x feature
// "nom" "p3" » pour un sommet dont la coordonnée k ('x' ou 'y') vaut v, ou null. C = faceCorners(…).
export function cornerCode(C, k, v) {
  const i = C ? C.pts.findIndex((p) => Math.abs(p[k] - v) < 2e-3) : -1;
  return i < 0 ? null : pointCode(C.face, k, i);
}

// Le plan d'une esquisse est-il une face de la pièce, tournée vers side·z ? (une poche qui en part
// doit alors dépasser un peu ; partie d'un plan intérieur, elle commence exactement au plan)
// Vrai si le point p (sur le plan f) est sur une face de la pièce tournée vers +z de f : la matière
// est juste derrière lui (une extrusion tirée vers -z y entre).
export function overFace(mesh, f, p) {
  const V = mesh?.vertices, T = mesh?.triangles; if (!V || !T) return false;
  const n = f.z, at = (i) => ({ x: V[3 * i], y: V[3 * i + 1], z: V[3 * i + 2] }), h = (q) => (q.x - f.origin.x) * n.x + (q.y - f.origin.y) * n.y + (q.z - f.origin.z) * n.z;
  const uv = (q) => { const d = { x: q.x - f.origin.x, y: q.y - f.origin.y, z: q.z - f.origin.z }; return [d.x * f.x.x + d.y * f.x.y + d.z * f.x.z, d.x * f.y.x + d.y * f.y.y + d.z * f.y.z]; };
  const [px, py] = uv(p);
  for (let t = 0; t < T.length; t += 3) {
    const A = at(T[t]), B = at(T[t + 1]), C = at(T[t + 2]); if (Math.abs(h(A)) > 1e-4 || Math.abs(h(B)) > 1e-4 || Math.abs(h(C)) > 1e-4) continue;
    const [a, b, c] = [uv(A), uv(B), uv(C)], cr = (o, q) => (q[0] - o[0]) * (py - o[1]) - (q[1] - o[1]) * (px - o[0]), s = Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    if (s <= 0) continue; // tournée vers -z
    if (cr(a, b) >= -1e-9 && cr(b, c) >= -1e-9 && cr(c, a) >= -1e-9) return true;
  }
  return false;
}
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

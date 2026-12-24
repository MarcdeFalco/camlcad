// Mise en plan, géométrie d'une vue (Black Book ch. 11) : un maillage vu dans une direction
// donne ses arêtes vives (angle > 20° : les facettes des cylindres n'en sont pas) et ses
// contours apparents (arête entre une facette tournée vers l'œil et une autre de dos), en
// traits visibles ou cachés ; ses cercles et arcs (trous, congés, perçages) vus de face ;
// en coupe, la matière devant le plan est ôtée et la section hachurée.
import { RayBvh } from './ray_bvh.js';

export const ORIENTS = {
  face: { name: 'Face', eye: [0, -1, 0], up: [0, 0, 1] },
  arriere: { name: 'Arrière', eye: [0, 1, 0], up: [0, 0, 1] },
  dessus: { name: 'Dessus', eye: [0, 0, 1], up: [0, 1, 0] },
  dessous: { name: 'Dessous', eye: [0, 0, -1], up: [0, -1, 0] },
  droite: { name: 'Droite', eye: [1, 0, 0], up: [0, 0, 1] },
  gauche: { name: 'Gauche', eye: [-1, 0, 0], up: [0, 0, 1] },
  iso: { name: 'Isométrique', eye: [1, -1, 1], up: [0, 0, 1] },
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Repère d'une vue : e vers l'observateur, r à droite de l'écran, u en haut.
export function camera(eye, up) {
  const e = unit(eye); let r = cross(up, e);
  if (len(r) < 1e-9) r = cross([0, 1, 0], e);
  r = unit(r);
  return { e, r, u: cross(e, r) };
}
export const project = (cam, p) => [dot(p, cam.r), dot(p, cam.u)];

// Topologie du maillage (sommets fusionnés, arêtes avec leurs triangles), une fois par maillage.
const TOPO = new WeakMap();
function topo(mesh) {
  if (TOPO.has(mesh)) return TOPO.get(mesh);
  const V = mesh.vertices, T = mesh.triangles, ids = new Map(), P = [], remap = new Int32Array(V.length / 3);
  for (let i = 0; i < V.length / 3; i++) {
    const k = `${Math.round(V[3 * i] * 1e4)},${Math.round(V[3 * i + 1] * 1e4)},${Math.round(V[3 * i + 2] * 1e4)}`;
    if (!ids.has(k)) { ids.set(k, P.length); P.push([V[3 * i], V[3 * i + 1], V[3 * i + 2]]); }
    remap[i] = ids.get(k);
  }
  const tris = [], N = [], edges = new Map();
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [remap[T[t]], remap[T[t + 1]], remap[T[t + 2]]];
    const n = cross(sub(P[b], P[a]), sub(P[c], P[a])), l = len(n);
    tris.push([a, b, c]); N.push(l < 1e-9 ? null : [n[0] / l, n[1] / l, n[2] / l]);
    for (const [i, j] of [[a, b], [b, c], [c, a]]) {
      if (i === j) continue;
      const k = i < j ? `${i}|${j}` : `${j}|${i}`;
      if (!edges.has(k)) edges.set(k, { a: Math.min(i, j), b: Math.max(i, j), t: [] });
      edges.get(k).t.push(tris.length - 1);
    }
  }
  const cos20 = Math.cos((20 * Math.PI) / 180), list = [];
  for (const E of edges.values()) {
    const ns = E.t.map((t) => N[t]).filter(Boolean);
    if (ns.length < 2) { list.push({ ...E, sharp: ns.length === 1, n: ns }); continue; }
    list.push({ ...E, sharp: dot(ns[0], ns[1]) < cos20, n: ns.slice(0, 2) });
  }
  if (mesh.partOf) for (const E of list) E.part = mesh.partOf[E.t[0]];
  const r = { P, tris, N, edges: list, circles: circles(P, list.filter((e) => e.sharp)) };
  TOPO.set(mesh, r);
  return r;
}

// Cercles et arcs : chaînes d'arêtes vives coupées aux virages francs, puis cercle par trois
// points vérifié sur tous (au moins 5 segments, tournant tous du même petit angle).
function circles(P, sharp) {
  const adj = new Map(), seen = new Set(), out = [];
  for (const e of sharp) for (const [i, j] of [[e.a, e.b], [e.b, e.a]]) { if (!adj.has(i)) adj.set(i, []); adj.get(i).push(j); }
  const ek = (i, j) => (i < j ? `${i}|${j}` : `${j}|${i}`);
  const walk = (s, n) => {
    const ch = [s, n]; let prev = s, cur = n; seen.add(ek(s, n));
    while (cur !== s && adj.get(cur).length === 2) {
      const nb = adj.get(cur), nx = nb[0] === prev ? nb[1] : nb[0];
      if (seen.has(ek(cur, nx))) break;
      seen.add(ek(cur, nx)); ch.push(nx); prev = cur; cur = nx;
    }
    return ch;
  };
  const chains = [];
  for (const [i, nb] of adj) if (nb.length !== 2) for (const j of nb) if (!seen.has(ek(i, j))) chains.push(walk(i, j));
  for (const [i, nb] of adj) for (const j of nb) if (!seen.has(ek(i, j))) chains.push(walk(i, j));
  for (let ch of chains) {
    const closed = ch.length > 3 && ch[0] === ch[ch.length - 1];
    const turn = (k) => { const d1 = unit(sub(P[ch[k]], P[ch[k - 1]])), d2 = unit(sub(P[ch[k + 1]], P[ch[k]])); return Math.acos(Math.max(-1, Math.min(1, dot(d1, d2)))); };
    if (closed) { // une boucle commence à un coin s'il y en a : un arc n'est pas coupé en deux
      const m = ch.length - 1, tk = (k) => { const d1 = unit(sub(P[ch[k]], P[ch[(k - 1 + m) % m]])), d2 = unit(sub(P[ch[(k + 1) % m]], P[ch[k]])); return Math.acos(Math.max(-1, Math.min(1, dot(d1, d2)))); };
      const k0 = [...Array(m).keys()].find((k) => tk(k) > (25 * Math.PI) / 180 || tk(k) < 0.003);
      if (k0) ch = [...ch.slice(k0, m), ...ch.slice(0, k0 + 1)];
    }
    let run = [ch[0]];
    const flush = () => { if (run.length >= 6) fit(run.map((i) => P[i]), closed && run.length === ch.length, out); };
    for (let k = 1; k < ch.length; k++) {
      run.push(ch[k]);
      if (k < ch.length - 1) { const t = turn(k); if (t > (25 * Math.PI) / 180 || t < 0.003) { flush(); run = [ch[k]]; } }
    }
    flush();
  }
  return out;
}
function fit(pts, closed, out) {
  // les bouts d'un arc ouvert sont souvent des coupes de facette (hors du cercle) : on les écarte
  const In = closed ? pts : pts.slice(1, -1), a = In[0], b = In[Math.floor(In.length / 3)], c = In[Math.floor((2 * In.length) / 3)];
  const ab = sub(b, a), ac = sub(c, a), n = cross(ab, ac), n2 = dot(n, n);
  if (n2 < 1e-12) return;
  const o = add(a, add(cross(n, ab).map((x) => x * dot(ac, ac)), cross(ac, n).map((x) => x * dot(ab, ab))), 1 / (2 * n2));
  const r = In.reduce((t, p) => t + len(sub(p, o)), 0) / In.length, nn = unit(n);
  if (pts.some((p) => Math.abs(len(sub(p, o)) - r) > 0.01 * r + 0.005 || Math.abs(dot(sub(p, o), nn)) > 0.01 * r + 0.005)) return;
  out.push({ c3: o, n3: nn, r, closed, pts });
}

// Segment caché : la pièce (ou la face de coupe) coupe le rayon qui va de son milieu vers l'œil.
const BVH = new WeakMap(); // un par maillage : toutes les vues de la feuille s'en servent
function bvh(mesh) {
  if (!BVH.has(mesh)) { const { vertices: V, triangles: T } = mesh; BVH.set(mesh, new RayBvh(Float32Array.from({ length: 3 * T.length }, (_, i) => V[3 * T[Math.floor(i / 3)] + (i % 3)]))); }
  return BVH.get(mesh);
}
function occluder(mesh, cut, loops, cam) {
  const tree = bvh(mesh);
  return (p, q, nrm) => {
    const m = add(add(p, sub(q, p), 0.5), nrm, 0.01), o = add(m, cam.e, 0.02); let far = Infinity;
    if (cut) { // au-delà du plan de coupe, plus de matière ; sur le plan, la section cache
      const d = dot(sub(cut.p0, o), cut.n) / dot(cam.e, cut.n);
      if (d > 0) { far = d; if (inLoops(project(cam, add(o, cam.e, d)), loops)) return true; }
    }
    const h = tree.hit(o, cam.e, 0.01);
    return h != null && h.t <= far;
  };
}
function inLoops([x, y], loops) {
  let k = false;
  for (const l of loops) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const [xi, yi] = l[i], [xj, yj] = l[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k;
  }
  return k;
}

// Section par un plan (p0, n) : segments chaînés en contours, dans le repère de la vue.
function section(T, cut, cam) {
  const segs = [];
  for (const [a, b, c] of T.tris) {
    const q = [a, b, c].map((i) => T.P[i]), s = q.map((p) => dot(sub(p, cut.p0), cut.n)), pts = [];
    for (let k = 0; k < 3; k++) { const l = (k + 1) % 3; if ((s[k] > 0) !== (s[l] > 0)) pts.push(add(q[k], sub(q[l], q[k]), s[k] / (s[k] - s[l]))); }
    if (pts.length === 2) segs.push(pts.map((p) => project(cam, p)));
  }
  const key = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`, nb = new Map(), used = new Set(), loops = [];
  for (const s of segs) for (const [u, v] of [[s[0], s[1]], [s[1], s[0]]]) { if (!nb.has(key(u))) nb.set(key(u), []); nb.get(key(u)).push(v); }
  for (const [a, b] of segs) {
    if (used.has(`${key(a)}|${key(b)}`)) continue;
    const loop = [a]; let prev = a, cur = b; used.add(`${key(a)}|${key(b)}`); used.add(`${key(b)}|${key(a)}`);
    for (let n = 0; n < segs.length && key(cur) !== key(a); n++) {
      loop.push(cur);
      const nx = (nb.get(key(cur)) ?? []).find((p) => key(p) !== key(prev) && !used.has(`${key(cur)}|${key(p)}`));
      if (!nx) break;
      used.add(`${key(cur)}|${key(nx)}`); used.add(`${key(nx)}|${key(cur)}`); prev = cur; cur = nx;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

// Géométrie d'une vue : { vis, hid : segments [x1, y1, x2, y2, P, Q] (P, Q en 3D) ; circles :
// cercles et arcs vus de face { c, r, c3, closed, a0, a1 } ; loops : section ; box ; rims : cercles et arcs { c3, n3, r, closed, pts } }.
export function viewGeom(mesh, eye, up, { hidden = true, cut = null } = {}) {
  const T = topo(mesh), cam = camera(eye, up), loops = cut ? section(T, cut, cam) : [];
  const behind = (p) => !cut || dot(sub(p, cut.p0), cut.n) <= 1e-6;
  const occ = occluder(mesh, cut, loops, cam), vis = [], hid = [];
  for (const E of T.edges) {
    let p = T.P[E.a], q = T.P[E.b];
    const s = E.n.map((n) => dot(n, cam.e));
    const sil = !E.sharp && s.length === 2 && (s[0] > 1e-3) !== (s[1] > 1e-3); // de face d'un côté, de dos ou par la tranche de l'autre
    if (!E.sharp && !sil) continue;
    if (cut) { // le morceau derrière le plan de coupe
      const bp = behind(p), bq = behind(q);
      if (!bp && !bq) continue;
      if (bp !== bq) { const sp = dot(sub(p, cut.p0), cut.n), sq = dot(sub(q, cut.p0), cut.n), x = add(p, sub(q, p), sp / (sp - sq)); if (bp) q = x; else p = x; }
    }
    const [x1, y1] = project(cam, p), [x2, y2] = project(cam, q);
    if (Math.hypot(x2 - x1, y2 - y1) < 1e-3) continue; // vue de bout
    const nrm = unit(E.n.reduce((acc, n) => add(acc, n), [0, 0, 0]));
    const h = occ(p, q, nrm);
    if (h && !hidden) continue;
    (h ? hid : vis).push([x1, y1, x2, y2, p, q, E.part]);
  }
  const circ = [];
  for (const C of T.circles) {
    if (Math.abs(dot(C.n3, cam.e)) < 0.999 || !behind(C.c3)) continue;
    const c = project(cam, C.c3), ang = C.pts.map((p) => { const [x, y] = project(cam, p); return Math.atan2(y - c[1], x - c[0]); });
    // arc : de a0 à a1 dans le sens trigonométrique de la vue
    let a0 = ang[0], a1 = ang[ang.length - 1], sweep = 0;
    for (let i = 1; i < ang.length; i++) { let d = ang[i] - ang[i - 1]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; sweep += d; }
    if (sweep < 0) [a0, a1] = [a1, a0];
    circ.push({ c, r: C.r, c3: C.c3, pts3: C.pts, closed: C.closed || Math.abs(sweep) > 2 * Math.PI - 0.05, a0, a1, sweep: Math.abs(sweep) });
  }
  const xs = [], ys = [];
  for (const s of [...vis, ...hid]) xs.push(s[0], s[2]), ys.push(s[1], s[3]);
  for (const l of loops) for (const [x, y] of l) xs.push(x), ys.push(y);
  const box = xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, 0, 0];
  return { cam, vis, hid, circles: circ, loops, box, rims: T.circles }; // rims : cercles et arcs, vus sous tout angle (cotes d'encombrement)
}

// Centre de la boîte englobante du maillage (ancre commune des vues alignées).
export function center(mesh) {
  const V = mesh.vertices, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], V[i + k]); hi[k] = Math.max(hi[k], V[i + k]); }
  return { c: lo.map((l, k) => (l + hi[k]) / 2), size: hi.map((h, k) => h - lo[k]) };
}
export { dot, sub, add, cross, unit, len };
// Section du maillage par un plan (cut { p0, n }), contours dans le repère cam { r, u } : l'Intersecter des esquisses.
export const sectionLoops = (mesh, cut, cam) => section(topo(mesh), cut, cam);

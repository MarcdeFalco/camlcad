// Mise en plan, cotes (Black Book ch. 11, Dimension) : une cote tient à la géométrie du
// modèle par des points 3D (sommet, arête, centre et rayon d'un cercle) ; à chaque rendu elle
// se raccroche à l'élément le plus proche de la vue recalculée, si bien qu'elle suit les
// paramètres. Valeurs en mm réels, tracé en mm de feuille.
import { sub, len, dot, project } from './drawing_geom.js';

const fmt = (x) => String(Math.round(x * 100) / 100);
const d3 = (a, b) => len(sub(a, b));
const mid3 = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
const r2 = (x) => Math.round(x * 100) / 100;

// Éléments accrochables d'une vue : sommets, arêtes, cercles (avec ceux des repères de centre).
export function snaps(g) {
  const pts = [], all = [], seen = new Set(), onCircle = new Set(), key = (P) => P.map((x) => Math.round(x * 1000)).join();
  for (const c of g.circles) c.pts3.forEach((P, i) => { if (c.closed || (i > 0 && i < c.pts3.length - 1)) onCircle.add(key(P)); }); // sommets des facettes d'un cercle
  for (const s of [...g.vis, ...g.hid]) for (const P of [s[4], s[5]]) {
    const k = key(P); if (seen.has(k)) continue;
    seen.add(k); all.push(P); if (!onCircle.has(k)) pts.push(P); // à la souris : pas les facettes
  }
  for (const c of g.circles) { pts.push(c.c3); all.push(c.c3); }
  return { pts, all, edges: [...g.vis, ...g.hid], circles: [...g.circles, ...(g.pattern ?? [])], rims: g.rims ?? [] };
}
// Point du vrai cercle C le plus loin dans la direction d (3D) : un bord rond à facettes n'y a pas
// forcément de sommet (Ø8 mesuré 7,99 entre sommets) ; une référence { t: 'x', c3, r, d } le vise.
// null si C est un arc qui ne passe pas par ce point (sommet le plus proche à un bout de l'arc).
export function rimPoint(C, d) {
  const k = dot(d, C.n3), v = d.map((x, i) => x - k * C.n3[i]), l = len(v);
  if (l < 1e-9) return null;
  const p = C.c3.map((x, i) => x + (C.r * v[i]) / l);
  if (C.closed) return p;
  const n = best(C.pts.map((q, i) => i), (i) => d3(C.pts[i], p));
  return n > 0 && n < C.pts.length - 1 ? p : null;
}

// Référence → élément de la vue courante (le plus proche).
export function resolve(ref, S) {
  if (ref.t === 'c') return best(S.circles, (c) => d3(c.c3, ref.c3) + 0.5 * Math.abs(c.r - ref.r));
  if (ref.t === 'p') return best(S.all, (p) => d3(p, ref.p3));
  if (ref.t === 'x') return best(S.rims.filter((c) => rimPoint(c, ref.d)), (c) => d3(c.c3, ref.c3) + Math.abs(c.r - ref.r));
  const dir = unit3(sub(ref.q3, ref.p3));
  return best(S.edges.filter((e) => Math.abs(dotU(unit3(sub(e[5], e[4])), dir)) > 0.99), (e) => d3(mid3(e[4], e[5]), mid3(ref.p3, ref.q3)));
}
const unit3 = (a) => { const l = len(a) || 1; return a.map((x) => x / l); };
const dotU = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function best(list, f) { let b = null, bv = Infinity; for (const x of list) { const v = f(x); if (v < bv) { bv = v; b = x; } } return b; }

// Référence d'un élément accroché (pour la cote enregistrée).
export const refOf = (kind, el) => (kind === 'c' ? { t: 'c', c3: el.c3, r: el.r } : kind === 'p' ? { t: 'p', p3: el } : { t: 'e', p3: el[4], q3: el[5] });

// Mesure d'une cote : { value, text, A, B (vue, mm réels), m (direction), circle? }.
export function measure(dim, S, g) {
  const els = dim.refs.map((r) => resolve(r, S));
  if (els.some((e) => !e)) return null;
  const P = (p) => project(g.cam, p);
  if (dim.refs[0].t === 'c') {
    const c = els[0], diam = c.closed || c.sweep > Math.PI;
    const cs = diam && !c.pattern ? S.circles.filter((o) => !o.pattern && Math.abs(o.r - c.r) < 0.005 && (o.closed || o.sweep > Math.PI)) : [c];
    const same = new Set(cs.map((o) => o.c.map((x) => Math.round(x * 100)).join())).size; // centres distincts dans la vue
    return { circle: c, value: diam ? 2 * c.r : c.r, text: `${same > 1 ? same + '× ' : ''}${diam ? 'Ø' : 'R'}${fmt(diam ? 2 * c.r : c.r)}` };
  }
  const end = (r, e) => (r.t === 'p' ? [P(e)] : r.t === 'x' ? (rimPoint(e, r.d) ? [P(rimPoint(e, r.d))] : null) : [P(e[4]), P(e[5])]);
  const [a, b] = [0, 1].map((i) => (els[i] ? end(dim.refs[i], els[i]) : null));
  if (!a || (dim.refs.length > 1 && !b)) return null;
  let A, B, m;
  if (!b) { if (a.length < 2) return null; [A, B] = a; m = norm2(sub2(B, A)); } // longueur d'une arête
  else if (a.length === 2 && b.length === 2) { // deux arêtes : écart (parallèles) ou distance des milieux
    const u = norm2(sub2(a[1], a[0])); A = mid2(a[0], a[1]);
    const v = norm2(sub2(b[1], b[0]));
    if (Math.abs(u[0] * v[0] + u[1] * v[1]) > 0.99) { const n = [-u[1], u[0]], d = dot2(sub2(b[0], A), n); B = [A[0] + n[0] * d, A[1] + n[1] * d]; m = n; } else { B = mid2(b[0], b[1]); m = norm2(sub2(B, A)); }
  } else if (a.length === 2 || b.length === 2) { // point et arête : distance au support
    const [p, e] = a.length === 1 ? [a[0], b] : [b[0], a], u = norm2(sub2(e[1], e[0])), n = [-u[1], u[0]], d = dot2(sub2(p, e[0]), n);
    A = p; B = [p[0] - n[0] * d, p[1] - n[1] * d]; m = n;
  } else { A = a[0]; B = b[0]; m = dim.mode === 'h' ? [1, 0] : dim.mode === 'v' ? [0, 1] : norm2(sub2(B, A)); }
  if (!Number.isFinite(m[0]) || (m[0] === 0 && m[1] === 0)) m = [1, 0];
  const value = Math.abs(dot2(sub2(B, A), m));
  return { A, B, m, value, text: fmt(value) };
}
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const mid2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const norm2 = (a) => { const l = Math.hypot(a[0], a[1]); return l ? [a[0] / l, a[1] / l] : [0, 0]; };

// Sens d'une cote entre deux points d'après l'endroit où l'on pose le texte.
export function modeFor(A, B, L) {
  const M = mid2(A, B), dx = Math.abs(B[0] - A[0]), dy = Math.abs(B[1] - A[1]);
  if (dx > 1e-6 && Math.abs(L[1] - M[1]) > Math.abs(L[0] - M[0])) return 'h';
  if (dy > 1e-6) return 'v';
  return 'a';
}

const arrow = (x, y, ux, uy) => { // pointe en (x, y), dirigée selon u
  const w = 0.6, l = 2.2;
  return `<path d="M${r2(x)} ${r2(y)} L${r2(x - ux * l - uy * w)} ${r2(y - uy * l + ux * w)} L${r2(x - ux * l + uy * w)} ${r2(y - uy * l - ux * w)} Z" fill="#000" stroke="none"/>`;
};
const label = (x, y, text, ang = 0) => {
  const a = ang > 90 || ang <= -90 ? ang + 180 : ang;
  return `<text x="${r2(x)}" y="${r2(y)}" font-size="3.5" text-anchor="middle" dominant-baseline="auto" stroke="none" fill="#000"${a ? ` transform="rotate(${r2(-a)} ${r2(x)} ${r2(y)})"` : ''}>${text}</text>`;
};

// Tracé d'une cote : toSheet(x, y) passe de la vue (mm réels) à la feuille ; off est la
// position du texte relative à l'ancre (milieu de AB, ou centre du cercle).
export function drawDim(dim, M, toSheet, sel) {
  const cls = `dim${sel ? ' sel' : ''}`, attrs = `class="${cls}" data-dim="${dim.id}" stroke="#000" stroke-width="0.18" fill="none"`;
  if (M.circle) {
    const [cx, cy] = toSheet(...M.circle.c), R = Math.abs(toSheet(M.circle.c[0] + M.circle.r, M.circle.c[1])[0] - cx);
    const Lx = cx + dim.off[0], Ly = cy + dim.off[1], ang = Math.atan2(Ly - cy, Lx - cx);
    const px = cx + R * Math.cos(ang), py = cy + R * Math.sin(ang), side = Lx >= cx ? 1 : -1, w = M.text.length * 2.1 + 2;
    const ux = Math.cos(ang), uy = Math.sin(ang), out = Math.hypot(Lx - cx, Ly - cy) >= R;
    return `<g ${attrs}><line x1="${r2(px)}" y1="${r2(py)}" x2="${r2(Lx)}" y2="${r2(Ly)}"/><line x1="${r2(Lx)}" y1="${r2(Ly)}" x2="${r2(Lx + side * w)}" y2="${r2(Ly)}"/>` +
      arrow(px, py, out ? -ux : ux, out ? -uy : uy) + label(Lx + (side * w) / 2, Ly - 0.8, M.text) + `</g>`;
  }
  const A = toSheet(...M.A), B = toSheet(...M.B), m = norm2([M.m[0], -M.m[1]]), n = [-m[1], m[0]];
  const Mx = (A[0] + B[0]) / 2, My = (A[1] + B[1]) / 2, L = [Mx + dim.off[0], My + dim.off[1]];
  const dA = dot2(sub2(L, A), n), dB = dot2(sub2(L, B), n);
  const A2 = [A[0] + n[0] * dA, A[1] + n[1] * dA], B2 = [B[0] + n[0] * dB, B[1] + n[1] * dB];
  const ext = (P, Q, d) => { if (Math.abs(d) < 0.5) return ''; const s = Math.sign(d); return `<line x1="${r2(P[0] + n[0] * s)}" y1="${r2(P[1] + n[1] * s)}" x2="${r2(Q[0] + n[0] * s * 1.5)}" y2="${r2(Q[1] + n[1] * s * 1.5)}" stroke-width="0.13"/>`; };
  const u = norm2(sub2(B2, A2)), span = Math.hypot(B2[0] - A2[0], B2[1] - A2[1]), inside = span > 9;
  const t = dot2(sub2(L, A2), u), Lp = [A2[0] + u[0] * t, A2[1] + u[1] * t]; // texte sur la ligne de cote
  const ang = (Math.atan2(-u[1], u[0]) * 180) / Math.PI;
  const ends = inside ? arrow(A2[0], A2[1], -u[0], -u[1]) + arrow(B2[0], B2[1], u[0], u[1]) : arrow(A2[0], A2[1], u[0], u[1]) + arrow(B2[0], B2[1], -u[0], -u[1]);
  const lo = Math.min(0, t - 6), hi = Math.max(span, t + 6), tick = inside ? [0, span] : [-4, span + 4];
  const a0 = Math.min(lo, tick[0]), a1 = Math.max(hi, tick[1]);
  const up = [n[0] * (dot2(n, [0, -1]) >= 0 ? 1 : -1), n[1] * (dot2(n, [0, -1]) >= 0 ? 1 : -1)];
  return `<g ${attrs}>${ext(A, A2, dA)}${ext(B, B2, dB)}<line x1="${r2(A2[0] + u[0] * a0)}" y1="${r2(A2[1] + u[1] * a0)}" x2="${r2(A2[0] + u[0] * a1)}" y2="${r2(A2[1] + u[1] * a1)}"/>${ends}` +
    label(Lp[0] + up[0] * 0.8, Lp[1] + up[1] * 0.8, M.text, ang) + `</g>`;
}

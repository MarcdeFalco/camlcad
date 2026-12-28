// Arcs d'esquisse (Black Book ch. 2 : arc par le centre, oblong, congé d'esquisse).
// Un arc est { c, a, b } (indices de points) parcouru de a vers b dans le sens
// trigonométrique ; dans une boucle, {a:k} le suit de son début à sa fin, {r:k} à l'envers
// (format de Cad.Sketch_desc, voir web/toplevel.ml). Un arc d'ellipse porte en plus e, l'indice
// de l'ellipse (sketch_curves.js).
import { arcGeo, pointOn } from './sketch_curves.js';

const add = (ed, x, y) => (ed.pts.push({ x, y, fixed: false }), ed.pts.length - 1);
const cons = (ed, kind, refs, value) => ed.cons.push(value === undefined ? { kind, refs } : { kind, refs, value });

// Points d'un arc (de a vers b, sens trigonométrique), pour le dessin et l'aperçu.
export function arcPoints(ed, k, rev = false) {
  const g = arcGeo(ed, k), n = Math.max(2, Math.ceil(g.span / (Math.PI / 36)));
  const ps = Array.from({ length: n + 1 }, (_, i) => pointOn(g, g.ta + (g.span * i) / n));
  return rev ? ps.reverse() : ps;
}
export const arcRadius = (ed, k) => { const { c, a } = ed.arcs[k]; return Math.hypot(ed.pts[a].x - ed.pts[c].x, ed.pts[a].y - ed.pts[c].y); };

// Courbe lisse (Catmull-Rom uniforme, 8 facettes par intervalle, comme Cad.Sketch.spline).
export function splinePoints(ed, ids) {
  const a = ids.map((i) => ed.pts[i]), n = a.length, closed = n > 2 && ids[0] === ids[n - 1];
  const at = (i) => (closed ? a[(((i % (n - 1)) + (n - 1)) % (n - 1))] : a[Math.max(0, Math.min(n - 1, i))]);
  const f = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  const out = [{ x: a[0].x, y: a[0].y }];
  for (let i = 0; i < n - 1; i++) for (let k = 1; k <= 8; k++) {
    const t = k / 8, q = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push({ x: f(q[0].x, q[1].x, q[2].x, q[3].x, t), y: f(q[0].y, q[1].y, q[2].y, q[3].y, t) });
  }
  return out;
}

// Suite des indices de points d'une boucle (un arc compte pour son début et sa fin).
export function loopPoints(ed, l) {
  return l.flatMap((it) => {
    if (typeof it === 'number') return [it];
    if (it.s) return it.s;
    const k = it.a ?? it.r, { a, b } = ed.arcs[k];
    return it.a != null ? [a, b] : [b, a];
  });
}
// Contour d'une boucle en coordonnées (arcs échantillonnés), pour l'aperçu d'extrusion.
export function loopOutline(ed, l) {
  return l.flatMap((it) => (typeof it === 'number' ? [{ x: ed.pts[it].x, y: ed.pts[it].y }] : it.s ? splinePoints(ed, it.s) : arcPoints(ed, it.a ?? it.r, it.r != null)));
}

// Oblong centre à centre : deux demi-cercles reliés par deux segments tangents et
// parallèles ; largeur initiale : un tiers de l'entraxe (cote modifiable).
export function slot(ed, c1, q, avoid = []) {
  const A = ed.pts[c1], L = Math.hypot(q.x - A.x, q.y - A.y);
  if (L < 1e-6) return false;
  // Second centre accroché au premier (ou au centre d'un oblong par le centre) : point neuf, sinon l'oblong est nul.
  let c2 = ed.pointAt(q); if (c2 === c1 || (Array.isArray(avoid) && avoid.includes(c2))) c2 = add(ed, q.x, q.y);
  const ux = (q.x - A.x) / L, uy = (q.y - A.y) / L, r = L / 6, nx = -uy * r, ny = ux * r;
  const B = ed.pts[c2];
  const p1 = add(ed, A.x + nx, A.y + ny), p2 = add(ed, A.x - nx, A.y - ny), p3 = add(ed, B.x - nx, B.y - ny), p4 = add(ed, B.x + nx, B.y + ny);
  const k = ed.arcs.length, l = ed.lines.length;
  ed.arcs.push({ c: c1, a: p1, b: p2 }, { c: c2, a: p3, b: p4 });
  ed.lines.push([p2, p3], [p4, p1]);
  ed.loops.push([{ a: k }, { a: k + 1 }]);
  for (const [li, ak] of [[l, k], [l, k + 1], [l + 1, k], [l + 1, k + 1]]) cons(ed, 'tangent_arc', [li, ak]);
  cons(ed, 'parallel', [l, l + 1]);
  cons(ed, 'arc_radius', [k], r);
  return true;
}

// Arc par le centre : centre, début, puis fin (le rayon est celui du début).
export function centerArc(ed, c, a, q) {
  const C = ed.pts[c], A = ed.pts[a], r = Math.hypot(A.x - C.x, A.y - C.y), t = Math.atan2(q.y - C.y, q.x - C.x);
  // Fin sur un sommet existant (extrémité d'une ligne) : ce sommet, pour fermer le contour.
  const n = ed.nearest(q), b = n && n.kind === 'p' && n.i !== c && n.i !== a ? n.i : add(ed, C.x + r * Math.cos(t), C.y + r * Math.sin(t));
  // Fin cliquée sur une ligne ou un cercle (le congé qui vient toucher le Ø70) : elle y reste
  // (sur la ligne, sur le cercle) ; le solveur déplace le centre, le rayon suit.
  if (n && b !== n.i && (n.kind === 'l' || n.kind === 'c')) ed.cons.push({ kind: n.kind === 'l' ? 'on_line' : 'on_circle', refs: [b, n.i] });
  ed.openArcs = new Set([...(ed.openArcs ?? []), ed.arcs.push({ c, a, b }) - 1]); // arc de profil (contour à refermer)
  return true;
}

// Congé d'esquisse au sommet p d'une boucle, entre deux lignes : le sommet devient un arc
// tangent aux deux lignes, de rayon r ; p reste comme point de construction à l'intersection
// des deux lignes (les cotes qui s'y appuient restent valables).
// chamfer : chanfrein de longueur r le long de chaque ligne (segment au lieu de l'arc).
export function fillet(ed, p, r, chamfer = false) {
  for (const l of ed.loops) {
    const j = l.indexOf(p);
    if (j < 0) continue;
    // Voisins le long du contour (un voisin déjà arrondi : le bout de son arc).
    const seq = loopPoints(ed, l), m = seq.length, k0 = seq.indexOf(p), prev = seq[(k0 - 1 + m) % m], next = seq[(k0 + 1) % m];
    const li = ed.lines.findIndex(([a, b]) => (a === prev && b === p) || (a === p && b === prev));
    const lj = ed.lines.findIndex(([a, b]) => (a === p && b === next) || (a === next && b === p));
    if (li < 0 || lj < 0) return 'Congé : le sommet doit relier deux lignes.';
    const P = ed.pts[p], U = ed.pts[prev], V = ed.pts[next];
    const u = norm(U.x - P.x, U.y - P.y), v = norm(V.x - P.x, V.y - P.y);
    const half = Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) / 2;
    if (half < 1e-3 || half > Math.PI / 2 - 1e-3) return 'Congé : sommet plat.';
    const room = Math.min(Math.hypot(U.x - P.x, U.y - P.y), Math.hypot(V.x - P.x, V.y - P.y)); // le congé tient sur les deux côtés
    // Un côté tracé à la main fait 19,999997 pour 20 : on annonce 20, et 20 tapé s'ajuste au côté.
    const max = chamfer ? room : room * Math.tan(half);
    if (r > max && r < max + 1e-4) r = max;
    const t = chamfer ? r : r / Math.tan(half), bis = norm(u.x + v.x, u.y + v.y), d = r / Math.sin(half);
    if (t > room + 1e-9) return `${chamfer ? 'Chanfrein : longueur trop grande' : 'Congé : rayon trop grand'}, au plus ${Math.floor((max + 1e-4) * 100) / 100} mm à ce sommet.`;
    const p1 = add(ed, P.x + u.x * t, P.y + u.y * t), p2 = add(ed, P.x + v.x * t, P.y + v.y * t);
    if (chamfer) {
      ed.lines[li] = ed.lines[li].map((x) => (x === p ? p1 : x));
      ed.lines[lj] = ed.lines[lj].map((x) => (x === p ? p2 : x));
      ed.lines.push([p1, p2]);
      l.splice(j, 1, p1, p2); // le contour va de prev à next
      const keep = ed.lines.length;
      ed.lines.push([prev, p], [p, next]);
      for (const c of ed.cons) if (['length', 'equal_length'].includes(c.kind)) c.refs = c.refs.map((x) => (x === li ? keep : x === lj ? keep + 1 : x));
      cons(ed, 'parallel', [keep, li]); cons(ed, 'parallel', [keep + 1, lj]);
      cons(ed, 'distance', [p, p1], r); cons(ed, 'distance', [p, p2], r);
      return null;
    }
    const c = add(ed, P.x + bis.x * d, P.y + bis.y * d);
    // Les lignes s'arrêtent aux points de tangence.
    ed.lines[li] = ed.lines[li].map((x) => (x === p ? p1 : x));
    ed.lines[lj] = ed.lines[lj].map((x) => (x === p ? p2 : x));
    // Sens : p1 → p2 est trigonométrique si le contour tourne à gauche au sommet.
    const left = (P.x - U.x) * (V.y - P.y) - (P.y - U.y) * (V.x - P.x) > 0, k = ed.arcs.length;
    ed.arcs.push(left ? { c, a: p1, b: p2 } : { c, a: p2, b: p1 });
    l.splice(j, 1, left ? { a: k } : { r: k });
    // p : sommet virtuel, intersection des deux lignes prolongées (lignes de construction,
    // parallèles aux lignes raccourcies et de même origine : alignées). Les longueurs cotées
    // passent sur elles, comme les cotes au sommet virtuel d'un modeleur.
    const keep = ed.lines.length;
    ed.lines.push([prev, p], [p, next]);
    for (const c of ed.cons) if (['length', 'equal_length'].includes(c.kind)) c.refs = c.refs.map((x) => (x === li ? keep : x === lj ? keep + 1 : x));
    cons(ed, 'parallel', [keep, li]); cons(ed, 'parallel', [keep + 1, lj]);
    cons(ed, 'tangent_arc', [li, k]); cons(ed, 'tangent_arc', [lj, k]);
    cons(ed, 'arc_radius', [k], r);
    return null;
  }
  const ll = filletOpenLines(ed, p, r);
  if (ll !== undefined) return ll;
  const la = filletLineArc(ed, p, r);
  return la === undefined ? 'Congé : cliquez un sommet d’un contour, ou le point où une ligne rejoint un arc.' : la;
}

// Congé entre une ligne et un arc qui se rejoignent en p (chemin ouvert : le crochet du
// Black Book ch. 6) : arc de rayon r tangent aux deux ; la ligne et l'arc s'arrêtent aux
// points de tangence ; la ligne d'origine reste en construction (sa cote de longueur aussi).
// Rend null si fait, undefined si p ne relie pas une ligne et un arc, sinon un message.
function filletLineArc(ed, p, r) {
  const li = ed.lines.findIndex(([a, b]) => a === p || b === p), k = ed.arcs.findIndex((a) => a.e == null && (a.a === p || a.b === p));
  if (li < 0 || k < 0) return undefined;
  const U = ed.pts[ed.lines[li][0] === p ? ed.lines[li][1] : ed.lines[li][0]], P = ed.pts[p], A = ed.arcs[k], C = ed.pts[A.c];
  const R = Math.hypot(P.x - C.x, P.y - C.y), L = Math.hypot(U.x - P.x, U.y - P.y), u = norm(U.x - P.x, U.y - P.y), nr = { x: -u.y, y: u.x };
  const TAU = 2 * Math.PI, ccw = (x) => ((x % TAU) + TAU) % TAU, ang = (X) => Math.atan2(X.y - C.y, X.x - C.x);
  const ta = ang(ed.pts[A.a]), span = ccw(ang(ed.pts[A.b]) - ta) || TAU, onArc = (X) => ccw(ang(X) - ta) <= span + 1e-9;
  let best = null;
  for (const s of [1, -1]) for (const e of [1, -1]) {
    // O = P + s r nr + t u, |O − C| = R + e r : second degré en t.
    const D = R + e * r; if (D <= 0) continue;
    const w = { x: P.x + s * r * nr.x - C.x, y: P.y + s * r * nr.y - C.y }, b = w.x * u.x + w.y * u.y, c = w.x * w.x + w.y * w.y - D * D, disc = b * b - c;
    if (disc < 0) continue;
    for (const t of [-b - Math.sqrt(disc), -b + Math.sqrt(disc)]) {
      if (!(t > 1e-6 && t < L - 1e-6)) continue;
      const O = { x: P.x + s * r * nr.x + t * u.x, y: P.y + s * r * nr.y + t * u.y }, dO = Math.hypot(O.x - C.x, O.y - C.y);
      const T2 = { x: C.x + ((O.x - C.x) * R) / dO, y: C.y + ((O.y - C.y) * R) / dO };
      if (!onArc(T2) || Math.hypot(T2.x - P.x, T2.y - P.y) > 4 * r + 1e-9) continue;
      if (!best || t < best.t) best = { t, O, T1: { x: P.x + t * u.x, y: P.y + t * u.y }, T2 };
    }
  }
  if (!best) return 'Congé : rayon trop grand pour cette ligne et cet arc.';
  const p1 = add(ed, best.T1.x, best.T1.y), p2 = add(ed, best.T2.x, best.T2.y), c = add(ed, best.O.x, best.O.y);
  const kk = ([a, b]) => (a < b ? `${a},${b}` : `${b},${a}`), old = kk(ed.lines[li]);
  ed.lines[li] = ed.lines[li].map((x) => (x === p ? p1 : x));
  if (ed.openProfile) ed.openProfile = ed.openProfile.map((x) => (x === old ? kk(ed.lines[li]) : x)); // la ligne raccourcie reste du chemin
  if (A.a === p) A.a = p2; else A.b = p2;
  const a1 = Math.atan2(best.T1.y - best.O.y, best.T1.x - best.O.x), a2 = Math.atan2(best.T2.y - best.O.y, best.T2.x - best.O.x);
  const f = ed.arcs.push(ccw(a2 - a1) < Math.PI ? { c, a: p1, b: p2 } : { c, a: p2, b: p1 }) - 1;
  if (ed.openArcs?.has(k) || ed.openProfile) ed.openArcs = new Set([...(ed.openArcs ?? []), f]);
  const keep = ed.lines.length; // ligne d'origine jusqu'à p, en construction
  ed.lines.push([ed.lines[li][0] === p1 ? p1 : ed.lines[li][0], ed.lines[li][1] === p1 ? p1 : ed.lines[li][1]].map((x) => (x === p1 ? p : x)));
  for (const q of ed.cons) if (['length', 'equal_length'].includes(q.kind)) q.refs = q.refs.map((x) => (x === li ? keep : x));
  cons(ed, 'parallel', [keep, li]); cons(ed, 'on_line', [p1, keep]);
  cons(ed, 'tangent_arc', [li, f]); cons(ed, 'arc_radius', [f], r);
  return null;
}
function norm(x, y) { const n = Math.hypot(x, y) || 1; return { x: x / n, y: y / n }; }

// Congé au sommet p de deux lignes d'un tracé ouvert (pas encore un contour : Black Book ch. 2,
// Practical 2). Comme dans un contour : arc tangent aux deux, lignes raccourcies, sommet gardé
// comme intersection de deux lignes de construction. undefined si p ne joint pas deux lignes.
function filletOpenLines(ed, p, r) {
  const ls = ed.lines.map((l, i) => [l, i]).filter(([l]) => l.includes(p));
  if (ls.length !== 2 || ed.arcs.some((a) => a.a === p || a.b === p)) return undefined;
  const [[L1, li], [L2, lj]] = ls, prev = L1[0] === p ? L1[1] : L1[0], next = L2[0] === p ? L2[1] : L2[0];
  const P = ed.pts[p], U = ed.pts[prev], V = ed.pts[next];
  const u = norm(U.x - P.x, U.y - P.y), v = norm(V.x - P.x, V.y - P.y);
  const half = Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) / 2;
  if (half < 1e-3 || half > Math.PI / 2 - 1e-3) return 'Congé : sommet plat.';
  const t = r / Math.tan(half), bis = norm(u.x + v.x, u.y + v.y), d = r / Math.sin(half);
  if (t > Math.hypot(U.x - P.x, U.y - P.y) || t > Math.hypot(V.x - P.x, V.y - P.y)) return 'Congé : rayon trop grand pour ces lignes.';
  const p1 = add(ed, P.x + u.x * t, P.y + u.y * t), p2 = add(ed, P.x + v.x * t, P.y + v.y * t), c = add(ed, P.x + bis.x * d, P.y + bis.y * d);
  const kk = ([a, b]) => (a < b ? `${a},${b}` : `${b},${a}`), o1 = kk(L1), o2 = kk(L2);
  ed.lines[li] = L1.map((x) => (x === p ? p1 : x)); ed.lines[lj] = L2.map((x) => (x === p ? p2 : x));
  if (ed.openProfile) ed.openProfile = ed.openProfile.map((x) => (x === o1 ? kk(ed.lines[li]) : x === o2 ? kk(ed.lines[lj]) : x));
  const left = (P.x - U.x) * (V.y - P.y) - (P.y - U.y) * (V.x - P.x) > 0, k = ed.arcs.length;
  ed.arcs.push(left ? { c, a: p1, b: p2 } : { c, a: p2, b: p1 });
  ed.openArcs = new Set([...(ed.openArcs ?? []), k]);
  const keep = ed.lines.length;
  ed.lines.push([prev, p], [p, next]);
  for (const q of ed.cons) if (['length', 'equal_length'].includes(q.kind)) q.refs = q.refs.map((x) => (x === li ? keep : x === lj ? keep + 1 : x));
  cons(ed, 'parallel', [keep, li]); cons(ed, 'parallel', [keep + 1, lj]);
  cons(ed, 'tangent_arc', [li, k]); cons(ed, 'tangent_arc', [lj, k]);
  cons(ed, 'arc_radius', [k], r);
  return null;
}

// Copies d'esquisse (Black Book ch. 2 : Mirror, Rectangular Pattern) : les éléments
// sélectionnés sont recopiés et liés aux originaux par des contraintes (symétrie par
// rapport à une ligne, écarts en x et y), ce qui garde la copie associative.
import { loopPoints } from './sketch_arcs.js'; import { splines, splineIndex } from './sketch_splines.js'; import { profileSets } from './sketch_faces.js'; import { key } from './sketch_trim.js';

const cons = (ed, kind, refs, value) => ed.cons.push(value === undefined ? { kind, refs } : { kind, refs, value });

// Points utilisés par les éléments choisis (lignes, cercles, arcs, points).
function usedPoints(ed, items) {
  const s = new Set();
  for (const { kind, i } of items) {
    if (kind === 'p') s.add(i);
    if (kind === 'l') ed.lines[i].forEach((p) => s.add(p));
    if (kind === 'c') s.add(ed.circles[i].c);
    if (kind === 'a') { const a = ed.arcs[i]; [a.c, a.a, a.b, ...(a.e == null ? [] : [ed.ellipses[a.e].a])].forEach((p) => s.add(p)); }
    if (kind === 's') splines(ed)[i].forEach((p) => s.add(p));
    if (kind === 'e') { s.add(ed.ellipses[i].c); s.add(ed.ellipses[i].a); }
  }
  return [...s];
}

// Copie générique : map(p) donne le point image (créé au besoin) ; flip : orientation inversée.
function copy(ed, items, map, flip) {
  const L = new Map(), A = new Map(), S = new Set(), O = new Map(), prof = profileSets(ed), inLoop = new Set();
  const oval = (e) => { if (!O.has(e)) { const o = ed.ellipses[e]; O.set(e, ed.ellipses.push({ ...o, c: map(o.c), a: map(o.a) }) - 1); } return O.get(e); }; // ellipse copiée une fois, même portée par plusieurs arcs
  for (const { kind, i } of items) {
    if (kind === 'l') {
      L.set(i, ed.lines.length); ed.lines.push(ed.lines[i].map(map));
    }
    if (kind === 'c') { const c = ed.circles[i]; ed.circles.push({ c: map(c.c), r: c.r }); cons(ed, 'equal_radius', [i, ed.circles.length - 1]); }
    if (kind === 'a') { const a = ed.arcs[i]; A.set(i, ed.arcs.length); ed.arcs.push({ c: map(a.c), a: map(flip ? a.b : a.a), b: map(flip ? a.a : a.b), ...(a.e == null ? {} : { e: oval(a.e) }) }); if (ed.openArcs?.has(i)) ed.openArcs.add(ed.arcs.length - 1); }
    if (kind === 'e') oval(i);
    if (kind === 's') { S.add(i); splines(ed).push(splines(ed)[i].map(map)); }
  }
  // Boucles entièrement choisies : recopiées (à l'envers si l'orientation est inversée).
  const hasLine = (p, q) => ed.lines.some(([a, b], k) => L.has(k) && ((a === p && b === q) || (a === q && b === p)));
  for (const l of [...ed.loops]) {
    const arcsOk = l.every((it) => typeof it === 'number' || (it.s ? S.has(splineIndex(ed, it.s)) : A.has(it.a ?? it.r)));
    const seq = loopPoints(ed, l);
    const linesOk = l.every((it, k) => {
      const next = l[(k + 1) % l.length];
      if (typeof it !== 'number' || typeof next !== 'number') return true;
      return hasLine(it, next);
    });
    if (!arcsOk || !linesOk || !seq.length) continue;
    seq.forEach((p, k) => inLoop.add(key(p, seq[(k + 1) % seq.length]))); l.forEach((it) => { if (typeof it !== 'number' && !it.s) inLoop.add(it.a ?? it.r); });
    const img = l.map((it) => (typeof it === 'number' ? map(it) : it.s ? { s: flip ? it.s.map(map).reverse() : it.s.map(map) } : it.a != null ? { a: A.get(it.a) } : { r: A.get(it.r) }));
    ed.loops.push(flip ? img.reverse() : img);
  }
  // Une ligne ou un arc de profil copié sans sa boucle entière reste du profil (pas de construction).
  for (const [i, j] of L) { const k = key(...ed.lines[i]); if (prof.lines.has(k) && !inLoop.has(k)) ed.openProfile = [...(ed.openProfile ?? []), key(...ed.lines[j])]; }
  for (const [i, j] of A) if (prof.arcs.has(i) && !inLoop.has(i)) ed.openArcs = new Set([...(ed.openArcs ?? []), j]);
}

// Symétrie par rapport à la ligne `axis` : les points sur l'axe restent eux-mêmes.
export function mirror(ed, items, axis) {
  const [ia, ib] = ed.lines[axis], A = ed.pts[ia], B = ed.pts[ib];
  const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy;
  if (L2 < 1e-12) return 'Symétrie : axe nul.';
  const m = new Map();
  for (const p of usedPoints(ed, items)) {
    const P = ed.pts[p], t = ((P.x - A.x) * dx + (P.y - A.y) * dy) / L2, fx = A.x + t * dx, fy = A.y + t * dy;
    if (Math.hypot(P.x - fx, P.y - fy) < 1e-6 || p === ia || p === ib) { m.set(p, p); continue; }
    // Image confondue avec un point existant (coin d'un rectangle) : ce point, pas un doublon,
    // pour que les lignes copiées se raccordent et ferment le contour.
    const X = 2 * fx - P.x, Y = 2 * fy - P.y, j = ed.pts.findIndex((o) => Math.hypot(o.x - X, o.y - Y) < 1e-3);
    if (j < 0) ed.pts.push({ x: X, y: Y, fixed: false });
    m.set(p, j < 0 ? ed.pts.length - 1 : j);
    cons(ed, 'symmetric', [p, m.get(p), axis]);
  }
  copy(ed, items, (p) => m.get(p), true);
  return null;
}

// Réseau rectangulaire : n exemplaires (original compris) espacés de d le long de x (plan).
export function patternX(ed, items, n, d) {
  if (!(n >= 2)) return 'Réseau : au moins deux exemplaires.';
  const pts = usedPoints(ed, items);
  for (let k = 1; k < n; k++) {
    const m = new Map();
    for (const p of pts) {
      const P = ed.pts[p]; ed.pts.push({ x: P.x + k * d, y: P.y, fixed: false });
      const q = ed.pts.length - 1; m.set(p, q);
      cons(ed, 'hdistance', [p, q], k * d); cons(ed, 'vdistance', [p, q], 0);
    }
    copy(ed, items, (p) => m.get(p), false);
  }
  return null;
}

// Décalage (Offset) d'un contour de lignes : nouveau contour aux côtés parallèles, à la distance
// d (> 0 : vers l'intérieur). Dans une boucle, le contour intérieur est un trou (paroi d'épaisseur d).
// Contour fermé de lignes passant par la ligne `line`, chaque sommet n'ayant que ses deux lignes
// (bord de face projeté, contour tracé au trait) : indices des points dans l'ordre, ou null.
function lineChain(ed, line) {
  const at = new Map();
  ed.lines.forEach(([a, b], i) => { for (const p of [a, b]) at.set(p, [...(at.get(p) ?? []), i]); });
  const [start, first] = ed.lines[line], out = [start];
  for (let p = first, li = line; p !== start; ) {
    const ls = at.get(p);
    if (ls.length !== 2 || out.length > ed.lines.length) return null;
    out.push(p); li = ls[0] === li ? ls[1] : ls[0];
    const [a, b] = ed.lines[li]; p = a === p ? b : a;
  }
  return out.length >= 3 && at.get(start).length === 2 ? out : null;
}

export function offsetLoop(ed, line, d) {
  const loop0 = ed.loops.find((l) => l.every((it) => typeof it === 'number') && l.some((p, k) => { const q = l[(k + 1) % l.length]; const [a, b] = ed.lines[line]; return (p === a && q === b) || (p === b && q === a); }));
  const loop = loop0 ?? lineChain(ed, line);
  if (!loop) return 'Décalage : cliquez une ligne d’un contour fermé fait de lignes.';
  // Bord de face projeté : la paroi va de lui au contour décalé. Il devient un contour de profil,
  // et les autres bords projetés de la face (le trou d'une coque) aussi.
  if (!loop0) {
    const inLoop = new Set(ed.loops.flat());
    const proj = ed.lines.map((_, i) => lineChain(ed, i)).filter((c) => c && c.every((p) => ed.pts[p].fixed && !inLoop.has(p)));
    for (const c of [loop, ...proj]) if (!c.some((p) => inLoop.has(p))) { ed.loops.push(c); c.forEach((p) => inLoop.add(p)); }
  }
  const n = loop.length, P = loop.map((i) => ed.pts[i]);
  const area = P.reduce((s, p, k) => s + p.x * P[(k + 1) % n].y - P[(k + 1) % n].x * p.y, 0);
  const sgn = area > 0 ? 1 : -1; // normale intérieure : à gauche si le contour tourne dans le sens direct
  const edges = loop.map((p, k) => {
    const q = loop[(k + 1) % n], li = ed.lines.findIndex(([a, b]) => (a === p && b === q) || (a === q && b === p));
    const A = ed.pts[p], B = ed.pts[q], L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    return { li, nx: (-sgn * (B.y - A.y)) / L, ny: (sgn * (B.x - A.x)) / L };
  });
  if (edges.some((e) => e.li < 0)) return 'Décalage : contour sans ses lignes.';
  const Q = loop.map((p, k) => {
    const e0 = edges[(k - 1 + n) % n], e1 = edges[k], c = 1 + e0.nx * e1.nx + e0.ny * e1.ny;
    return { x: P[k].x + (d * (e0.nx + e1.nx)) / c, y: P[k].y + (d * (e0.ny + e1.ny)) / c, fixed: false };
  });
  // Vers l'intérieur, au-delà de la demi-largeur : des côtés se retourneraient (contour croisé).
  const flips = Q.some((A, k) => { const B = Q[(k + 1) % n], a = P[k], b = P[(k + 1) % n]; return (B.x - A.x) * (b.x - a.x) + (B.y - A.y) * (b.y - a.y) <= 1e-9; });
  if (flips) return 'Décalage trop grand vers l’intérieur : le contour se retournerait.';
  const q = Q.map((X) => ed.pts.push(X) - 1);
  const l0 = ed.lines.length;
  q.forEach((p, k) => ed.lines.push([p, q[(k + 1) % n]]));
  edges.forEach((e, k) => { cons(ed, 'parallel', [l0 + k, e.li]); cons(ed, 'point_line_distance', [q[k], e.li], Math.abs(d)); });
  ed.loops.push(q);
  return null;
}

// Réseau circulaire autour du point `center` : n exemplaires (original compris) sur l'angle
// total `total` (360 : tour complet). Chaque point copié est à la même distance du centre que
// son original (rayons de construction de même longueur) et tourné de k × pas (angle orienté).
export function patternCirc(ed, items, center, n, total = 360) {
  if (!(n >= 2)) return 'Réseau : au moins deux exemplaires.';
  const step = total >= 360 ? 360 / n : total / (n - 1), C = ed.pts[center];
  const pts = usedPoints(ed, items).filter((p) => p !== center);
  const rad = new Map(pts.map((p) => { ed.lines.push([center, p]); return [p, ed.lines.length - 1]; }));
  for (let k = 1; k < n; k++) {
    const m = new Map([[center, center]]), a = (k * step * Math.PI) / 180;
    for (const p of pts) {
      const P = ed.pts[p], dx = P.x - C.x, dy = P.y - C.y;
      ed.pts.push({ x: C.x + dx * Math.cos(a) - dy * Math.sin(a), y: C.y + dx * Math.sin(a) + dy * Math.cos(a), fixed: false });
      const q = ed.pts.length - 1; m.set(p, q);
      ed.lines.push([center, q]); const lq = ed.lines.length - 1;
      cons(ed, 'equal_length', [rad.get(p), lq]); cons(ed, 'angle', [rad.get(p), lq], ((k * step + 180) % 360) - 180);
    }
    copy(ed, items, (p) => m.get(p), false);
  }
  return null;
}

// Projeter (Black Book ch. 3, Project et Intersect) : le contour de la face d'appui (ed.faceLoops)
// devient des points fixes et des lignes de construction, pour s'y accrocher. Sur un autre plan, la
// coupe de la pièce (ed.cutLoops) devient un profil prêt à extruder ; un contour rond, un cercle.
const r2 = (x) => Math.round(x * 100) / 100;
function asCircle(l) {
  if (l.length < 16) return null;
  const c = l.reduce((s, p) => ({ x: s.x + p.x / l.length, y: s.y + p.y / l.length }), { x: 0, y: 0 }), R = l.map((p) => Math.hypot(p.x - c.x, p.y - c.y)), r = Math.max(...R);
  const side = Math.max(...l.map((p, i) => { const q = l[(i + 1) % l.length]; return Math.hypot(q.x - p.x, q.y - p.y); }));
  return r - Math.min(...R) < 0.004 * r && side < 0.5 * r ? { ...c, r } : null;
}
// Contour d'une face nettoyé : sans pas de moins de 0,05 mm ni sommets à moins de 0,03 mm de la
// droite de leurs voisins (raccords de congés à un centième près, qui feraient des zigzags et
// retourneraient un décalage) ; vide pour un éclat du maillage.
function cleanLoop(l0) {
  let l = l0.filter((p, k) => { const q = l0[(k + 1) % l0.length]; return Math.hypot(q.x - p.x, q.y - p.y) >= 0.05; });
  for (let again = true; again && l.length > 3; ) {
    again = false;
    for (let k = 0; k < l.length && l.length > 3; k++) {
      const a = l[(k + l.length - 1) % l.length], p = l[k], b = l[(k + 1) % l.length], L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L > 1e-9 && Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / L < 0.03) { l.splice(k, 1); again = true; k--; }
    }
  }
  // Éclat (triangle d'un centième d'épaisseur le long d'un bord) : pas un contour.
  const area = Math.abs(l.reduce((a, p, k) => { const q = l[(k + 1) % l.length]; return a + p.x * q.y - q.x * p.y; }, 0)) / 2;
  const per = l.reduce((a, p, k) => { const q = l[(k + 1) % l.length]; return a + Math.hypot(q.x - p.x, q.y - p.y); }, 0);
  return area < 0.05 * per ? [] : l;
}

export function projectFace(ed) {
  const loops = ed.faceLoops ?? ed.cutLoops;
  if (!loops?.length) return false;
  for (const l0 of loops) {
    const l = cleanLoop(l0);
    if (l.length < 3) continue;
    const first = ed.pts.length, cut = !ed.faceLoops, c = cut && asCircle(l);
    if (c) {
      ed.pts.push({ x: r2(c.x), y: r2(c.y), fixed: true }); ed.circles.push({ c: first, r: r2(c.r) });
      ed.cons.push({ kind: 'radius', refs: [ed.circles.length - 1], value: r2(c.r) });
      continue;
    }
    l.forEach((p) => ed.pts.push({ x: r2(p.x), y: r2(p.y), fixed: true }));
    l.forEach((_, k) => ed.lines.push([first + k, first + ((k + 1) % l.length)]));
    if (cut) ed.loops.push(l.map((_, k) => first + k));
  }
  ed.faceLoops = ed.cutLoops = null;
  return true;
}

// Échelle d'esquisse (ch. 2, Sketch Scale) : tout est multiplié par k depuis l'origine du plan,
// cotes comprises (les angles restent).
export function scaleSketch(ed, k) {
  for (const p of ed.pts) { p.x *= k; p.y *= k; }
  for (const c of ed.circles) c.r *= k;
  for (const e of ed.ellipses ?? []) e.ry *= k;
  const LEN = ['length', 'distance', 'hdistance', 'vdistance', 'radius', 'arc_radius', 'point_line_distance'];
  for (const c of ed.cons) if (c.value != null && LEN.includes(c.kind)) {
    c.value *= k;
    if (c.expr?.startsWith('Face.')) delete c.expr; // un sommet de la face, lui, n'a pas bougé
    else if (c.expr) c.expr = `(${c.expr}) *. ${/\./.test(String(k)) ? k : `${k}.`}`; // cote en expression : elle suit encore son paramètre
  }
}

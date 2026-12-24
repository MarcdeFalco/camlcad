// Lecture d'un DXF texte comme dessin (drawing_curves.js) : lignes, arcs, cercles, polylignes (arcs
// compris), ellipses, splines et blocs insérés ; unité du fichier convertie en mm.
import { Drawing, ID, mul, apply } from './drawing_curves.js';

const UNIT = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 8: 25.4e-6, 9: 0.0254, 10: 914.4, 13: 0.001, 14: 100 };
const rad = (d) => (d * Math.PI) / 180;

// Entités d'une section : { type, g(code, défaut), all(code), pairs }.
function entities(pairs) {
  const out = [];
  for (const [c, v] of pairs) { if (c === 0) out.push({ type: v, pairs: [] }); else out[out.length - 1]?.pairs.push([c, v]); }
  for (const e of out) { e.all = (c) => e.pairs.filter((p) => p[0] === c).map((p) => Number(p[1])); e.g = (c, d = 0) => { const p = e.pairs.find((q) => q[0] === c); return p ? Number(p[1]) : d; }; e.s = (c) => e.pairs.find((q) => q[0] === c)?.[1]; }
  return out;
}

function polyline(g, m, V, closed) { // sommets { x, y, b } : b = tan(angle / 4) de l'arc qui en part
  const n = V.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p = V[i], q = V[(i + 1) % n];
    if (!p.b) { g.line(apply(m, p), apply(m, q)); continue; }
    const h = (1 / p.b - p.b) / 4, c = { x: (p.x + q.x) / 2 - h * (q.y - p.y), y: (p.y + q.y) / 2 + h * (q.x - p.x) }, r = Math.hypot(p.x - c.x, p.y - c.y), t = Math.atan2(p.y - c.y, p.x - c.x);
    g.oval(m, c, { x: r, y: 0 }, { x: 0, y: r }, t, t + 4 * Math.atan(p.b));
  }
}

function spline(g, m, e) { // NURBS, algorithme de de Boor en coordonnées homogènes
  const p = e.g(71, 3), U = e.all(40), X = e.all(10), Y = e.all(20), W = e.all(41);
  const C = X.map((x, i) => { const w = W[i] || 1, q = apply(m, { x, y: Y[i] }); return [q.x * w, q.y * w, w]; });
  if (C.length <= p || U.length < C.length + p + 1) { const F = e.all(11).map((x, i) => apply(m, { x, y: e.all(21)[i] })); F.slice(1).forEach((q, i) => g.line(F[i], q)); return; }
  const spans = []; for (let k = p; k < C.length; k++) if (U[k + 1] > U[k]) spans.push(k);
  for (const k of spans) g.curve((t) => {
    const d = Array.from({ length: p + 1 }, (_, j) => C[k - p + j].slice());
    for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) { const a = (t - U[k - p + j]) / (U[k + 1 + j - r] - U[k - p + j]); d[j] = d[j].map((x, i) => (1 - a) * d[j - 1][i] + a * x); }
    return { x: d[p][0] / d[p][2], y: d[p][1] / d[p][2] };
  }, U[k], U[k + 1], 2);
}

export function readDxf(source) {
  if (/^AutoCAD Binary DXF/.test(source)) throw new Error('DXF binaire : enregistrez-le en DXF texte (ASCII).');
  const L = source.split(/\r\n|\r|\n/), pairs = [];
  for (let i = 0; i + 1 < L.length; i += 2) { const c = Number(L[i]); if (!L[i].trim() || !Number.isInteger(c)) { if (pairs.length) break; throw new Error('DXF illisible.'); } pairs.push([c, L[i + 1].trim()]); }
  const section = (name) => { const a = pairs.findIndex(([c, v], i) => c === 2 && v === name && pairs[i - 1]?.[1] === 'SECTION'); if (a < 0) return []; const n = pairs.slice(a + 1).findIndex(([c, v]) => c === 0 && v === 'ENDSEC'); return pairs.slice(a + 1, n < 0 ? undefined : a + 1 + n); };
  const head = section('HEADER'), iu = head.findIndex(([c, v]) => c === 9 && v === '$INSUNITS'), k = UNIT[iu < 0 ? 4 : Number(head[iu + 1]?.[1])] ?? 1;
  const g = new Drawing(), blocks = new Map(); let block = null;
  for (const e of entities(section('BLOCKS'))) { if (e.type === 'BLOCK') blocks.set(e.s(2), (block = { x: e.g(10), y: e.g(20), items: [] })); else if (e.type === 'ENDBLK') block = null; else block?.items.push(e); }
  const draw = (list, m0, depth) => {
    let poly = null;
    for (const e of list) {
      g.step();
      const m = e.g(230, 1) < 0 && !['LINE', 'ELLIPSE', 'SPLINE'].includes(e.type) ? mul(m0, [-1, 0, 0, 1, 0, 0]) : m0; // normale vers le bas : x retourné
      const c = { x: e.g(10), y: e.g(20) }, r = e.g(40);
      switch (e.type) {
        case 'LINE': g.line(apply(m, c), apply(m, { x: e.g(11), y: e.g(21) })); break;
        case 'CIRCLE': g.oval(m, c, { x: r, y: 0 }, { x: 0, y: r }, 0, 2 * Math.PI); break;
        case 'ARC': { const a = rad(e.g(50)); let b = rad(e.g(51)); while (b <= a) b += 2 * Math.PI; g.oval(m, c, { x: r, y: 0 }, { x: 0, y: r }, a, b); break; }
        case 'ELLIPSE': { const u = { x: e.g(11), y: e.g(21) }, a = e.g(41), s = e.g(230, 1) < 0 ? -r : r; let b = e.g(42, 2 * Math.PI); while (b <= a) b += 2 * Math.PI; g.oval(m, c, u, { x: -u.y * s, y: u.x * s }, a, b); break; }
        case 'LWPOLYLINE': { const V = []; for (const [k2, v] of e.pairs) { if (k2 === 10) V.push({ x: Number(v), y: 0, b: 0 }); else if (k2 === 20 && V.length) V[V.length - 1].y = Number(v); else if (k2 === 42 && V.length) V[V.length - 1].b = Number(v); } polyline(g, m, V, e.g(70) & 1); break; }
        case 'POLYLINE': poly = { m, V: [], closed: e.g(70) & 1 }; break;
        case 'VERTEX': if (!(e.g(70) & 16)) poly?.V.push({ ...c, b: e.g(42) }); break;
        case 'SEQEND': if (poly) polyline(g, poly.m, poly.V, poly.closed); poly = null; break;
        case 'SPLINE': spline(g, m, e); break;
        case 'INSERT': { const b = blocks.get(e.s(2)), t = rad(e.g(50)), [x, y] = [e.g(41, 1), e.g(42, 1)]; if (b && depth < 10) draw(b.items, mul(mul(m, [Math.cos(t) * x, Math.sin(t) * x, -Math.sin(t) * y, Math.cos(t) * y, c.x, c.y]), [1, 0, 0, 1, -b.x, -b.y]), depth + 1); break; }
        case 'TEXT': case 'MTEXT': g.skipped.add('texte'); break;
        case 'DIMENSION': g.skipped.add('cotes'); break;
        case 'HATCH': g.skipped.add('hachures'); break;
        default:
      }
    }
  };
  draw(entities(section('ENTITIES')), mul([k, 0, 0, k, 0, 0], ID), 0);
  return g;
}

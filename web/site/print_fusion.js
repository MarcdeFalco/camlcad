// Impression en place : les corps séparés de la pièce le restent-ils une fois tranchés ? Un corps
// imprimé sur la matière d'un autre, une couche plus bas, s'y soude : le jeu vertical doit laisser
// au moins une couche vide. Dans une même couche, le trancheur ferme les fentes de moins de 0,1 mm.
// Maillages : { vertices, triangles }, z = 0 sur le plateau.

const PITCH = 0.2; // mm entre deux lignes de balayage
const CLOSING = 0.055; // PrusaSlicer ferme les fentes de 2 × 0,049 mm (slice_closing_radius) ; marge pour les facettes

// Corps de chaque triangle : parties connexes ; un vide intérieur (volume négatif) va au plus
// petit corps qui l'entoure.
export function bodiesOf({ vertices: V, triangles: T }) {
  const up = Int32Array.from({ length: V.length / 3 }, (_, i) => i);
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < T.length; t += 3) { up[root(T[t])] = root(T[t + 1]); up[root(T[t + 1])] = root(T[t + 2]); }
  const parts = new Map();
  for (let t = 0; t < T.length; t += 3) {
    const r = root(T[t]);
    if (!parts.has(r)) parts.set(r, { vol: 0, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
    const p = parts.get(r), [a, b, c] = [0, 1, 2].map((k) => V.subarray(3 * T[t + k], 3 * T[t + k] + 3));
    p.vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) { p.lo[k] = Math.min(p.lo[k], q[k]); p.hi[k] = Math.max(p.hi[k], q[k]); }
  }
  const solids = [...parts.values()].filter((p) => p.vol > 0).sort((p, q) => p.vol - q.vol);
  solids.forEach((p, i) => { p.id = i; });
  for (const p of parts.values()) p.id ??= solids.find((s) => s.lo.every((x, k) => x <= p.lo[k] && s.hi[k] >= p.hi[k]))?.id ?? 0;
  return { count: solids.length, body: Int32Array.from({ length: T.length / 3 }, (_, t) => parts.get(root(T[3 * t])).id) };
}

// Segments [u0, v0, u1, v1] du contour de chaque corps à la hauteur z (un sommet pile à z compte au-dessus).
function sections(V, T, body, count, tris, z) {
  const out = Array.from({ length: count }, () => []);
  for (const t of tris) {
    const pts = [];
    for (let k = 0; k < 3; k++) {
      const i = 3 * T[3 * t + k], j = 3 * T[3 * t + ((k + 1) % 3)], zi = V[i + 2] - z, zj = V[j + 2] - z;
      if (zi < 0 !== zj < 0) { const u = zi / (zi - zj); pts.push(V[i] + u * (V[j] - V[i]), V[i + 1] + u * (V[j + 1] - V[i + 1])); }
    }
    if (pts.length === 4) out[body[t]].push(pts);
  }
  return out;
}

// Intervalles de matière sur les lignes v = (n + ½)·PITCH : Map n → [début, fin, début, fin…].
function scan(segs, swap) {
  const rows = new Map(), [U, W] = swap ? [1, 0] : [0, 1];
  for (const s of segs) {
    const v0 = s[W] / PITCH - 0.5, v1 = s[2 + W] / PITCH - 0.5;
    for (let n = Math.ceil(Math.min(v0, v1)); n < Math.max(v0, v1); n++) {
      if (!rows.has(n)) rows.set(n, []);
      rows.get(n).push(s[U] + ((n - v0) / (v1 - v0)) * (s[2 + U] - s[U]));
    }
  }
  for (const r of rows.values()) r.sort((a, b) => a - b);
  return rows;
}

// Aire commune de deux balayages, chaque intervalle élargi de [grow] de chaque côté.
function common(A, B, grow = 0) {
  let len = 0;
  for (const [n, a] of A) {
    const b = B.get(n);
    if (!b) continue;
    for (let i = 0; i + 1 < a.length; i += 2) for (let j = 0; j + 1 < b.length; j += 2) len += Math.max(0, Math.min(a[i + 1], b[j + 1]) - Math.max(a[i], b[j]) + 2 * grow);
  }
  return len * PITCH;
}

// Paires de corps soudés à la hauteur de couche h : [{ a, b, area, lo, hi }], area en mm² de contact
// cumulé, lo et hi : première et dernière couche en cause (à partir de 1).
export function fusions({ vertices: V, triangles: T }, { count, body }, h) {
  if (count < 2) return [];
  let top = 0;
  for (let i = 2; i < V.length; i += 3) top = Math.max(top, V[i]);
  const n = Math.max(1, Math.ceil(top / h - 1e-6)), at = (k) => (Math.min(top, (k + 1) * h) + k * h) / 2;
  const tris = Array.from({ length: n }, () => []);
  for (let t = 0; t < T.length / 3; t++) {
    const z = [0, 1, 2].map((k) => V[3 * T[3 * t + k] + 2]);
    for (let k = Math.max(0, Math.floor(Math.min(...z) / h) - 1); k < Math.min(n, Math.ceil(Math.max(...z) / h) + 1); k++) tris[k].push(t);
  }
  const found = new Map();
  let prev = null;
  for (let k = 0; k < n; k++) {
    const segs = sections(V, T, body, count, tris[k], at(k)), xs = segs.map((s) => scan(s, false)), ys = segs.map((s) => scan(s, true));
    for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) {
      let area = Math.max(common(xs[a], xs[b], CLOSING), common(ys[a], ys[b], CLOSING));
      if (prev) area += common(xs[a], prev[b]) + common(prev[a], xs[b]);
      if (area < 0.02) continue;
      const key = a * count + b, f = found.get(key) ?? { a, b, area: 0, lo: k + 1, hi: k + 1 };
      f.area += area; f.hi = k + 1; found.set(key, f);
    }
    prev = xs;
  }
  return [...found.values()].sort((p, q) => q.area - p.area);
}

// Corps qui commencent en l'air (maillons d'une chaîne, bouchon) : [{ body, z }], la pièce étant
// posée à z = 0. Sans support, ils tombent.
export function floating({ vertices: V, triangles: T }, { count, body }) {
  const lo = new Array(count).fill(Infinity);
  for (let t = 0; t < T.length; t++) { const b = body[Math.floor(t / 3)]; lo[b] = Math.min(lo[b], V[3 * T[t] + 2]); }
  return lo.map((z, b) => ({ body: b, z })).filter((f) => f.z > 0.01 && f.z < Infinity);
}
export function floatingText(list, { names }) {
  if (!list.length) return '';
  const mm = (z) => String(Math.round(z * 100) / 100).replace('.', ','), one = list.length === 1;
  return `✗ En l'air : ${list.slice(0, 3).map((f) => `${names ? `« ${names[f.body]} »` : `corps ${f.body + 1}`} (à ${mm(f.z)} mm)`).join(', ')}${list.length > 3 ? '…' : ''}. ${one ? 'Il lui' : 'Il leur'} faut des supports, ou une autre orientation.`;
}

// Phrase du dialogue : [texte, alerte]. names : noms des corps (pièces d'un mécanisme), sinon absents.
export function fusionText(list, { count, names }, h) {
  if (count < 2) return ['', false];
  const mm = String(h).replace('.', ','), who = (f) => (names ? `« ${names[f.a]} » et « ${names[f.b]} »` : `corps ${f.a + 1} et ${f.b + 1}`);
  if (!list.length) return [`✓ ${count} corps, séparés à la couche de ${mm} mm`, false];
  const f = list[0], more = list.length > 1 ? ` (et ${list.length - 1} autre${list.length > 2 ? 's' : ''} contact${list.length > 2 ? 's' : ''})` : '';
  return [`✗ Soudés à la couche de ${mm} mm : ${who(f)}, couches ${f.lo} à ${f.hi}${more}. Il faut un jeu vertical d'au moins une couche.`, true];
}

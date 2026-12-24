// Nervure dans le plan de l'esquisse, jusqu'à la pièce (la nervure d'un modeleur) : la ligne
// tracée borde une région du plan fermée par la coupe de la pièce ; la nervure est cette
// région, épaissie de part et d'autre du plan. Géométrie seule (pas de DOM).
import * as THREE from 'three';

// Coupe de la pièce (maillage three.js) par le plan du repère f : segments en coordonnées du plan.
// Vide si le plan ne traverse pas la pièce (esquisse sur une face : pas de coupe).
export function section(part, f) {
  const g = part?.geometry, pos = g?.attributes?.position;
  if (!pos) return [];
  part.updateMatrixWorld?.();
  const idx = g.index ? g.index.array : null, n = idx ? idx.length : pos.count, segs = [];
  const P = (i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(part.matrixWorld);
  let lo = 0, hi = 0;
  for (let i = 0; i < pos.count; i++) { const z = P(i).sub(f.origin).dot(f.z); lo = Math.min(lo, z); hi = Math.max(hi, z); }
  if (!(lo < -1e-6 && hi > 1e-6)) return [];
  const loc = (v) => { const d = v.clone().sub(f.origin); return { x: d.dot(f.x), y: d.dot(f.y) }; };
  for (let t = 0; t + 2 < n; t += 3) {
    const vs = [0, 1, 2].map((k) => P(idx ? idx[t + k] : t + k)), ds = vs.map((v) => v.clone().sub(f.origin).dot(f.z));
    const cut = [];
    for (let k = 0; k < 3; k++) {
      const a = ds[k], b = ds[(k + 1) % 3];
      // Un sommet dans le plan compte comme au-dessus : la coupe se referme toujours. Interpolée du
      // dessous vers le dessus, une arête donne le même point dans ses deux triangles.
      if (a < 0 !== b < 0) { const [i, j] = a < 0 ? [k, (k + 1) % 3] : [(k + 1) % 3, k]; cut.push(loc(vs[i].clone().lerp(vs[j], ds[i] / (ds[i] - ds[j])))); }
    }
    const u = cut.filter((p, i) => cut.findIndex((q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-9) === i);
    if (u.length === 2) segs.push(u);
  }
  return segs;
}

// La même coupe en contours fermés : segments mis bout à bout, points alignés retirés.
export function sectionLoops(part, f) {
  const key = (p) => `${Math.round(p.x * 1e3)},${Math.round(p.y * 1e3)}`, at = new Map(), out = [];
  const segs = section(part, f).filter(([a, b]) => key(a) !== key(b)).map((s) => ({ s, used: false }));
  for (const g of segs) for (const p of g.s) { const k = key(p); if (!at.has(k)) at.set(k, []); at.get(k).push(g); }
  for (const g of segs) {
    if (g.used) continue;
    g.used = true; const l = [g.s[0]], end = key(g.s[0]); let cur = g.s[1];
    for (;;) {
      if (key(cur) === end) break;
      l.push(cur); const n = at.get(key(cur)).find((h) => !h.used); if (!n) { l.length = 0; break; }
      n.used = true; cur = key(n.s[0]) === key(cur) ? n.s[1] : n.s[0];
    }
    const flat = l.filter((p, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length], L = Math.hypot(b.x - a.x, b.y - a.y); return L < 1e-9 || Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / L > 1e-3; });
    if (flat.length > 2) out.push(flat);
  }
  return out;
}

// Coins de la coupe : sommets où son bord tourne de plus de 15° (les facettes d'un cylindre n'en
// sont pas). L'esquisse s'y accroche avant les autres sommets projetés de la pièce.
export function sectionCorners(segs) {
  const at = new Map(), r = (v) => Math.round(v * 100) / 100 + 0;
  for (const [P, Q] of segs) for (const [a, b] of [[P, Q], [Q, P]]) {
    const L = Math.hypot(b.x - a.x, b.y - a.y), k = `${r(a.x)},${r(a.y)}`;
    if (L > 0.02) (at.get(k) ?? at.set(k, { x: r(a.x), y: r(a.y), dirs: [] }).get(k)).dirs.push([(b.x - a.x) / L, (b.y - a.y) / L]);
  }
  const turns = ([u, v], [s, t]) => Math.abs(u * t - v * s) > 0.26;
  return [...at.values()].filter(({ dirs }) => dirs.some((d) => dirs.some((e) => turns(d, e)))).map(({ x, y }) => ({ x, y, corner: true }));
}

// Distances des bords de la coupe le long du rayon O + s n (s > 0), croissantes, sans doublons.
function hits(segs, O, n) {
  const out = [];
  for (const [P, Q] of segs) {
    const e = { x: Q.x - P.x, y: Q.y - P.y }, den = n.x * e.y - n.y * e.x;
    if (Math.abs(den) < 1e-12) continue;
    const w = { x: P.x - O.x, y: P.y - O.y }, s = (w.x * e.y - w.y * e.x) / den, u = (w.x * n.y - w.y * n.x) / den;
    if (s > 1e-7 && u >= -1e-9 && u <= 1 + 1e-9) out.push(s);
  }
  return out.sort((a, b) => a - b).filter((s, i, a) => i === 0 || s - a[i - 1] > 1e-7);
}
const hit = (segs, O, n) => hits(segs, O, n)[0] ?? Infinity;

// Région balayée depuis la ligne AB, perpendiculairement, du côté side (+1 / -1 : normale à
// gauche / à droite de AB) jusqu'au bord de la coupe. Un bout posé contre une paroi (ou dans la
// matière) : la région va jusqu'à cette paroi, même quand la perpendiculaire s'en écarte. Rend
// le contour (sens direct) ou null si un rayon ne rencontre rien (région ouverte). Exact : entre
// deux sommets de la coupe projetés sur AB, la distance au bord varie linéairement.
export function sweptRegion(segs, A, B, side) {
  const d = { x: B.x - A.x, y: B.y - A.y }, L2 = d.x * d.x + d.y * d.y;
  if (L2 < 1e-12 || !segs.length) return null;
  const L = Math.sqrt(L2), n = { x: (-side * d.y) / L, y: (side * d.x) / L }, eps = 1e-6;
  const at = (t, s) => ({ x: A.x + t * d.x + s * n.x, y: A.y + t * d.y + s * n.y });
  const vs = segs.flat().map((V) => ((V.x - A.x) * d.x + (V.y - A.y) * d.y) / L2), all = [...new Set([eps, 1 - eps, -eps, 1 + eps, ...vs.flatMap((t) => [t - eps, t + eps])])].sort((a, b) => a - b);
  // Vide sous la ligne à l'abscisse t : [début, fin] ; dans la matière, il commence à sa sortie.
  const span = (t) => { const h = hits(segs, at(t, 0), n); return !h.length ? null : h.length % 2 === 0 ? [0, h[0], false] : h.length > 1 ? [h[0], h[1], true] : [0, h[0], null]; }; // dernier : dans la matière, avec du vide plus loin
  const back = [];
  for (const t of all.filter((t) => t >= eps && t <= 1 - eps).reverse()) {
    const v = span(t);
    if (!v) return null;
    back.push(at(t, v[1]));
  }
  // Au-delà d'un bout, tant que le prolongement est dans la matière et que le vide continue.
  const beyond = (ts, t0) => {
    const near = [], far = []; let prev = span(t0);
    for (const t of ts) {
      const v = span(t);
      const gap = Math.max(-t, t - 1) * L; // bout arrondi au centième, à un cheveu de la paroi
      if (!v || (!v[2] && gap > 0.05) || prev[1] - prev[0] < 1e-3 || Math.min(v[1], prev[1]) - Math.max(v[0], prev[0]) < -1e-3) break;
      near.push(at(t, v[0])); far.push(at(t, v[1])); prev = v;
    }
    return [...near, ...far.reverse()];
  };
  return simplify([A, B, ...beyond(all.filter((t) => t > 1), 1 - eps), ...back, ...beyond(all.filter((t) => t < 0).reverse(), eps).reverse()]);
}

// Contour arrondi au centième (comme le code écrit), sans doublons ni sommets alignés.
function simplify(ps) {
  let out = ps.map((p) => ({ x: Math.round(p.x * 100) / 100 + 0, y: Math.round(p.y * 100) / 100 + 0 }));
  for (let changed = true; changed && out.length >= 3;) {
    changed = false;
    for (let i = 0; i < out.length && out.length >= 3; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x), same = Math.hypot(b.x - a.x, b.y - a.y) < 1e-6;
      if (same || Math.abs(cross) < 1e-6 * Math.max(1, Math.hypot(c.x - a.x, c.y - a.y))) { out.splice(i, 1); changed = true; i--; }
    }
  }
  if (out.length < 3) return null;
  const area = out.reduce((a, p, i) => { const q = out[(i + 1) % out.length]; return a + p.x * q.y - q.x * p.y; }, 0);
  return area < 0 ? out.reverse() : out; // sens direct, comme Profile.polygon l'attend
}

// Côté de la pièce pour la ligne AB : celui où le rayon du milieu rencontre la coupe le plus tôt.
export function ribSide(segs, A, B) {
  const M = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }, d = { x: B.x - A.x, y: B.y - A.y }, L = Math.hypot(d.x, d.y) || 1;
  const s = (side) => hit(segs, M, { x: (-side * d.y) / L, y: (side * d.x) / L });
  return s(1) <= s(-1) ? 1 : -1;
}

// Le bout A de la ligne AB est-il dans la matière, ou contre elle (à 0,05 mm) ? Il la suivra alors.
export function touches(segs, A, B) {
  const L = Math.hypot(A.x - B.x, A.y - B.y) || 1, h = hits(segs, A, { x: (A.x - B.x) / L, y: (A.y - B.y) / L });
  return h.length % 2 === 1 || h[0] < 0.05;
}

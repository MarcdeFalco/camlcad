// Aperçu d'un lissage : la même construction que Cad.Loft_smooth (abscisse curviligne depuis
// une direction commune, splines cubiques naturelles), en plus grossier.
import * as THREE from 'three';

const N = 60, SUB = 8;
const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

// N points d'un contour, depuis le point vu du centre dans la direction (dx, dy).
function resample(l, dx, dy) {
  const a = area(l), c = l.reduce((s, p, i) => { const q = l[(i + 1) % l.length], k = p.x * q.y - q.x * p.y; return { x: s.x + (p.x + q.x) * k, y: s.y + (p.y + q.y) * k }; }, { x: 0, y: 0 });
  c.x /= 6 * a; c.y /= 6 * a;
  let best = { d: -1, i: 0, q: l[0] };
  l.forEach((p, i) => {
    const q = l[(i + 1) % l.length], ca = dx * (p.y - c.y) - dy * (p.x - c.x), cb = dx * (q.y - c.y) - dy * (q.x - c.x);
    if ((ca <= 0) === (cb <= 0)) return;
    const t = ca / (ca - cb), w = { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }, d = (w.x - c.x) * dx + (w.y - c.y) * dy;
    if (d > best.d) best = { d, i, q: w };
  });
  const ps = [best.q, ...l.map((_, k) => l[(best.i + 1 + k) % l.length]), best.q], s = [0];
  for (let i = 1; i < ps.length; i++) s.push(s[i - 1] + Math.hypot(ps[i].x - ps[i - 1].x, ps[i].y - ps[i - 1].y));
  const L = s[s.length - 1]; let i = 0;
  return Array.from({ length: N }, (_, k) => {
    const t = (k / N) * L; while (i < ps.length - 2 && s[i + 1] <= t) i++;
    const u = (t - s[i]) / (s[i + 1] - s[i] || 1); return { x: ps[i].x + u * (ps[i + 1].x - ps[i].x), y: ps[i].y + u * (ps[i + 1].y - ps[i].y) };
  });
}

// Sections d'un balayage (comme Cad.Loft.sweep_sections, sans l'étirement des coudes) : le
// contour, recentré, posé perpendiculairement au chemin (points 3D) à chacun de ses sommets.
export function sweepSections(outline, pts) {
  const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y), mid = (a) => (Math.min(...a) + Math.max(...a)) / 2, cx = mid(xs), cy = mid(ys);
  const prof = outline.map((p) => ({ x: p.x - cx, y: p.y - cy })), d = pts.slice(1).map((p, i) => p.clone().sub(pts[i]).normalize());
  let x = d[0].clone().cross(new THREE.Vector3(0, 0, 1)); x = x.length() < 1e-9 ? new THREE.Vector3(1, 0, 0) : x.normalize();
  return pts.map((o, i) => {
    const z = i === 0 ? d[0].clone() : i === pts.length - 1 ? d[i - 1].clone() : d[i - 1].clone().add(d[i]).normalize();
    // Transport parallèle, comme Cad.Loft : x suit la rotation d'un tronçon au suivant.
    const from = d[Math.max(0, i - 1)], turn = (to) => x.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(from, to));
    const xi = turn(z); if (i > 0 && i < pts.length - 1) x = turn(d[i]);
    return { frame: { origin: o, x: xi, y: z.clone().cross(xi), z }, outline: prof };
  });
}

// sections : [{ frame, outline }] dans l'ordre ; rend un maillage three.js (flancs seuls).
// ends : { start, finish }, raccord { weight, angle } d'un bout, ou null (Cad.Loft_smooth.takeoff).
export function loftPreview(sections, smooth, ends = {}) {
  let z0 = sections[0].frame.z, dir = sections[0].frame.x.clone();
  const rings = sections.map(({ frame: f, outline }) => {
    let l = outline; if ((area(l) > 0) !== (f.z.dot(z0) >= 0)) l = [...l].reverse(); z0 = f.z.dot(z0) >= 0 ? f.z : f.z.clone().negate();
    let dx = dir.dot(f.x), dy = dir.dot(f.y); const n = Math.hypot(dx, dy); if (n < 1e-6) { dx = 1; dy = 0; } else { dx /= n; dy /= n; }
    dir = f.x.clone().multiplyScalar(dx).addScaledVector(f.y, dy);
    return resample(l, dx, dy).map((p) => f.origin.clone().addScaledVector(f.x, p.x).addScaledVector(f.y, p.y));
  });
  const k = rings.length, u = [0]; let out = rings;
  // Dérivées imposées aux lignes du profil i, vers le profil voisin j.
  const mid = (i) => rings[i].reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(N);
  const tangents = (t, i, j, leave) => {
    if (!t) return null;
    const c = mid(i), z = sections[i].frame.z, n = z.clone().multiplyScalar(z.dot(mid(j).sub(c)) >= 0 ? 1 : -1), a = (t.angle * Math.PI) / 180;
    return rings[i].map((p) => n.clone().multiplyScalar(Math.cos(a)).addScaledVector(p.clone().sub(c).normalize(), Math.sin(a)).multiplyScalar(leave * t.weight));
  };
  const D0 = tangents(ends.start, 0, 1, 1), D1 = tangents(ends.finish, k - 1, k - 2, -1);
  if ((smooth && k > 2) || D0 || D1) {
    for (let i = 1; i < k; i++) u.push(u[i - 1] + Math.max(1e-6, rings[i].reduce((s, p, j) => s + p.distanceTo(rings[i - 1][j]), 0) / N));
    const M = rings[0].map((_, j) => { // dérivées secondes (Thomas), par colonne
      const c = [0], d = [new THREE.Vector3()], m = Array.from({ length: k }, () => new THREE.Vector3());
      const h0 = u[1] - u[0], hn = u[k - 1] - u[k - 2], slope = (i) => rings[i + 1][j].clone().sub(rings[i][j]).divideScalar(u[i + 1] - u[i]);
      if (D0) { c[0] = 0.5; d[0] = slope(0).sub(D0[j]).multiplyScalar(3 / h0); }
      for (let i = 1; i < k - 1; i++) { const a = u[i] - u[i - 1], h = u[i + 1] - u[i], den = 2 * (a + h) - a * c[i - 1]; c.push(h / den); d.push(slope(i).sub(slope(i - 1)).multiplyScalar(6).addScaledVector(d[i - 1], -a).divideScalar(den)); }
      if (D1) m[k - 1] = D1[j].clone().sub(slope(k - 2)).multiplyScalar(6).addScaledVector(d[k - 2], -hn).divideScalar(hn * (2 - c[k - 2]));
      for (let i = k - 2; i >= 0; i--) m[i] = d[i].clone().addScaledVector(m[i + 1], -c[i]);
      return m;
    });
    out = [rings[0]];
    for (let i = 0; i < k - 1; i++) for (let r = 1; r <= SUB; r++) {
      const b = r / SUB, a = 1 - b, h = (u[i + 1] - u[i]) ** 2 / 6;
      out.push(rings[i].map((p, j) => p.clone().multiplyScalar(a).addScaledVector(rings[i + 1][j], b).addScaledVector(M[j][i], (a ** 3 - a) * h).addScaledVector(M[j][i + 1], (b ** 3 - b) * h)));
    }
  }
  const pos = out.flat().flatMap((p) => p.toArray()), idx = [];
  for (let i = 0; i < out.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + ((j + 1) % N); idx.push(a, b, b + N, a, b + N, a + N); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g);
}

// Balayage avec options (Cad_parts.Swept.sweep) : twist en degrés, échelle d'arrivée, longueur
// balayée (null : tout le chemin). Flancs seuls.
export function sweptPreview(outline, pts, { twist, scale, length }) {
  const path = [pts[0]]; let left = length ?? Infinity, total = 0;
  for (let i = 1; i < pts.length && left > 1e-9; i++) {
    const a = pts[i - 1], l = a.distanceTo(pts[i]); if (l < 1e-9) continue;
    const use = Math.min(l, left), k = twist ? Math.min(60, Math.max(1, Math.ceil(use / 2))) : 1;
    for (let j = 1; j <= k; j++) path.push(a.clone().lerp(pts[i], (use * j) / (k * l)));
    left -= use; total += use;
  }
  if (path.length < 2) return null;
  let run = 0;
  const rings = sweepSections(outline, path).map(({ frame: f, outline: o }, i) => {
    if (i) run += path[i].distanceTo(path[i - 1]);
    const t = run / total, a = (twist * t * Math.PI) / 180, k = 1 + t * (scale - 1), c = k * Math.cos(a), s = k * Math.sin(a);
    return o.map((p) => f.origin.clone().addScaledVector(f.x, c * p.x - s * p.y).addScaledVector(f.y, s * p.x + c * p.y));
  });
  const n = rings[0].length, idx = [];
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n); idx.push(a, b, b + n, a, b + n, a + n); }
  const g = new THREE.BufferGeometry().setFromPoints(rings.flat()); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g);
}

// Pointe au bout d'un lissage (Cad_parts.Swept.point) : cône du contour à h au-dessus de son centre.
export function pointPreview(f, outline, h) {
  const A = area(outline), w = (x, y, z) => f.origin.clone().addScaledVector(f.x, x).addScaledVector(f.y, y).addScaledVector(f.z, z);
  let gx = 0, gy = 0; outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length], c = p.x * q.y - q.x * p.y; gx += c * (p.x + q.x); gy += c * (p.y + q.y); });
  const tip = w(gx / (6 * A), gy / (6 * A), h), pts = outline.flatMap((p, i) => { const q = outline[(i + 1) % outline.length]; return [w(p.x, p.y, 0), w(q.x, q.y, 0), tip]; });
  const g = new THREE.BufferGeometry().setFromPoints(pts); g.computeVertexNormals(); return new THREE.Mesh(g);
}

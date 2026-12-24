// Placement des copies d'un réseau, pour l'aperçu : mêmes règles que Cad_parts.Repeat.
import * as THREE from 'three';

const about = (at, axis, rad) => new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(new THREE.Matrix4().makeRotationAxis(axis, rad)).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z));

// n copies autour de l'axe (at, axis) : matrices, l'original d'abord (sauf center).
export function around(at, axis, n, deg, center) {
  const turn = deg >= 360, step = turn ? deg / n : deg / Math.max(1, n - 1), i0 = center && !turn ? (n - 1) / 2 : 0;
  return Array.from({ length: n }, (_, i) => about(at, axis, ((i - i0) * step * Math.PI) / 180));
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y }), dot = (a, b) => a.x * b.x + a.y * b.y;
const angle = (u, v) => Math.atan2(u.x * v.y - u.y * v.x, dot(u, v));

// Chemin parcouru à la longueur : point le plus proche, et point et direction à une abscisse (la
// direction est lissée aux coudes de moins de 30°, comme Cad_parts.Repeat).
export function walker(path, closed) {
  const m = path.length, sides = closed ? m : m - 1, pt = (i) => path[i % m], start = [0];
  for (let i = 0; i < sides; i++) start.push(start[i] + Math.hypot(pt(i + 1).x - pt(i).x, pt(i + 1).y - pt(i).y));
  const dir = (i) => { i = closed ? (i + sides) % sides : Math.max(0, Math.min(sides - 1, i)); return sub(pt(i + 1), pt(i)); };
  return {
    total: start[sides],
    nearest(q) {
      let s0 = 0, best = Infinity;
      for (let i = 0; i < sides; i++) {
        const a = pt(i), d = sub(pt(i + 1), a), t = Math.max(0, Math.min(1, dot(sub(q, a), d) / (dot(d, d) || 1))), e = Math.hypot(q.x - a.x - t * d.x, q.y - a.y - t * d.y);
        if (e < best - 1e-9) { best = e; s0 = start[i] + t * Math.hypot(d.x, d.y); }
      }
      return s0;
    },
    // { x, y, a } : a, angle de la tangente (radians).
    locate(x) {
      let i = 0; while (i < sides - 1 && start[i + 1] <= x) i++;
      const t = (x - start[i]) / (start[i + 1] - start[i] || 1), u = dir(i), k = angle(u, dir(t < 0.5 ? i - 1 : i + 1));
      return { x: pt(i).x + t * u.x, y: pt(i).y + t * u.y, a: Math.atan2(u.y, u.x) + (Math.abs(k) < Math.PI / 6 ? k * Math.abs(t - 0.5) : 0) };
    },
  };
}

// n copies le long du chemin (points du plan de `frame`) ; null : copie au-delà du bout.
export function along({ frame, path, closed, from, n, step, align }) {
  let l = walker(path, closed), s0 = l.nearest(from);
  if (!closed && s0 > l.total / 2) { s0 = l.total - s0; l = walker([...path].reverse(), closed); }
  const w = (p) => frame.origin.clone().addScaledVector(frame.x, p.x).addScaledVector(frame.y, p.y);
  const s = step ?? (closed ? l.total / n : (l.total - s0) / Math.max(1, n - 1)), p0 = l.locate(s0), w0 = w(p0);
  return Array.from({ length: n }, (_, i) => {
    const run = i * s;
    if (run > (closed ? l.total - 1e-6 : l.total - s0 + 1e-6)) return null;
    const p = l.locate(closed && s0 + run >= l.total ? s0 + run - l.total : Math.min(s0 + run, l.total)), d = w(p).sub(w0);
    const move = new THREE.Matrix4().makeTranslation(d.x, d.y, d.z);
    return align ? move.multiply(about(w0, frame.z, p.a - p0.a)) : move;
  });
}

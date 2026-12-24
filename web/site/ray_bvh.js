// Lancer de rayon dans un maillage (boîtes englobantes emboîtées) : indispensable aux filetages
// et aux textes, où tester chaque triangle fige la page. Sans three.js.
// P : positions des sommets, 9 nombres par triangle.
const LEAF = 6;

export class RayBvh {
  constructor(P) {
    const n = P.length / 9, order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float32Array(3 * n);
    for (let t = 0; t < n; t++) for (let c = 0; c < 3; c++) mid[3 * t + c] = (P[9 * t + c] + P[9 * t + 3 + c] + P[9 * t + 6 + c]) / 3;
    this.P = P; this.order = order;
    const build = (from, to) => {
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = from; i < to; i++) for (let k = 0; k < 9; k++) { const x = P[9 * order[i] + k], c = k % 3; if (x < box[c]) box[c] = x; if (x > box[3 + c]) box[3 + c] = x; }
      if (to - from <= LEAF) return { box, from, to };
      const size = [0, 1, 2].map((c) => box[3 + c] - box[c]), axis = size.indexOf(Math.max(...size));
      order.subarray(from, to).sort((a, b) => mid[3 * a + axis] - mid[3 * b + axis]);
      const half = (from + to) >> 1;
      return { box, left: build(from, half), right: build(half, to) };
    };
    this.root = n ? build(0, n) : null;
  }
  // Premier triangle touché au-delà de [min] depuis o dans la direction unitaire d : { t, tri } ou null.
  hit(o, d, min = 1e-3) {
    if (!this.root) return null;
    const P = this.P, stack = [this.root];
    let best = Infinity, tri = -1;
    while (stack.length) {
      const node = stack.pop(), b = node.box;
      let lo = 0, hi = best;
      for (let c = 0; c < 3 && lo <= hi; c++) {
        if (Math.abs(d[c]) < 1e-12) { if (o[c] < b[c] || o[c] > b[3 + c]) lo = Infinity; continue; }
        const u = (b[c] - o[c]) / d[c], v = (b[3 + c] - o[c]) / d[c];
        lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v));
      }
      if (lo > hi + 1e-6) continue;
      if (node.left) { stack.push(node.left, node.right); continue; }
      for (let i = node.from; i < node.to; i++) {
        const q = 9 * this.order[i], x = P[q], y = P[q + 1], z = P[q + 2];
        const ax = P[q + 3] - x, ay = P[q + 4] - y, az = P[q + 5] - z, bx = P[q + 6] - x, by = P[q + 7] - y, bz = P[q + 8] - z;
        const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz;
        if (Math.abs(det) < 1e-14) continue;
        const sx = o[0] - x, sy = o[1] - y, sz = o[2] - z, u = (sx * px + sy * py + sz * pz) / det;
        if (u < -1e-9 || u > 1 + 1e-9) continue;
        const rx = sy * az - sz * ay, ry = sz * ax - sx * az, rz = sx * ay - sy * ax, v = (d[0] * rx + d[1] * ry + d[2] * rz) / det;
        if (v < -1e-9 || u + v > 1 + 1e-9) continue;
        const t = (bx * rx + by * ry + bz * rz) / det;
        if (t > min && t < best) { best = t; tri = this.order[i]; }
      }
    }
    return tri < 0 ? null : { t: best, tri };
  }
}

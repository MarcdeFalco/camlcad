// Lancer de rayon dans un maillage (boîtes englobantes emboîtées) : indispensable aux filetages
// et aux textes, où tester chaque triangle fige la page. Sans three.js.
// P : positions des sommets, 9 nombres par triangle.
const LEAF = 6;

export class RayBvh {
  constructor(P) {
    const n = P.length / 9, order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float32Array(3 * n);
    for (let t = 0; t < n; t++) for (let c = 0; c < 3; c++) mid[3 * t + c] = (P[9 * t + c] + P[9 * t + 3 + c] + P[9 * t + 6 + c]) / 3;
    this.P = P; this.order = order; this.n = n;
    // Nœuds à plat (bien plus vite parcourus que des objets) : boîte (6 nombres) ; feuille : left = -1 - from,
    // right = to (triangles order[from..to[) ; sinon left et right sont les moitiés, coupées selon axis.
    const cap = Math.max(1, 2 * n);
    this.box = new Float64Array(6 * cap); this.left = new Int32Array(cap); this.right = new Int32Array(cap); this.axis = new Uint8Array(cap);
    const box = this.box;
    let count = 0;
    const build = (from, to) => {
      const id = count++, b = 6 * id;
      for (let c = 0; c < 3; c++) { box[b + c] = Infinity; box[b + 3 + c] = -Infinity; }
      for (let i = from; i < to; i++) for (let k = 0, q = 9 * order[i]; k < 9; k++) { const x = P[q + k], c = b + (k % 3); if (x < box[c]) box[c] = x; if (x > box[c + 3]) box[c + 3] = x; }
      if (to - from <= LEAF) { this.left[id] = -1 - from; this.right[id] = to; return id; }
      let axis = 0;
      for (let c = 1; c < 3; c++) if (box[b + 3 + c] - box[b + c] > box[b + 3 + axis] - box[b + axis]) axis = c;
      order.subarray(from, to).sort((u, v) => mid[3 * u + axis] - mid[3 * v + axis]);
      const half = (from + to) >> 1;
      this.axis[id] = axis; this.left[id] = build(from, half); this.right[id] = build(half, to);
      return id;
    };
    if (n) build(0, n);
    this.stack = new Int32Array(128); // profondeur : log2(n), deux nœuds par étage
  }
  // Premier triangle touché au-delà de [min] depuis o dans la direction unitaire d : { t, tri } ou null.
  hit(o, d, min = 1e-3) {
    if (!this.n) return null;
    const { P, box, left, right, axis, order, stack } = this;
    let best = Infinity, tri = -1, top = 0;
    stack[top++] = 0;
    while (top) {
      const id = stack[--top], b = 6 * id;
      let lo = 0, hi = best;
      for (let c = 0; c < 3 && lo <= hi; c++) {
        if (Math.abs(d[c]) < 1e-12) { if (o[c] < box[b + c] || o[c] > box[b + 3 + c]) lo = Infinity; continue; }
        const u = (box[b + c] - o[c]) / d[c], v = (box[b + 3 + c] - o[c]) / d[c], near = u < v ? u : v, far = u < v ? v : u;
        if (near > lo) lo = near;
        if (far < hi) hi = far;
      }
      if (lo > hi + 1e-6) continue;
      if (left[id] >= 0) { // la moitié la plus proche d'abord : ce qu'elle touche élague l'autre
        const near = d[axis[id]] > 0;
        stack[top++] = near ? right[id] : left[id]; stack[top++] = near ? left[id] : right[id];
        continue;
      }
      for (let i = -1 - left[id]; i < right[id]; i++) {
        const q = 9 * order[i], x = P[q], y = P[q + 1], z = P[q + 2];
        const ax = P[q + 3] - x, ay = P[q + 4] - y, az = P[q + 5] - z, bx = P[q + 6] - x, by = P[q + 7] - y, bz = P[q + 8] - z;
        const px = d[1] * bz - d[2] * by, py = d[2] * bx - d[0] * bz, pz = d[0] * by - d[1] * bx, det = ax * px + ay * py + az * pz;
        if (Math.abs(det) < 1e-14) continue;
        const sx = o[0] - x, sy = o[1] - y, sz = o[2] - z, u = (sx * px + sy * py + sz * pz) / det;
        if (u < -1e-9 || u > 1 + 1e-9) continue;
        const rx = sy * az - sz * ay, ry = sz * ax - sx * az, rz = sx * ay - sy * ax, v = (d[0] * rx + d[1] * ry + d[2] * rz) / det;
        if (v < -1e-9 || u + v > 1 + 1e-9) continue;
        const t = (bx * rx + by * ry + bz * rz) / det;
        if (t > min && t < best) { best = t; tri = order[i]; }
      }
    }
    return tri < 0 ? null : { t: best, tri };
  }
}

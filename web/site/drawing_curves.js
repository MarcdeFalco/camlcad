// Dessins importés (SVG, DXF) : un carnet de lignes, d'arcs et de cercles en mm. Les droites et les
// cercles restent exacts ; les autres courbes sont suivies par des segments, à [tol] mm près.
export const TOL = 0.05;
// Copies et morceaux de courbe lus au plus : des copies de copies (« use », blocs) en feraient des milliards.
const MOST = 1e6;
// Transformations [a b c d e f] à la façon du SVG : x' = a x + c y + e, y' = b x + d y + f.
export const ID = [1, 0, 0, 1, 0, 0];
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const apply = (m, p) => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });

export class Drawing {
  constructor() { this.lines = []; this.arcs = []; this.circles = []; this.skipped = new Set(); this.steps = 0; }
  get empty() { return !this.lines.length && !this.arcs.length && !this.circles.length; }
  step() { if (++this.steps > MOST) throw new Error('dessin démesuré, trop de copies ou de courbes. Simplifiez-le.'); }
  line(p, q) { if (Math.hypot(p.x - q.x, p.y - q.y) > 1e-4) this.lines.push([p, q]); }

  // Courbe t ∈ [t0, t1] → point, suivie par des segments : coupée tant qu'un de ses points s'écarte de
  // la corde (du segment, pas de sa droite : une courbe qui revient sur elle-même la dépasse).
  curve(f, t0, t1, parts = 2) {
    const away = (P, A, B) => { const x = B.x - A.x, y = B.y - A.y, u = Math.max(0, Math.min(1, ((P.x - A.x) * x + (P.y - A.y) * y) / (x * x + y * y || 1))); return Math.hypot(A.x + u * x - P.x, A.y + u * y - P.y); };
    const straight = (a, A, b, B, n) => Array.from({ length: n }, (_, k) => f(a + ((k + 1) / (n + 1)) * (b - a))).every((P) => away(P, A, B) < TOL);
    const walk = (a, A, b, B, depth) => {
      this.step();
      if (depth > 12 || straight(a, A, b, B, 5)) { this.line(A, B); return; }
      const m = (a + b) / 2, M = f(m); walk(a, A, m, M, depth + 1); walk(m, M, b, B, depth + 1);
    };
    // Une courbe presque droite n'a pas besoin d'être coupée d'office.
    const n = straight(t0, f(t0), t1, f(t1), 11) ? 1 : parts;
    for (let k = 0; k < n; k++) { const a = t0 + (k / n) * (t1 - t0), b = t0 + ((k + 1) / n) * (t1 - t0); walk(a, f(a), b, f(b), 0); }
  }

  // Arc d'ellipse c + cos t · u + sin t · v, de t0 à t1 (|t1 − t0| ≥ 2π : entière), par la transformation m.
  oval(m, c, u, v, t0, t1) {
    const o = apply(m, c), d = (w) => ({ x: m[0] * w.x + m[2] * w.y, y: m[1] * w.x + m[3] * w.y }), U = d(u), V = d(v), r = Math.hypot(U.x, U.y), s = Math.hypot(V.x, V.y);
    const at = (t) => ({ x: o.x + Math.cos(t) * U.x + Math.sin(t) * V.x, y: o.y + Math.cos(t) * U.y + Math.sin(t) * V.y }), full = Math.abs(t1 - t0) > 2 * Math.PI - 1e-6;
    const round = Math.abs(r - s) < 1e-4 * r && Math.abs(U.x * V.x + U.y * V.y) < 1e-4 * r * s;
    if (round && r > 1e-6) {
      if (full) { this.circles.push({ ...o, r }); return; }
      const ccw = (U.x * V.y - U.y * V.x) * (t1 - t0) > 0, A = at(t0), B = at(t1);
      if (Math.hypot(A.x - B.x, A.y - B.y) < 1e-4 && Math.abs(t1 - t0) < 0.1) return;
      this.arcs.push(ccw ? { c: o, a: A, b: B } : { c: o, a: B, b: A });
    } else this.curve(at, t0, t1, full ? 8 : 2);
  }

  box() {
    const P = [...this.lines.flat(), ...[...this.circles, ...this.arcs.map((a) => ({ ...a.c, r: Math.hypot(a.a.x - a.c.x, a.a.y - a.c.y), arc: a }))].flatMap(({ x, y, r, arc }) => {
      const on = (t) => { if (!arc) return true; const w = (p) => Math.atan2(p.y - y, p.x - x), m = (z) => ((z % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return m(t - w(arc.a)) <= m(w(arc.b) - w(arc.a)); };
      return [...[0, 1, 2, 3].map((k) => (k * Math.PI) / 2).filter(on).map((t) => ({ x: x + r * Math.cos(t), y: y + r * Math.sin(t) })), ...(arc ? [arc.a, arc.b] : [])];
    })], X = P.map((p) => p.x), Y = P.map((p) => p.y), min = (l) => l.reduce((a, b) => Math.min(a, b), Infinity), max = (l) => l.reduce((a, b) => Math.max(a, b), -Infinity);
    return { x0: min(X), x1: max(X), y0: min(Y), y1: max(Y) };
  }
  // Copie agrandie de k, tournée de a degrés autour de l'origine, puis déplacée.
  placed({ k, a, x, y }) {
    const c = k * Math.cos((a * Math.PI) / 180), n = k * Math.sin((a * Math.PI) / 180), s = (p) => ({ ...p, x: c * p.x - n * p.y + x, y: n * p.x + c * p.y + y });
    return { lines: this.lines.map((l) => l.map(s)), circles: this.circles.map((p) => ({ ...s(p), r: p.r * k })), arcs: this.arcs.map((e) => ({ c: s(e.c), a: s(e.a), b: s(e.b) })) };
  }
  shift(dx, dy) {
    const s = (p) => ({ ...p, x: p.x + dx, y: p.y + dy });
    this.lines = this.lines.map((l) => l.map(s)); this.circles = this.circles.map(s); this.arcs = this.arcs.map((a) => ({ c: s(a.c), a: s(a.a), b: s(a.b) }));
  }
}

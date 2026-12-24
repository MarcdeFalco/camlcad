// Lecture d'un SVG comme dessin (drawing_curves.js) : formes et chemins, transformations, « use »,
// taille réelle d'après width / viewBox (à défaut 96 pixels par pouce). L'axe y est retourné. Le fichier
// n'est jamais inséré dans la page.
import { Drawing, ID, mul, apply } from './drawing_curves.js';

const MM = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96, '': 25.4 / 96 };
const length = (s) => { const m = /^\s*([\d.eE+-]+)\s*(mm|cm|in|pt|pc|px|)\s*$/.exec(s ?? ''); return m ? Number(m[1]) * MM[m[2]] : null; };
const nums = (s) => (s?.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? []).map(Number);

function transform(s) {
  let m = ID;
  for (const [, k, a] of (s ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = nums(a), r = ((v[0] ?? 0) * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r), t = Math.tan(r);
    const x = { matrix: () => v, translate: () => [1, 0, 0, 1, v[0], v[1] ?? 0], scale: () => [v[0], 0, 0, v[1] ?? v[0], 0, 0], rotate: () => mul(mul([1, 0, 0, 1, v[1] ?? 0, v[2] ?? 0], [c, n, -n, c, 0, 0]), [1, 0, 0, 1, -(v[1] ?? 0), -(v[2] ?? 0)]), skewX: () => [1, 0, t, 1, 0, 0], skewY: () => [1, t, 0, 1, 0, 0] }[k]?.();
    if (x?.length === 6 && x.every(Number.isFinite)) m = mul(m, x);
  }
  return m;
}

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const bezier = (P) => (t) => { let Q = P; while (Q.length > 1) Q = Q.slice(1).map((q, i) => lerp(Q[i], q, t)); return Q[0]; };

// Arc « A » du SVG (norme, annexe B.2.4) : centre et angles depuis les deux extrémités.
function arcTo(g, m, p, q, rx, ry, phi, large, sweep) {
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) { g.line(apply(m, p), apply(m, q)); return; }
  if (p.x === q.x && p.y === q.y) return;
  const c = Math.cos(phi), s = Math.sin(phi), dx = (p.x - q.x) / 2, dy = (p.y - q.y) / 2, x = c * dx + s * dy, y = -s * dx + c * dy;
  const k = Math.sqrt((x * x) / (rx * rx) + (y * y) / (ry * ry)); if (k > 1) { rx *= k; ry *= k; }
  const f = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x))), cx = (f * rx * y) / ry, cy = (-f * ry * x) / rx;
  const t0 = Math.atan2((y - cy) / ry, (x - cx) / rx); let t1 = Math.atan2((-y - cy) / ry, (-x - cx) / rx);
  if (sweep && t1 < t0) t1 += 2 * Math.PI; if (!sweep && t1 > t0) t1 -= 2 * Math.PI;
  g.oval(m, { x: c * cx - s * cy + (p.x + q.x) / 2, y: s * cx + c * cy + (p.y + q.y) / 2 }, { x: rx * c, y: rx * s }, { x: -ry * s, y: ry * c }, t0, t1);
}

const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
// Nombres d'une commande ; les deux drapeaux d'un arc tiennent en un chiffre, souvent collé au suivant.
function args(K, s) {
  if (K !== 'A') return nums(s);
  const out = [], n = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y, flag = /[\s,]*([01])/y;
  for (let i = 0; ; ) { const re = out.length % 7 === 3 || out.length % 7 === 4 ? flag : n; re.lastIndex = i; const m = re.exec(s); if (!m) return out; out.push(Number(m[1])); i = re.lastIndex; }
}
function path(g, m, d) {
  let p = { x: 0, y: 0 }, start = p, ctl = null, last = '';
  for (const [, cmd, rest] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
    const K = cmd.toUpperCase(), rel = cmd !== K, n = ARGS[K], all = args(K, rest);
    for (let k = 0; k === 0 || k + n <= all.length; k += n || 1) {
      if (!n) { g.line(apply(m, p), apply(m, start)); p = start; last = K; break; }
      const v = all.slice(k, k + n); if (v.length < n) return; // chemin coupé : on garde ce qui précède, comme les navigateurs
      const at = (j) => ({ x: v[j] + (rel ? p.x : 0), y: v[j + 1] + (rel ? p.y : 0) }), mirror = (ks) => (ks.includes(last) ? { x: 2 * p.x - ctl.x, y: 2 * p.y - ctl.y } : p);
      const seg = (q) => { g.line(apply(m, p), apply(m, q)); p = q; };
      const curve = (P, c) => { g.curve(bezier(P.map((q) => apply(m, q))), 0, 1); ctl = c; p = P[P.length - 1]; };
      if (K === 'M' && k === 0) p = start = at(0); // les couples suivants sont des lignes
      else if (K === 'M' || K === 'L') seg(at(0));
      else if (K === 'H') seg({ x: v[0] + (rel ? p.x : 0), y: p.y });
      else if (K === 'V') seg({ x: p.x, y: v[0] + (rel ? p.y : 0) });
      else if (K === 'C') curve([p, at(0), at(2), at(4)], at(2));
      else if (K === 'S') curve([p, mirror('CS'), at(0), at(2)], at(0));
      else if (K === 'Q') curve([p, at(0), at(2)], at(0));
      else if (K === 'T') { const c = mirror('QT'); curve([p, c, at(0)], c); }
      else { const q = at(5); arcTo(g, m, p, q, v[0], v[1], (v[2] * Math.PI) / 180, v[3], v[4]); p = q; }
      last = K;
    }
  }
}

const HIDDEN = new Set(['defs', 'symbol', 'clippath', 'mask', 'pattern', 'marker', 'lineargradient', 'radialgradient', 'style', 'script', 'metadata', 'title', 'desc', 'filter']);
export function readSvg(source) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml'), root = doc.documentElement;
  if (doc.getElementsByTagName('parsererror').length || root.localName !== 'svg') throw new Error('SVG illisible.');
  const g = new Drawing(), vb = nums(root.getAttribute('viewBox')), w = length(root.getAttribute('width')), h = length(root.getAttribute('height'));
  const k = vb.length === 4 && vb[2] > 0 && vb[3] > 0 && (w || h) ? Math.min(w ? w / vb[2] : Infinity, h ? h / vb[3] : Infinity) : MM.px;
  const ids = new Map([...doc.querySelectorAll('[id]')].reverse().map((x) => [x.id, x])); // le premier, si deux ont le même
  const walk = (e, m, depth) => {
    g.step();
    const tag = e.localName.toLowerCase(), a = (n) => { const x = e.getAttribute(n); return x == null ? 0 : (/%/.test(x) ? NaN : nums(x)[0] ?? 0) * (/[a-z]/i.test(x.replace(/e[+-]?\d/i, '')) ? (length(x) ?? NaN) / (nums(x)[0] || 1) / MM.px : 1); };
    if (HIDDEN.has(tag) || /display\s*:\s*none/.test(e.getAttribute('style') ?? '') || e.getAttribute('display') === 'none' || depth > 30) return;
    m = mul(m, transform(e.getAttribute('transform')));
    const P = (x, y) => apply(m, { x, y }), poly = (c) => c.slice(1).forEach((q, i) => g.line(c[i], q));
    if (tag === 'path') path(g, m, e.getAttribute('d') ?? '');
    else if (tag === 'line') g.line(P(a('x1'), a('y1')), P(a('x2'), a('y2')));
    else if (tag === 'polyline' || tag === 'polygon') { const n = nums(e.getAttribute('points')), c = []; for (let i = 0; i + 1 < n.length; i += 2) c.push(P(n[i], n[i + 1])); poly(tag === 'polygon' && c.length ? [...c, c[0]] : c); }
    else if (tag === 'circle' || tag === 'ellipse') { const rx = a(tag === 'circle' ? 'r' : 'rx'), ry = a(tag === 'circle' ? 'r' : 'ry'); if (rx > 0 && ry > 0) g.oval(m, { x: a('cx'), y: a('cy') }, { x: rx, y: 0 }, { x: 0, y: ry }, 0, 2 * Math.PI); }
    else if (tag === 'rect') {
      const [x, y, W, H] = ['x', 'y', 'width', 'height'].map(a), rx = Math.min(W / 2, e.hasAttribute('rx') ? a('rx') : a('ry')), ry = Math.min(H / 2, e.hasAttribute('ry') ? a('ry') : a('rx'));
      if (!(W > 0 && H > 0)) return;
      if (!(rx > 0 && ry > 0)) poly([P(x, y), P(x + W, y), P(x + W, y + H), P(x, y + H), P(x, y)]);
      else path(g, m, `M${x + rx} ${y}H${x + W - rx}A${rx} ${ry} 0 0 1 ${x + W} ${y + ry}V${y + H - ry}A${rx} ${ry} 0 0 1 ${x + W - rx} ${y + H}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + H - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`);
    } else if (tag === 'use') {
      const id = (e.getAttribute('href') ?? e.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? '').replace(/^#/, ''), r = ids.get(id);
      if (r) { const t = mul(m, [1, 0, 0, 1, a('x'), a('y')]); if (r.localName === 'symbol') for (const c of r.children) walk(c, t, depth + 1); else walk(r, t, depth + 1); }
    } else if (tag === 'text') g.skipped.add('texte (à convertir en chemins)');
    else if (tag === 'image') g.skipped.add('image');
    else for (const c of e.children) walk(c, m, depth + 1);
  };
  walk(root, [k, 0, 0, -k, 0, 0], 0);
  return g;
}

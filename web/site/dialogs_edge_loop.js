// Congé et chanfrein de tout le tour d'une face plane (dessus d'une boîte à coins arrondis, bord
// d'une poche). L'outil, Cad_parts.Edges, suit le contour entier, écrit par le nom de la face quand elle
// vient d'une étape.
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { row, choice } from './dialogs.js';
import { dims } from './dim_input.js';
import { lit } from './dialogs_features.js';
import { faceLoops, planarFace, frameCode, frameOfPlane } from './planes.js';
import { designation } from './face_names.js';
import { offsetOutline } from './extrude_more.js';

const SMOOTH = 0.55; // angle entre deux côtés d'un même arrondi (celui d'une arête « courbe »)
const at = (f, p, z = 0) => f.origin.clone().addScaledVector(f.x, p.x).addScaledVector(f.y, p.y).addScaledVector(f.z, z);
const segDist = (q, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y); };
const local = (f, v) => { const d = v.clone().sub(f.origin); return { x: d.dot(f.x), y: d.dot(f.y) }; };

// Côtés gardés de même sens et contour décalé qui ne se recoupe pas (comme Cad.Loft.offset_valid).
function valid(c, d) {
  const n = c.length, sub = (t, i) => ({ x: t[(i + 1) % n].x - t[i].x, y: t[(i + 1) % n].y - t[i].y });
  if (d.length !== n || c.some((_, i) => { const a = sub(c, i), b = sub(d, i); return a.x * b.x + a.y * b.y <= 0; })) return false;
  const left = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const p = d[i], q = d[(i + 1) % n], r = d[j], s = d[(j + 1) % n];
    if (left(p, q, r) * left(p, q, s) < 0 && left(r, s, p) * left(r, s, q) < 0) return false;
  }
  return true;
}

// Contour de face qui passe par le point mid, commun à f1 et f2, à parois droites qui descendent de
// la face, ou null. Rend { face, loop, hole, smooth, max } : hole si la face est autour du contour ;
// smooth si aucun coin n'est vif (le tour est alors pris d'office) ; max : plus grande cote possible.
export function loopEdge(mesh, f1, f2, mid) {
  const found = [];
  for (const [face, wall] of [[f1, f2], [f2, f1]]) {
    if (Math.abs(face.frame.z.dot(wall.frame.z)) > 1e-3) continue;
    const m = local(face.frame, mid), loops = faceLoops(mesh, face), k = loops.findIndex((l) => l.some((p, i) => segDist(m, p, l[(i + 1) % l.length]) < 1e-3));
    if (k < 0) continue;
    const loop = loops[k], n = loop.length, dir = (i) => Math.atan2(loop[(i + 1) % n].y - loop[(i + n) % n].y, loop[(i + 1) % n].x - loop[(i + n) % n].x);
    const i = loop.findIndex((p, j) => segDist(m, p, loop[(j + 1) % n]) < 1e-3), turn = (a, b) => { const t = Math.abs(a - b) % (2 * Math.PI); return Math.min(t, 2 * Math.PI - t); };
    const soft = (j) => turn(dir((j + n) % n), dir((j + 1) % n)) < SMOOTH, bent = (j) => soft(j) && turn(dir((j + n) % n), dir((j + 1) % n)) > 1e-3;
    const smooth = loop.every((_, j) => soft(j)), near = bent(i - 1) || bent(i);
    const depth = wallDepth(mesh, face);
    found.push({ face, loop, hole: k > 0, smooth, near, depth: depth(loop) });
  }
  const up = (e) => Math.round(1e3 * e.face.frame.z.z); // entre deux faces à coins vifs, celle du dessus
  const best = found.filter((e) => e.depth > 0).sort((a, b) => b.smooth - a.smooth || b.near - a.near || up(b) - up(a))[0];
  if (!best) return null;
  const s = best.hole ? 1 : -1, clean = offsetOutline(best.loop, 0);
  let lo = 0, hi = Math.min(best.depth, 1e3);
  if (!valid(clean, offsetOutline(clean, s * hi))) for (let k = 0; k < 24; k++) { const r = (lo + hi) / 2; if (valid(clean, offsetOutline(clean, s * r))) lo = r; else hi = r; } else lo = hi;
  return { ...best, max: lo };
}
// Hauteur commune des parois sous un contour de la face ; 0 si l'une n'est pas droite ou remonte.
function wallDepth(mesh, face) {
  const own = new Set(face.tris), T = mesh.triangles, V = mesh.vertices, n = face.frame.z, sides = [];
  const vert = (i) => new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]);
  for (const t of face.tris) for (let k = 0; k < 3; k++) {
    const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)], u = mesh.edges.get(i < j ? `${i},${j}` : `${j},${i}`).find((x) => !own.has(x));
    if (u != null) sides.push({ p: local(face.frame, vert(i).lerp(vert(j), 0.5)), u });
  }
  const seen = new Map(), depthOf = (u) => {
    if (seen.has(u)) return seen.get(u);
    const w = planarFace(mesh, u); let lo = 0, hi = 0;
    for (const t of w.tris) for (let k = 0; k < 3; k++) { const z = vert(T[3 * t + k]).sub(face.frame.origin).dot(n); lo = Math.min(lo, z); hi = Math.max(hi, z); }
    const d = Math.abs(w.frame.z.dot(n)) > 1e-3 || hi > 0.02 ? 0 : -lo;
    for (const t of w.tris) seen.set(t, d);
    return d;
  };
  return (loop) => Math.min(...sides.filter(({ p }) => loop.some((a, i) => segDist(p, a, loop[(i + 1) % loop.length]) < 1e-3)).map(({ u }) => depthOf(u)));
}

// Le contour écrit d'après l'étape qui porte la face : { frame, outline } en code, ou null si aucune
// n'a ce contour entier (face entamée par une autre étape : il s'écrit alors point par point).
function named(journal, e) {
  const { n, p } = e.face.plane, on = (q) => e.loop.some((a, i) => segDist(q, a, e.loop[(i + 1) % e.loop.length]) < 2e-3);
  for (const ft of journal?.features ?? []) {
    if (ft.suppressed) continue;
    for (const [k, a] of (ft.faces ?? []).entries()) {
      const names = ft.corner_names?.[k] ?? [], r = designation(ft, k);
      if (r?.on !== 'on' || names.length < 3 || new THREE.Vector3(...a).distanceTo(n) > 1e-4 || Math.abs(n.dot(new THREE.Vector3(a[3], a[4], a[5]).sub(p))) > 1e-3) continue;
      const pts = names.map((_, i) => local(e.face.frame, new THREE.Vector3(a[6 + 3 * i], a[7 + 3 * i], a[8 + 3 * i])));
      // Un point de l'esquisse d'abord (« p3 ») : son nom ne dépend pas du découpage des arcs.
      for (const [i, c] of [...names.entries()].sort(([, x], [, y]) => y.startsWith('p') - x.startsWith('p'))) {
        if (names.indexOf(c) !== names.lastIndexOf(c) || !on(pts[i])) continue;
        let lo = i, hi = i;
        while (lo > 0 && on(pts[lo - 1])) lo--;
        while (hi < pts.length - 1 && on(pts[hi + 1])) hi++;
        const run = pts.slice(lo, hi + 1);
        if (e.loop.every((q) => run.some((x) => Math.hypot(x.x - q.x, x.y - q.y) < 2e-3))) return `(Face.on ${ft.name} ${r.arg}) (Face.outline ${ft.name} ${r.arg} "${c}")`;
      }
    }
  }
  return null;
}
function literal(e) {
  const f = frameOfPlane(e.face.plane.n, e.face.plane.p), num = (x) => { const s = lit(Math.round(x * 1e4) / 1e4 + 0); return x < 0 && s !== '0.' ? `(${s})` : s; };
  return `(${frameCode(f)})\n      [ ${e.loop.map((p) => local(f, at(e.face.frame, p))).map((q) => `Geom.V2.v ${num(q.x)} ${num(q.y)}`).join('; ')} ]`;
}

// Contour visible à travers la pièce, avant le clic.
export function loopMark(e) {
  const g = new THREE.BufferGeometry().setFromPoints([...e.loop, e.loop[0]].map((p) => at(e.face.frame, p)));
  const o = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xff8a3d, depthTest: false })); o.renderOrder = 3;
  return o;
}

// « Étendue » : passer de l'arête seule au tour entier, et retour.
export const extent = (value, other) => row('Étendue', Object.assign(choice({ loop: 'Tout le contour', one: 'Cette arête' }, value, other), { id: 'edge-extent' }));

export function loopFinish(d, kind, e, single) {
  const fillet = kind === 'fillet', f = e.face.frame, s = e.hole ? 1 : -1, clean = offsetOutline(e.loop, 0);
  const P = { r: Math.min(2, Math.round(e.max * 50) / 100) }, C = dims(P, () => preview());
  const len = e.loop.reduce((t, p, i) => { const q = e.loop[(i + 1) % e.loop.length]; return t + Math.hypot(p.x - q.x, p.y - q.y); }, 0);
  const preview = () => {
    const g = new THREE.Group(), r = P.r, K = fillet ? 8 : 1;
    if (r > 0) {
      const sec = [[0, 0], [0, -r], ...Array.from({ length: K }, (_, i) => { const a = ((i + 1) / K) * (Math.PI / 2); return fillet ? [r - r * Math.cos(a), r * Math.sin(a) - r] : [r, 0]; })];
      const rings = sec.map(([u, z]) => offsetOutline(clean, s * u).map((p) => at(f, p, z))), pos = [];
      rings.forEach((A, j) => { const B = rings[(j + 1) % rings.length]; A.forEach((a, i) => { const k = (i + 1) % A.length; for (const v of [a, A[k], B[k], a, B[k], B[i]]) pos.push(v.x, v.y, v.z); }); });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
      g.add(new THREE.Mesh(geo));
    }
    d.setPreview(g, r > e.max + 1e-6 ? 0x888888 : 0xe74c3c);
  };
  d.open(fillet ? 'CONGÉ D’ARÊTE' : 'CHANFREIN', [
    row('Contour', el('span', { className: 'hint', textContent: `tour de la face, ${fmt(Math.round(len * 100) / 100)} mm` })),
    row(fillet ? 'Rayon' : 'Distance', C.input('r', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    ...(single ? [extent('loop', () => single())] : []),
  ], {
    key: kind,
    ok: () => {
      if (!(P.r > 0)) return false;
      if (P.r > e.max - 1e-6) { d.ctx.notify(`${fillet ? 'Rayon trop grand' : 'Distance trop grande'} : moins de ${fmt(Math.floor(e.max * 100) / 100)} mm sur ce contour.`, true); return false; }
      const n = d.ctx.nextIndex(), name = `${fillet ? 'conge' : 'chanfrein'}${n}`, dim = fillet ? 'rayon' : 'distance';
      d.ctx.insert(`  let%feat ${name} =\n    let ${dim} = ${C.code('r')} in\n    Cad_parts.Edges.${fillet ? 'fillet' : 'chamfer'} ${e.hole ? '~hole:true ' : ''}~${fillet ? 'r' : 'd'}:${dim} ${named(d.ctx.journal(), e) ?? literal(e)}\n  in\n`, name, 'cut', n);
    },
  });
  preview();
}

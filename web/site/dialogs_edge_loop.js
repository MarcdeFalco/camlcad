// Congé et chanfrein de tout le bord d'une face plane quand ce bord est lisse de bout en bout
// (lignes et arcs raccordés, comme le dessus d'un boîtier aux coins arrondis) : un clic sur l'une
// de ses arêtes prend le contour entier, comme la chaîne d'arêtes tangentes d'un modeleur
// (Cad_parts.Edge_band).
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, row } from './dialogs.js';
import { litp, lit, v3n } from './dialogs_features.js';
import { faceLoops } from './planes.js';

// Vrai si le contour tourne de moins de 30° à chaque sommet : aucune arête vive.
const smooth = (l) => l.every((p, i) => {
  const o = l[(i + l.length - 1) % l.length], q = l[(i + 1) % l.length], u = [p.x - o.x, p.y - o.y], v = [q.x - p.x, q.y - p.y];
  return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) < Math.PI / 6;
});

// Contour sans ses pas de moins de 0,05 mm (raccords d'un congé : l'outil déborde d'un centième).
const clean = (l) => l.reduce((o, p) => (o.length && Math.hypot(p.x - o.at(-1).x, p.y - o.at(-1).y) < 0.05 ? o : [...o, p]), []).filter((p, i, o) => i < o.length - 1 || Math.hypot(p.x - o[0].x, p.y - o[0].y) >= 0.05);

// L'une des deux faces de l'arête u (edgeUnder) la porte sur un contour lisse : { face, loop } ou null.
export function loopEdge(mesh, u) {
  for (const f of [u.f1, u.f2]) {
    if (!f?.frame) continue;
    const loc = (p) => { const d = p.clone().sub(f.frame.origin); return { x: d.dot(f.frame.x), y: d.dot(f.frame.y), z: d.dot(f.frame.z) }; };
    const A = loc(u.a), B = loc(u.b);
    if (Math.abs(A.z) > 1e-3 || Math.abs(B.z) > 1e-3) continue;
    const l0 = faceLoops(mesh, f).find((k) => k.some((p) => Math.hypot(p.x - A.x, p.y - A.y) < 1e-3) && k.some((p) => Math.hypot(p.x - B.x, p.y - B.y) < 1e-3));
    const l = l0 && clean(l0);
    if (l && l.length > 8 && smooth(l)) return { face: f, loop: l };
  }
  return null;
}

export function loopFinish(d, kind, { face, loop }) {
  const fillet = kind === 'fillet', P = { r: 2 }, f = face.frame;
  // Aperçu : le contour du bord, et celui où la matière s'arrête sur la face.
  const preview = () => {
    const g = new THREE.Group(), line = (pts, color) => g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts.map((p) => f.origin.clone().addScaledVector(f.x, p.x).addScaledVector(f.y, p.y))), new THREE.LineBasicMaterial({ color, depthTest: false })));
    line(loop, 0xf39c12);
    const c = loop.reduce((s, p) => ({ x: s.x + p.x / loop.length, y: s.y + p.y / loop.length }), { x: 0, y: 0 });
    line(loop.map((p) => { const dx = p.x - c.x, dy = p.y - c.y, n = Math.hypot(dx, dy) || 1, k = Math.max(0, 1 - P.r / n); return { x: c.x + dx * k, y: c.y + dy * k }; }), 0xe74c3c);
    d.setPreview(g, 0xe74c3c);
  };
  d.open(fillet ? 'CONGÉ D’ARÊTE' : 'CHANFREIN', [
    row('Arête', el('span', { className: 'hint', textContent: `bord entier de la face, lisse (${loop.length} sommets)` })),
    row(fillet ? 'Rayon' : 'Distance', num(P.r, (v) => { P.r = v; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
  ], {
    key: kind,
    ok: () => {
      if (!(P.r > 0)) return false;
      const n = d.ctx.nextIndex(), name = `${fillet ? 'conge' : 'chanfrein'}${n}`, r3 = (x) => litp(Math.round(x * 1000) / 1000 + 0);
      const pts = loop.map((p) => `Geom.V2.v ${r3(p.x)} ${r3(p.y)}`).join('; ');
      d.ctx.insert(`  let%feat ${name} =\n    let repere = Geom.Frame.make ~origin:${v3n(f.origin)} ~x:${v3n(f.x)} ~z:${v3n(f.z)} in\n    Shape.(Cad_parts.Edge_band.${fillet ? 'fillet ~r' : 'chamfer ~d'}:${lit(P.r)}\n      [ ${pts} ] |> place repere)\n  in\n`, name, 'cut', n);
    },
  });
  preview();
}

// Congé et chanfrein du bord rond d'une face plane : dessus d'un bouton, entrée d'un trou, pied
// d'un bossage. L'outil est un anneau de révolution, retiré (arête vive) ou ajouté (rentrante).
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { row } from './dialogs.js';
import { dims } from './dim_input.js';
import { lit, litp, v3, v3n } from './dialogs_features.js';
import { faceLoops } from './planes.js';

const world = (f, p) => f.frame.origin.clone().addScaledVector(f.frame.x, p.x).addScaledVector(f.frame.y, p.y);

// Cercle passant par les sommets d'un contour, ou null (contour qui n'est pas un cercle entier).
function circleOf(loop) {
  const n = loop.length;
  if (n < 12) return null;
  const [a, b, c] = [loop[0], loop[Math.floor(n / 3)], loop[Math.floor((2 * n) / 3)]];
  const D = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(D) < 1e-9) return null;
  const s = (p) => p.x * p.x + p.y * p.y;
  const x = (s(a) * (b.y - c.y) + s(b) * (c.y - a.y) + s(c) * (a.y - b.y)) / D, y = (s(a) * (c.x - b.x) + s(b) * (a.x - c.x) + s(c) * (b.x - a.x)) / D;
  const r = Math.hypot(a.x - x, a.y - y);
  return loop.every((p) => Math.abs(Math.hypot(p.x - x, p.y - y) - r) < 1e-3 * Math.max(1, r)) ? { x, y, r } : null;
}

// Distance du centre au segment [p, q].
const toSegment = (c, p, q) => {
  const dx = q.x - p.x, dy = q.y - p.y, t = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x + t * dx - c.x, p.y + t * dy - c.y);
};

// Bord rond commun à une face plane et à la facette de cylindre qui la borde (dans un ordre ou
// l'autre), ou null. mid : un point de l'arête. Rend { face, c, r, side, up, depth, room } :
// side 1 si la face est dans le cercle, -1 autour ; up 1 si la paroi monte (arête rentrante),
// -1 si elle descend ; room : largeur libre de la face depuis le bord ; depth : hauteur de paroi.
export function roundEdge(mesh, f1, f2, mid) {
  for (const [face, wall] of [[f1, f2], [f2, f1]]) {
    const n = face.frame.z;
    if (Math.abs(n.dot(wall.frame.z)) > 1e-3) continue; // cône, dôme : pas une paroi droite
    const loops = faceLoops(mesh, face), at = mid.clone().sub(face.frame.origin), m = { x: at.dot(face.frame.x), y: at.dot(face.frame.y) };
    for (const [k, loop] of loops.entries()) {
      const c = circleOf(loop);
      if (!c || Math.abs(Math.hypot(m.x - c.x, m.y - c.y) - c.r) > 0.02 * c.r + 1e-3) continue;
      const side = k === 0 ? 1 : -1, others = loops.filter((l) => l !== loop);
      let room = side > 0 ? c.r : Infinity;
      for (const l of others) l.forEach((p, i) => {
        const q = l[(i + 1) % l.length];
        room = Math.min(room, side > 0 ? c.r - Math.max(Math.hypot(p.x - c.x, p.y - c.y), Math.hypot(q.x - c.x, q.y - c.y)) : toSegment(c, p, q) - c.r);
      });
      let lo = 0, hi = 0;
      for (const t of wall.tris) for (let i = 0; i < 3; i++) {
        const v = 3 * mesh.triangles[3 * t + i], z = new THREE.Vector3(...mesh.vertices.slice(v, v + 3)).sub(face.frame.origin).dot(n);
        lo = Math.min(lo, z); hi = Math.max(hi, z);
      }
      const up = hi > -lo ? 1 : -1, wallDepth = Math.max(hi, -lo);
      // Paroi en facettes (bout d'un balayage, d'un tuyau courbé) : la facette voisine est courte,
      // la paroi continue au-delà. On la suit par les sommets proches du rayon, de proche en proche.
      const C = world(face, c), zs = [];
      for (let v = 0; v < mesh.vertices.length; v += 3) {
        const d = new THREE.Vector3(mesh.vertices[v], mesh.vertices[v + 1], mesh.vertices[v + 2]).sub(C), z = d.dot(n) * up;
        if (z > 0 && z < 2 * c.r && Math.abs(d.addScaledVector(n, -z * up).length() - c.r) < 0.2 * c.r) zs.push(z);
      }
      let depth = wallDepth;
      for (const z of zs.sort((a, b) => a - b)) { if (z - depth > Math.max(1, 0.3 * c.r)) break; depth = Math.max(depth, z); }
      return { face, c: C, r: Math.round(c.r * 1e4) / 1e4, side, up, depth, room, bent: depth > wallDepth + 1e-6 };
    }
  }
  return null;
}

// Cercle de l'arête, épais de quelques pixels, visible à travers la pièce.
export function roundMark(vp, edge) {
  const w = vp.camera.position.distanceTo(edge.c) * 0.004;
  const o = new THREE.Mesh(new THREE.TorusGeometry(edge.r, w, 8, 96), new THREE.MeshBasicMaterial({ color: 0xff8a3d, depthTest: false }));
  o.position.copy(edge.c); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), edge.face.frame.z); o.renderOrder = 3;
  return o;
}

export function roundFinish(d, kind, edge) {
  const { side, up, r, c } = edge, f = edge.face.frame, fillet = kind === 'fillet', convex = up < 0;
  const max = Math.min(edge.room, edge.depth), P = { r: Math.min(2, Math.round(max * 50) / 100) }, C = dims(P, () => preview());
  const preview = () => {
    const g = new THREE.Group(), t = P.r;
    if (t > 0) {
      const pts = [new THREE.Vector2(r - side * t, 0), new THREE.Vector2(r, 0), new THREE.Vector2(r, up * t)];
      // Arc tangent aux deux faces, de la paroi à la face.
      if (fillet) for (let i = 1; i < 12; i++) { const a = (i / 12) * (Math.PI / 2); pts.push(new THREE.Vector2(r - side * t + side * t * Math.cos(a), up * t - up * t * Math.sin(a))); }
      pts.push(pts[0].clone());
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 96));
      g.add(m); g.matrixAutoUpdate = false; g.matrix.makeBasis(f.x, f.z, f.x.clone().cross(f.z)).setPosition(c);
    }
    d.setPreview(g, t > max + 1e-6 ? 0x888888 : convex ? 0xe74c3c : 0x2ecc71);
  };
  d.open(fillet ? 'CONGÉ D’ARÊTE' : 'CHANFREIN', [
    row('Arête', el('span', { className: 'hint', textContent: `bord rond Ø${fmt(Math.round(2 * r * 100) / 100)} mm, ${convex ? 'vive' : 'rentrante'}` })),
    row(fillet ? 'Rayon' : 'Distance', C.input('r', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
  ], {
    key: kind,
    ok: () => {
      if (!(P.r > 0)) return false;
      if (P.r > max + 1e-6) { d.ctx.notify(`${fillet ? 'Rayon trop grand' : 'Distance trop grande'} : au plus ${fmt(Math.floor(max * 100) / 100)} mm sur ce bord.`, true); return false; }
      const n = d.ctx.nextIndex(), name = `${fillet ? 'conge' : 'chanfrein'}${n}`, dim = fillet ? 'rayon' : 'distance';
      // Coin de l'outil poussé au-delà des deux faces, plus que la flèche des facettes : ni faces
      // confondues avec la pièce, ni pellicule laissée le long du bord ; d'un rayon de plus sur une
      // paroi courbée (bout d'un balayage), qui s'écarte de l'axe du bord.
      const eps = Math.round((0.02 + 0.002 * r) * 1e3) / 1e3, out = litp(Math.round((r + side * (eps + (edge.bent && convex ? P.r : 0))) * 1e4) / 1e4), over = litp(-up * eps);
      const x = `(${lit(r)} ${side > 0 ? '-.' : '+.'} ${dim})`, y = up > 0 ? dim : `(-.${dim})`, v2 = (a, b) => `Geom.V2.v ${a} ${b}`;
      const polygon = (...p) => `Profile.polygon [ ${(side * up > 0 ? p : p.reverse()).join('; ')} ]`; // sens direct
      const poly = fillet
        ? `Profile.difference (${polygon(v2(out, over), v2(out, y), v2(x, y), v2(x, over))}) (Profile.translate (${v2(x, y)}) (Profile.circle ~r:${dim}))`
        : polygon(v2(out, over), v2(out, y), v2(lit(r), y), v2(x, '0.'), v2(x, over));
      const code = `  let%feat ${name} =\n    let ${dim} = ${C.code('r')} in\n    let repere = Geom.Frame.make ~origin:${v3(c)} ~x:${v3n(f.x)} ~z:${v3n(f.z)} in\n    Shape.(revolve (${poly}) |> place repere)\n  in\n`;
      d.ctx.insert(code, name, convex ? 'cut' : 'join', n);
    },
  });
  preview();
}

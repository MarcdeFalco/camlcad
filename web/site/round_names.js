// Faces rondes et coins de coupe écrits par leur nom : « Thread.cut corps "d/flanc" », Thread.sleeve (Cad.Round),
// « Face.meet plan corps "g/haut" "d/droite" ». Ce qui s'appuie dessus suit les paramètres.
import * as THREE from 'three';
import { designation } from './face_names.js';

const at = (a, i) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
// Étape du journal qui est, à elle seule, le résultat courant (« resultat3 »), ou undefined.
export const bodyFeature = (ctx) => ctx.journal()?.features?.find((f) => f.name === ctx.resultExpr() && !f.suppressed);

// Nom, dans l'étape ft, du cylindre cliqué c (cylinderFace), et sens de son axe par rapport à celui
// du clic : { name, flip }, ou null (arc d'esquisse : des facettes, sans nom).
export function roundRef(ft, c) {
  for (const [name, ...v] of ft?.rounds ?? []) {
    const o = at(v, 0), d = at(v, 3), w = c.center.clone().sub(o);
    if (v[8] !== c.outer || Math.abs(v[6] - c.r) > 0.01 || Math.abs(d.dot(c.axis)) < 0.99999) continue;
    if (w.addScaledVector(d, -w.dot(d)).length() < 0.01) return { name, flip: d.dot(c.axis) < 0 };
  }
  return null;
}

// Parties visibles d'un cylindre du maillage, le long de l'axe de c : [[début, fin]…], comptées depuis
// c.center. Un trou à travers deux parois en a deux ; Round.on les numérote dans le sens de son axe.
export function roundSpans(mesh, c) {
  const V = mesh.vertices, T = mesh.triangles, out = [], p = (i) => at(V, 3 * i).sub(c.center);
  for (let t = 0; t < T.length; t += 3) {
    const q = [p(T[t]), p(T[t + 1]), p(T[t + 2])], z = q.map((u) => u.dot(c.axis));
    if (q.some((u, i) => Math.abs(Math.sqrt(Math.max(0, u.lengthSq() - z[i] * z[i])) - c.r) > 0.01)) continue;
    const n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize();
    if (Math.abs(n.dot(c.axis)) > 1e-3 || n.dot(q[0]) > 0 !== c.outer) continue;
    out.push([Math.min(...z), Math.max(...z)]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out.reduce((l, [a, b]) => { const e = l[l.length - 1]; if (e && a <= e[1] + 1e-3) e[1] = Math.max(e[1], b); else l.push([a, b]); return l; }, []);
}

// Point (x, y) du plan f au croisement de deux faces planes nommées de l'étape ft : leurs noms, écrits
// pour Face.meet ; null si ce n'est pas un coin de la coupe. De préférence des faces dont les sommets
// entourent le point : un autre plan peut passer là par hasard.
export function meetRef(ft, f, { x, y }) {
  const P = f.origin.clone().addScaledVector(f.x, x).addScaledVector(f.y, y), names = ft?.face_names ?? [];
  const through = (ft?.faces ?? []).flatMap((a, k) => {
    const n = at(a, 0), des = designation(ft, k);
    if (des?.on !== 'on' || names.indexOf(names[k]) !== k || Math.abs(P.clone().sub(at(a, 3)).dot(n)) > 0.006) return [];
    const box = new THREE.Box3(); for (let i = 6; i + 2 < a.length; i += 3) box.expandByPoint(at(a, i));
    return [{ arg: des.arg, u: n.dot(f.x), v: n.dot(f.y), near: !box.isEmpty() && box.expandByScalar(0.02).containsPoint(P) }];
  }).sort((a, b) => b.near - a.near);
  for (const [i, a] of through.entries()) for (const b of through.slice(i + 1)) if (Math.abs(a.u * b.v - a.v * b.u) > 0.05) return `${a.arg} ${b.arg}`;
  return null;
}

// Intersecter (Black Book ch. 5, Practical 4) : la section de la pièce par le plan de
// l'esquisse devient des contours de lignes à points fixes, où le tracé s'accroche ; la touche X
// (ou Construction) les passe en construction, comme dans le livre.
import * as THREE from 'three';
import { sectionLoops, dot } from './drawing_geom.js';
import { split } from './sketch_trim.js';
import { key } from './sketch_cycles.js';

const v3 = (t) => [t.x, t.y, t.z];
const round = (x) => Math.round(x * 1000) / 1000;

// Points alignés (facettes d'un cylindre coupé le long de son axe) ou confondus : retirés.
function simplify(P) {
  let out = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(q.x - p.x, q.y - p.y) > 1e-4; });
  for (let again = true; again && out.length > 3;) {
    again = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), l = Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y);
      if (Math.abs(cr) <= 1e-6 * l) { out.splice(i, 1); again = true; break; }
    }
  }
  return out;
}

// Rend un message d'erreur, ou rien si les contours ont été ajoutés.
export function intersectPart(ed) {
  const f = ed.plane;
  if (!ed.mesh?.triangles?.length) return 'Intersecter : pas encore de pièce à couper.';
  const o = v3(f.origin), cam = { r: v3(f.x), u: v3(f.y), e: v3(f.z) };
  const loops = sectionLoops(ed.mesh, { p0: o, n: cam.e }, cam);
  if (!loops.length) return 'Intersecter : le plan d’esquisse ne coupe pas la pièce.';
  const ox = dot(o, cam.r), oy = dot(o, cam.u);
  for (const L of loops) {
    const P = simplify(L.map(([x, y]) => ({ x: round(x - ox), y: round(y - oy) })));
    if (P.length < 3) continue;
    const first = ed.pts.length;
    for (const p of P) ed.pts.push({ x: p.x, y: p.y, fixed: true });
    ed.refKeys ??= new Set();
    P.forEach((_, k) => { ed.lines.push([first + k, first + ((k + 1) % P.length)]); ed.refKeys.add(key(first + k, first + ((k + 1) % P.length))); });
    ed.loops.push(P.map((_, k) => first + k));
  }
  return null;
}

// Coupe (Slice) : la pièce devant le plan d'esquisse est masquée ; la case de la palette la
// commande, et la quitter l'enlève.
export function slice(ed, on) {
  const box = document.getElementById('sketch-slice');
  if (box) { box.checked = on; box.onchange = () => slice(ed, box.checked); }
  const f = ed.plane;
  ed.ctx.clip?.(on && f ? new THREE.Plane(f.z.clone().negate(), f.z.dot(f.origin)) : null);
}

// Point posé sur une ligne de la section : la ligne est coupée en ce
// point, comme un modeleur y voit un sommet ; un morceau peut alors rester du profil quand le
// reste passe en construction. Rend i.
export function splitFixed(ed, i) {
  const c = i == null || !ed.refKeys ? null : ed.cons.find((x) => x.kind === 'on_line' && x.refs[0] === i && ed.lines[x.refs[1]] && ed.refKeys.has(key(...ed.lines[x.refs[1]])));
  if (!c) return i;
  const j = c.refs[1], [a, b] = ed.lines[j];
  ed.cons.splice(ed.cons.indexOf(c), 1);
  split(ed, j, i); ed.refKeys.add(key(a, i)); ed.refKeys.add(key(i, b));
  for (const l of ed.loops) {
    if (!l.every((x) => typeof x === 'number')) continue;
    const k = l.findIndex((x, m) => { const y = l[(m + 1) % l.length]; return (x === a && y === b) || (x === b && y === a); });
    if (k >= 0) { l.splice(k + 1, 0, i); break; }
  }
  return i;
}

// Sommet de la pièce sous le curseur (accroche 'face') : un point déjà dessiné au même endroit
// est repris (coin d'une section intersectée) ; une ligne de l'esquisse sous le curseur qui ne
// passe pas par ce sommet l'emporte (l'esquisse avant les arêtes du modèle). Rend v, un indice
// de point, ou null.
export function modelSnap(ed, v, n) {
  if (v?.kind !== 'face') return v;
  const same = ed.pts.findIndex((p) => Math.hypot(p.x - v.x, p.y - v.y) < 1e-6);
  if (same >= 0) return same;
  if (n?.kind !== 'l') return v;
  const [A, B] = ed.lines[n.i].map((i) => ed.pts[i]), dx = B.x - A.x, dy = B.y - A.y;
  return Math.abs((v.x - A.x) * dy - (v.y - A.y) * dx) / (Math.hypot(dx, dy) || 1) > 1e-6 ? null : v;
}

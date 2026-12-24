// Plans posés sur la pièce ou sur une esquisse (Black Book ch. 3, Tangent Plane et Plane Along
// Path) : tangent à un cylindre au point cliqué, perpendiculaire à un chemin.
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row } from './dialogs.js';
import { cylinderFace } from './cylinder_face.js';
import { readPaths } from './sketch_read.js';
import { walker } from './repeat.js';

const unit = (textContent) => el('span', { className: 'unit', textContent });
const hint = (textContent) => el('div', { className: 'hint', textContent });
const show = (d, f) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 30)); m.matrixAutoUpdate = false; m.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin); d.setPreview(m, 0xe0a030); };

// Tangent à un cylindre : z sortant, x le long de l'axe, origine au point de contact. L'angle se
// lit autour de l'axe, depuis X (depuis Y pour un axe selon X), et se cale au degré près.
export function tangentPlane(d, done) {
  const P = { c: null, deg: 0, pos: 0 };
  const basis = () => { const k = P.c.axis, u = new THREE.Vector3(...(Math.abs(k.x) > 0.9 ? [0, 1, 0] : [1, 0, 0])); u.addScaledVector(k, -u.dot(k)).normalize(); return [u, k.clone().cross(u)]; };
  const frame = () => {
    const [u, v] = basis(), t = (P.deg * Math.PI) / 180, z = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)).multiplyScalar(P.c.outer ? 1 : -1), x = P.c.axis.clone();
    return { origin: P.c.center.clone().addScaledVector(x, P.pos).addScaledVector(z, P.c.outer ? P.c.r : -P.c.r), x, y: z.clone().cross(x), z };
  };
  const preview = () => (P.c ? show(d, frame()) : d.setPreview(null));
  const name = el('span', { className: 'hint', id: 'tangent-ref', textContent: 'à cliquer dans la vue' });
  const deg = num(0, (v) => { P.deg = v; preview(); }), pos = num(0, (v) => { P.pos = v; preview(); });
  d.open('PLAN TANGENT', [
    row('Cylindre', name), row('Angle', deg, unit('°')), row('Position sur l’axe', pos, unit('mm')),
    hint('Cliquez le cylindre à l’endroit voulu : le plan s’y pose. Une esquisse dessinée dessus permet de percer ou d’écrire sur un arbre.'),
  ], { key: 'tangentplane', ok: () => { if (!P.c) { d.ctx.notify('Plan tangent : cliquez d’abord un cylindre de la pièce.', true); return false; } done(frame()); } });
  d.canvasClick = (e) => {
    const part = d.ctx.part(), hit = part && d.ctx.viewport.ray(e).intersectObject(part)[0], c = hit && cylinderFace(d.ctx.mesh(), hit.faceIndex);
    if (!c) { if (hit) d.ctx.notify('Plan tangent : cette face n’est pas un cylindre.', true); return true; }
    P.c = c;
    const [u, v] = basis(), o = hit.point.clone().sub(c.center);
    P.deg = Math.round((Math.atan2(o.dot(v), o.dot(u)) * 180) / Math.PI); if (Math.abs(P.deg - Math.round(P.deg / 45) * 45) <= 4) P.deg = Math.round(P.deg / 45) * 45; // cale sur les axes et diagonales
    P.pos = Math.round(o.dot(c.axis) * 2) / 2;
    if (Math.abs(P.pos - c.h / 2) < 0.05 * c.h) P.pos = c.h / 2; // milieu
    deg.value = String(P.deg); pos.value = String(P.pos);
    name.textContent = `${c.outer ? 'arbre' : 'trou'} Ø${Math.round(c.r * 200) / 100}, longueur ${Math.round(c.h * 100) / 100}`; preview(); return true;
  };
}

// Perpendiculaire à un chemin (contour ou ligne ouverte d'une esquisse) : z suit le chemin, y la
// normale de l'esquisse. Position en mm depuis le début du chemin.
export function pathPlane(d, done) {
  const paths = Object.fromEntries(readPaths(d.ctx).map((p) => [p.name, { ...p, w: walker(p.path, p.closed) }])), keys = Object.keys(paths);
  if (!keys.length) { d.ctx.notify('Plan le long d’un chemin : dessinez d’abord une esquisse (une ligne ouverte ou un contour).', true); return; }
  const P = { path: keys[keys.length - 1], s: 0 };
  const frame = () => {
    const { frame: f, w } = paths[P.path], q = w.locate(Math.max(0, Math.min(w.total, P.s)));
    const z = f.x.clone().multiplyScalar(Math.cos(q.a)).addScaledVector(f.y, Math.sin(q.a)), y = f.z.clone();
    return { origin: f.origin.clone().addScaledVector(f.x, q.x).addScaledVector(f.y, q.y), x: y.clone().cross(z), y, z };
  };
  const len = el('span', { className: 'hint', id: 'path-length' });
  const preview = () => { len.textContent = `sur ${Math.round(paths[P.path].w.total * 100) / 100} mm`; show(d, frame()); };
  d.open('PLAN SUR UN CHEMIN', [
    row('Chemin', choice(Object.fromEntries(keys.map((k) => [k, k])), P.path, (v) => { P.path = v; preview(); })),
    row('Position', num(P.s, (v) => { P.s = v; preview(); }, { min: 0 }), unit('mm'), len),
  ], { key: 'pathplane', ok: () => done(frame()) });
  preview();
}

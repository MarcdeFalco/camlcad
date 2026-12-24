// Plans de construction (Black Book ch. 3 et 9, Offset Plane ; ch. 3, Plane at Angle).
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row } from './dialogs.js';
import { basePlanes, faceLoops, faceSketch } from './planes.js';
import { distanceHandle } from './gizmo.js'; import { dimInput } from './dim_input.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(12)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
const NAMES = { XY: 'Plan XY', XZ: 'Plan XZ', YZ: 'Plan YZ' };

// Plan décalé : la référence est un plan d'origine, un plan de construction ou une face plane,
// choisi dans la liste, le navigateur ou la vue ; la distance se tape sur la flèche ou se tire.
// face : face plane déjà cliquée (référence d'office).
export function offsetPlane(d, done, face) {
  const vp = d.ctx.viewport, planes = d.ctx.allPlanes();
  const refs = Object.fromEntries(Object.entries(planes).map(([k, p]) => [k, { frame: p.frame, code: p.code, label: NAMES[k] ?? k }]));
  const P = { ref: 'XY', d: 10 };
  const addFace = (f) => { const s = faceSketch(d.ctx.journal(), f); refs.face = { frame: s.frame, code: `(${s.code})`, label: s.ref ? `Face de ${s.ref[0]}` : 'Face cliquée' }; return 'face'; };
  if (face) P.ref = addFace(face);
  const refSel = choice({}, null, (v) => set(v));
  const fill = () => { refSel.replaceChildren(...Object.entries(refs).map(([k, r]) => new Option(r.label, k))); refSel.value = P.ref; };
  const preview = () => {
    const f = refs[P.ref].frame, m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40));
    m.matrixAutoUpdate = false; m.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin.clone().addScaledVector(f.z, P.d));
    d.setPreview(m, 0xe0a030);
  };
  const handle = () => {
    d.gizmo?.dispose(); const f = refs[P.ref].frame;
    d.gizmo = distanceHandle(vp, { origin: f.origin.clone(), dir: f.z, value: P.d, onChange: (v) => { P.d = v; P.x = null; dIn.value = String(v); preview(); }, onType: (v, x, text) => { P.d = v; P.x = x; dIn.value = x ? text : String(v); d.gizmo.set(v); preview(); } });
    window.camlcadGizmo = d.gizmo; // inspection (tests)
  };
  const set = (k) => { P.ref = k; fill(); preview(); handle(); };
  const dIn = dimInput(P.d, (v, x) => { P.d = v; P.x = x; d.gizmo?.set(v); preview(); });
  d.open('PLAN DÉCALÉ', [
    row('Référence', refSel),
    row('Distance', dIn, el('span', { className: 'unit', textContent: 'mm' })),
    el('div', { className: 'hint', textContent: 'Référence : cliquez un plan (vue, navigateur) ou une face plane.' }),
  ], { key: 'offsetplane', ok: () => done(`Geom.Plane.offset ${P.x ? `(${P.x})` : litp(P.d)} ${refs[P.ref].code}`) });
  d.planePick = (k) => { if (!refs[k]) return false; set(k); return true; };
  d.canvasClick = (e) => { const f = d.ctx.faceAt(e); if (f) { set(addFace(f)); return true; } const k = vp.pickPlane(e); if (k) set(k); return !!k; };
  vp.showPlanes(planes); d.ctx.onCloseExtra = () => vp.hidePlanes();
  set(P.ref);
}

// Plan à un angle : plan d'origine tourné autour de son axe x ou y local, ou face cliquée tournée
// autour de l'arête la plus proche du clic ; done(repère three.js).
export function anglePlane(d, done) {
  const P = { ref: 'XY', axis: 'x', deg: 45 }, faces = {};
  const base = () => (P.ref === 'face' ? faces.face : basePlanes[P.ref].frame);
  const frame = () => {
    const b = base(), ax = P.axis === 'x' ? b.x : b.y, q = new THREE.Quaternion().setFromAxisAngle(ax, (P.deg * Math.PI) / 180);
    return { origin: b.origin.clone(), x: b.x.clone().applyQuaternion(q), y: b.y.clone().applyQuaternion(q), z: b.z.clone().applyQuaternion(q) };
  };
  const preview = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40)); m.matrixAutoUpdate = false; const f = frame(); m.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin); d.setPreview(m, 0xe0a030); };
  const axis = choice({ x: 'x du plan', y: 'y du plan' }, P.axis, (v) => { P.axis = v; preview(); }), axisRow = row('Axe', axis);
  const ref = choice(NAMES, P.ref, (v) => { P.ref = v; axisRow.hidden = v === 'face'; if (v === 'face') P.axis = axis.value = 'x'; preview(); });
  d.open('PLAN À UN ANGLE', [
    row('Référence', ref), axisRow,
    row('Angle', num(P.deg, (v) => { P.deg = v; preview(); }), el('span', { className: 'unit', textContent: '°' })),
    el('div', { className: 'hint', textContent: 'Ou cliquez une face près d’une de ses arêtes : le plan part de la face et tourne autour de l’arête.' }),
  ], { key: 'angleplane', ok: () => done(frame()) });
  d.canvasClick = (e) => {
    const f = d.ctx.faceAt(e), hit = f && d.ctx.viewport.ray(e).intersectObject(d.ctx.part())[0];
    if (!hit) return true;
    const o = hit.point.clone().sub(f.frame.origin), q = { x: o.dot(f.frame.x), y: o.dot(f.frame.y) }, l = faceLoops(d.ctx.mesh(), f), edge = nearestEdge(l, q);
    if (!edge) return true;
    // Repère de la face : x le long de l'arête, y vers l'intérieur, origine au milieu de l'arête.
    const { a, b } = edge, len = Math.hypot(b.x - a.x, b.y - a.y), z = f.frame.z.clone(), w = (x, y) => f.frame.x.clone().multiplyScalar(x).addScaledVector(f.frame.y, y);
    let x = w((b.x - a.x) / len, (b.y - a.y) / len); const origin = f.frame.origin.clone().add(w((a.x + b.x) / 2, (a.y + b.y) / 2));
    if (z.clone().cross(x).dot(hit.point.clone().sub(origin)) < 0) x = x.negate();
    faces.face = { origin, x, y: z.clone().cross(x), z };
    if (!ref.querySelector('[value=face]')) ref.append(new Option('Face, autour de l’arête', 'face'));
    ref.value = 'face'; ref.onchange();
    return true;
  };
  preview();
}
const nearestEdge = (loops, q) => {
  let best = null, d = Infinity;
  for (const l of loops) l.forEach((a, i) => {
    const b = l[(i + 1) % l.length], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy; if (L2 < 1e-9) return;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L2)), e = Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy);
    if (e < d) { d = e; best = { a, b }; }
  });
  return best;
};

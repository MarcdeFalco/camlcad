// Coupe (Black Book ch. 8, Section Analysis) : un plan parallèle à un plan d'origine ou à une face
// cliquée, tiré par sa flèche. La matière tranchée est une vraie face : son aire s'affiche, et
// Mesurer sait viser ses contours (épaisseurs de paroi, jeux). Mécanismes compris, en mouvement.
import * as THREE from 'three';
import { el } from './timeline.js';
import { choice, row } from './dialogs.js';
import { distanceHandle } from './gizmo.js';

const AXES = { XY: [0, 0, 1], XZ: [0, 1, 0], YZ: [1, 0, 0] };
const COLORS = [0xd0453a, 0x2f7fd0, 0xe0a126, 0x3f9d57, 0x8e5bbf, 0x2aa5a0, 0xc75c93, 0x7a6a52];
const r2 = (x) => Math.round(x * 100) / 100 + 0;

// Contours fermés de la matière dans le plan N·p = d (repère du maillage) : matière à gauche en
// regardant depuis +N. Chaque point est sur une arête du maillage : ils se chaînent sans tolérance.
export function contours({ vertices: V, triangles: T }, N, d) {
  const s = new Float64Array(V.length / 3);
  for (let i = 0; i < s.length; i++) s[i] = N.x * V[3 * i] + N.y * V[3 * i + 1] + N.z * V[3 * i + 2] - d;
  const next = new Map(), n = s.length, key = (i, j) => (i < j ? i * n + j : j * n + i);
  for (let t = 0; t < T.length; t += 3) {
    let from = -1, to = -1;
    for (let k = 0; k < 3; k++) { const i = T[t + k], j = T[t + ((k + 1) % 3)]; if (s[i] >= 0 && s[j] < 0) from = key(i, j); else if (s[i] < 0 && s[j] >= 0) to = key(i, j); }
    if (from >= 0) next.set(from, to);
  }
  const at = (k) => { const j = k % n, i = (k - j) / n, u = s[i] / (s[i] - s[j]); return new THREE.Vector3(...[0, 1, 2].map((c) => V[3 * i + c] + u * (V[3 * j + c] - V[3 * i + c]))); };
  const out = [];
  while (next.size) {
    const first = next.keys().next().value, pts = []; let k = first;
    while (next.has(k)) { const q = next.get(k); next.delete(k); pts.push(at(k)); k = q; }
    if (k === first) { const c = tidy(pts); if (c.length > 2) out.push(c); }
  }
  return out;
}
// Sans les points doubles ni alignés (traces des diagonales de triangles) : les côtés redeviennent entiers.
function tidy(pts) {
  const line = new THREE.Line3(), q = new THREE.Vector3();
  let p = pts.filter((x, i) => x.distanceTo(pts[(i + 1) % pts.length]) > 1e-4);
  for (let again = true; again && p.length > 2;) {
    const kept = [];
    p.forEach((x, i) => { const a = kept[kept.length - 1] ?? p[p.length - 1], b = p[(i + 1) % p.length]; if (a !== b && line.set(a, b).closestPointToPoint(x, true, q).distanceTo(x) < 2e-4) return; kept.push(x); });
    again = kept.length < p.length; p = kept;
  }
  return p;
}

// Face tranchée d'un maillage : { vertices, triangles, area, loops }, dans le repère du maillage ; null hors matière.
export function sectionCap(mesh, N, d) {
  const loops = contours(mesh, N, d); if (!loops.length) return null;
  const x = new THREE.Vector3(Math.abs(N.x) < 0.9 ? 1 : 0, Math.abs(N.x) < 0.9 ? 0 : 1, 0).cross(N).normalize(), y = N.clone().cross(x);
  const flat = loops.map((l) => l.map((p) => new THREE.Vector2(p.dot(x), p.dot(y)))), area = flat.map((l) => THREE.ShapeUtils.area(l));
  const inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i].y > p.y !== l[j].y > p.y && p.x < ((l[j].x - l[i].x) * (p.y - l[i].y)) / (l[j].y - l[i].y) + l[i].x) c = !c; return c; };
  const outer = flat.map((_, i) => i).filter((i) => area[i] > 0), holes = new Map(outer.map((i) => [i, []]));
  flat.forEach((l, i) => { if (area[i] > 0) return; const o = outer.filter((k) => inside(l[0], flat[k])).sort((a, b) => area[a] - area[b])[0]; if (o != null) holes.get(o).push(i); });
  const vertices = [], triangles = [];
  for (const o of outer) {
    const base = vertices.length / 3, ids = [o, ...holes.get(o)];
    for (const i of ids) for (const p of loops[i]) vertices.push(p.x, p.y, p.z);
    for (const t of THREE.ShapeUtils.triangulateShape(flat[o], holes.get(o).map((i) => flat[i]))) triangles.push(...t.map((k) => k + base));
  }
  return { vertices: Float32Array.from(vertices), triangles: Uint32Array.from(triangles), area: area.reduce((a, b) => a + b, 0), loops };
}

export class Section {
  // ctx : viewport, dialogs, notify, targets() → [{ object, mesh, name? }], measure(fin) (ouvre Mesurer ; fin() à sa fermeture)
  constructor(ctx) { this.ctx = ctx; this.P = null; this.caps = null; this.clipped = new Set(); this.plane = new THREE.Plane(); }
  get active() { return !!this.caps; }
  // Faces tranchées, à mesurer comme les pièces.
  targets() { return this.caps ? this.caps.children.filter((o) => o.isMesh).map((o) => ({ object: o, mesh: o.userData.cap, name: `Coupe${o.userData.name ? ` de ${o.userData.name}` : ''}` })) : []; }

  open() {
    if (!this.ctx.targets().length) { this.ctx.notify('Pas de pièce à couper.', true); return; }
    const d = this.ctx.dialogs, vp = this.ctx.viewport;
    if (!this.P) { this.P = { plane: 'XZ', d: 0, flip: false, keep: false }; this.orient(new THREE.Vector3(...AXES.XZ)); }
    const P = this.P, input = el('input', { type: 'number', step: 'any', value: String(P.d), className: 'noenter' }), flip = el('input', { type: 'checkbox', checked: P.flip }), keep = el('input', { type: 'checkbox', checked: P.keep });
    const sync = () => { input.value = String(P.d); flip.checked = P.flip; this.handle(input); this.apply(); };
    const sel = choice({ XY: 'Plan XY', XZ: 'Plan XZ', YZ: 'Plan YZ', face: 'Face cliquée' }, P.plane, (v) => { P.plane = v; if (AXES[v]) { this.orient(new THREE.Vector3(...AXES[v])); sync(); } });
    input.oninput = () => { const x = Number(input.value); if (input.value === '' || !Number.isFinite(x)) return; P.d = x; d.gizmo?.set(x - P.base); this.apply(); };
    flip.onchange = () => { P.flip = flip.checked; this.apply(); };
    keep.onchange = () => { P.keep = keep.checked; };
    let measuring = false;
    d.open('COUPE', [
      row('Plan', sel), row('Décalage', input, el('span', { className: 'unit', textContent: 'mm' })),
      row('Inverser', flip), row('Garder en fermant', keep),
      el('div', { id: 'section-area', className: 'hint' }),
      Object.assign(el('button', { id: 'section-measure', textContent: '📏 Mesurer dans la coupe' }), { onclick: () => { measuring = true; this.ctx.measure(() => setTimeout(() => { if (this.active && d.box.hidden) this.open(); else P.keep = true; })); } }),
      el('div', { className: 'hint', textContent: 'Tirez la flèche, ou cliquez une face plane pour couper parallèlement à elle.' }),
    ], { key: 'section', okLabel: 'Fermer', cancel: false });
    d.canvasClick = (e) => { const h = this.pick(e); if (h) { P.plane = sel.value = 'face'; this.orient(h, true); sync(); } return true; };
    d.ctx.onCloseExtra = () => { if (!measuring && !P.keep) this.stop(); };
    this.handle(input); this.apply();
    const follow = () => { if (!this.active) return; if (this.stamp() !== this.seen) this.apply(); this.loop = requestAnimationFrame(follow); };
    cancelAnimationFrame(this.loop); follow(); vp.renderer.localClippingEnabled = true;
  }

  box() { const b = new THREE.Box3(); for (const t of this.ctx.targets()) { t.object.updateMatrixWorld(true); b.expandByObject(t.object); } return b; }
  // Aire tranchée au décalage d, pièce par pièce.
  areas(d) { return this.ctx.targets().map((t) => { const l = new THREE.Plane(this.P.n.clone(), -d).applyMatrix4(t.object.matrixWorld.clone().invert()); return sectionCap(t.mesh, l.normal, -l.constant)?.area ?? 0; }); }
  // Plan au milieu de la pièce selon n, ou dans un mécanisme là où il traverse le plus de pièces ; la moitié du côté de l'œil est retirée, sinon la coupe serait cachée.
  orient(n, outward) {
    const P = this.P, b = this.box(), c = b.getCenter(new THREE.Vector3()), vp = this.ctx.viewport;
    P.n = n.clone().normalize(); const back = Math.min(...P.n.toArray()) < -Math.max(...P.n.toArray()) - 1e-9; if (back) P.n.negate(); // décalage compté dans le sens des axes
    P.d = Math.round(P.n.dot(c) * 2) / 2;
    const s = b.getSize(new THREE.Vector3()), h = (s.x * Math.abs(P.n.x) + s.y * Math.abs(P.n.y) + s.z * Math.abs(P.n.z)) / 2, mid = P.d; let most = -1;
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) { const at = Math.round((mid + (k * h) / 7) * 2) / 2, n = this.areas(at).filter((a) => a > 0).length; if (n > most) { most = n; P.d = at; } }
    P.flip = outward ? back : vp.camera.position.clone().sub(c).dot(P.n) < 0;
  }
  // Flèche posée à côté de la pièce, sa pointe à la hauteur du plan.
  handle(input) {
    const { dialogs: d, viewport: vp } = this.ctx, P = this.P, b = this.box(), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3());
    const half = (size.x * Math.abs(P.n.x) + size.y * Math.abs(P.n.y) + size.z * Math.abs(P.n.z)) / 2, side = Math.abs(P.n.z) > 0.7 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    side.addScaledVector(P.n, -side.dot(P.n)).normalize();
    P.base = Math.floor(P.n.dot(c) - half) - 2;
    const out = (size.x * Math.abs(side.x) + size.y * Math.abs(side.y) + size.z * Math.abs(side.z)) / 2 + 5;
    d.gizmo?.dispose();
    d.gizmo = distanceHandle(vp, { origin: c.clone().addScaledVector(side, out).addScaledVector(P.n, P.base - P.n.dot(c)), dir: P.n, value: P.d - P.base, onChange: (v) => { P.d = r2(v + P.base); input.value = String(P.d); this.apply(); } });
  }
  // Normale (monde) de la face visée, parmi ce que la coupe laisse voir.
  pick(e) {
    const rc = this.ctx.viewport.ray(e); let best = null;
    for (const t of this.ctx.targets()) { const h = rc.intersectObject(t.object, false).find((x) => this.visible(x.point)); if (h && (!best || h.distance < best.h.distance)) best = { h, t }; }
    return best && best.h.face.normal.clone().transformDirection(best.t.object.matrixWorld);
  }
  visible(p) { const c = this.ctx.viewport.clip; return !c || c.distanceToPoint(p) > -1e-6; }
  stamp() { return this.ctx.targets().map((t) => { t.object.updateMatrixWorld(true); return t.object.uuid + t.object.matrixWorld.elements.map((x) => x.toFixed(4)).join(); }).join('|'); }

  apply() {
    const vp = this.ctx.viewport, P = this.P, targets = this.ctx.targets(), seen = this.stamp();
    this.clear(); this.seen = seen; this.caps = new THREE.Group();
    const plane = this.plane; plane.set(P.n.clone().multiplyScalar(P.flip ? 1 : -1), P.flip ? -P.d : P.d);
    vp.setClip(plane);
    const lines = [], black = [];
    targets.forEach((t, i) => {
      if (t.object !== vp.part) t.object.traverse((o) => { if (o.material && !this.clipped.has(o.material)) { o.material.clippingPlanes = [plane]; o.material.needsUpdate = true; this.clipped.add(o.material); } });
      const inv = t.object.matrixWorld.clone().invert(), local = new THREE.Plane(P.n.clone(), -P.d).applyMatrix4(inv), cap = sectionCap(t.mesh, local.normal, -local.constant);
      if (!cap) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cap.vertices, 3)); g.setIndex(new THREE.BufferAttribute(cap.triangles, 1));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: COLORS[i % COLORS.length], side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: i + 1 }));
      m.matrixAutoUpdate = false; m.matrix.copy(t.object.matrixWorld); m.userData = { cap, name: t.name }; this.caps.add(m);
      for (const l of cap.loops) l.forEach((p, k) => black.push(p.clone().applyMatrix4(m.matrix), l[(k + 1) % l.length].clone().applyMatrix4(m.matrix)));
      lines.push([t.name, cap.area]);
    });
    this.caps.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(black), new THREE.LineBasicMaterial({ color: 0x1c2733 })));
    vp.scene.add(this.caps); this.caps.updateMatrixWorld(true);
    document.getElementById('section-area')?.replaceChildren(...(lines.length ? lines.map(([n, a]) => el('div', { className: 'measure-main', textContent: `${n ? `${n} : ` : 'Section : '}${r2(a)} mm²` })) : [el('div', { textContent: 'Le plan ne traverse pas la matière.' })]));
  }
  clear() {
    if (this.caps) { this.ctx.viewport.scene.remove(this.caps); this.caps.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.caps = null; }
  }
  stop() {
    cancelAnimationFrame(this.loop); this.clear(); this.P = null;
    for (const m of this.clipped) { m.clippingPlanes = []; m.needsUpdate = true; } this.clipped.clear();
    this.ctx.viewport.setClip(null);
  }
}

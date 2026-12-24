// Mesurer (Black Book ch. 8, Measure) : deux éléments cliqués sur la pièce ou sur les pièces d'un
// mécanisme (sommet, arête, cercle, face, cylindre). L'élément visé s'éclaire sous le curseur ;
// distances, angles, entraxe et jeu suivent le mouvement du mécanisme.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { el } from './timeline.js';
import { entityAt } from './mesh_entities.js';
import { place, closest, relations } from './measure_math.js';

const COLORS = [0xff8a3d, 0x2ea3f2], HOVER = 0xffc89a;
const r2 = (x) => String(Math.round(x * 100) / 100 + 0); // au centième, quelle que soit la longueur
const xyz = (v) => [v.x, v.y, v.z].map(r2).join(', ');
const HINT = 'Cliquez un sommet, une arête, un cercle ou une face, puis un second élément. Échap : fermer.';

function describe(e) {
  switch (e.kind) {
    case 'vertex': return `sommet (${xyz(e.p)})`;
    case 'line': return `arête droite, longueur ${r2(e.length)} mm`;
    case 'circle': return `${e.closed ? 'cercle' : 'arc'} Ø ${r2(2 * e.r)} mm (rayon ${r2(e.r)}), centre (${xyz(e.center)})`;
    case 'cylinder': return `${e.hole ? 'alésage' : 'cylindre'} Ø ${r2(2 * e.r)} mm (rayon ${r2(e.r)}), longueur ${r2(e.length)} mm`;
    case 'plane': return `face plane ${r2(e.area)} mm²`;
    default: return 'surface courbe';
  }
}

export class Measure {
  // ctx : viewport, dialogs, notify, targets() → [{ object, mesh, name? }] (pièces affichées et leur maillage),
  // visible(point) : faux pour ce qu'une coupe retire
  constructor(ctx) { this.ctx = ctx; this.active = false; this.picks = []; this.marks = null; this.glow = null; }

  start(done) {
    if (!this.ctx.targets().length) { this.ctx.notify('Pas de pièce à mesurer.', true); return; }
    this.picks = [];
    this.ctx.dialogs.open('MESURER', [el('div', { id: 'measure-out', className: 'hint', textContent: HINT })], { key: 'measure', okLabel: 'Fermer', cancel: false });
    this.ctx.dialogs.ctx.onCloseExtra = () => { this.stop(); done?.(); }; this.active = true;
    const follow = () => { if (!this.active) return; if (this.stamp() !== this.seen) this.update(); this.loop = requestAnimationFrame(follow); };
    this.seen = this.stamp(); follow();
  }
  stop() { this.active = false; cancelAnimationFrame(this.loop); this.picks = []; this.drop('marks'); this.drop('glow'); }
  drop(k) { const g = this[k]; this[k] = null; if (g) { this.ctx.viewport.scene.remove(g); g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); } }

  // Élément sous la souris : { ent, target, p (point visé, repère de la pièce) }, ou null.
  under(e) {
    const vp = this.ctx.viewport, rc = vp.ray(e), H = vp.renderer.domElement.clientHeight, px = (d) => (2 * d * Math.tan((vp.camera.fov * Math.PI) / 360)) / H;
    const targets = this.ctx.targets(); let first = null, near = null;
    for (const t of targets) { t.object.updateMatrixWorld(true); const h = rc.intersectObject(t.object, false).find((x) => this.ctx.visible(x.point)); if (h && (!first || h.distance < first.h.distance)) first = { t, h }; }
    // La face est celle de la pièce touchée ; une arête peut être à la pièce voisine, si elle n'est pas derrière.
    for (const t of targets) {
      const M = t.object.matrixWorld, inv = M.clone().invert(), ray = rc.ray.clone().applyMatrix4(inv), h = first?.t === t ? { point: first.h.point.clone().applyMatrix4(inv), faceIndex: first.h.faceIndex, distance: first.h.distance } : null;
      const ent = entityAt(t.mesh, ray, h, px, (p) => this.ctx.visible(p.clone().applyMatrix4(M)));
      if (!ent) continue;
      const q = ent.kind === 'vertex' ? ent.p : ent.tris ? h.point : this.onCurve(ent, ray), d = q.distanceTo(ray.origin), face = !!ent.tris;
      if (first && first.t !== t && d > first.h.distance + 12 * px(d)) continue;
      if (!near || (near.face && !face) || (near.face === face && d < near.d)) near = { ent, target: t, p: q.clone(), d, face };
    }
    return near;
  }
  onCurve(ent, ray) {
    let best = null, d = Infinity; const r = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = 1; i < ent.pts.length; i++) { const x = ray.distanceSqToSegment(ent.pts[i - 1], ent.pts[i], r, s); if (x < d) { d = x; best = s.clone(); } }
    return best;
  }

  hover(e) {
    if (this.queued) { this.queued = e; return; }
    this.queued = e;
    requestAnimationFrame(() => {
      const ev = this.queued; this.queued = null; this.drop('glow');
      const u = this.active && this.under(ev);
      if (u) { this.glow = new THREE.Group(); this.paint(this.glow, place(u.ent, u.target.mesh, u.target.object.matrixWorld), HOVER); this.ctx.viewport.scene.add(this.glow); }
    });
  }
  click(e) {
    const u = this.under(e);
    if (!u) return;
    if (this.picks.length >= 2 || !this.picks.every((k) => this.live(k))) this.picks = [];
    this.picks.push(u); this.update();
  }

  // La pièce mesurée est-elle toujours affichée ? (sinon le modèle a changé : mesure à refaire)
  live(k) { return this.ctx.targets().some((t) => t.object === k.target.object); }
  // Change dès qu'une pièce mesurée bouge ou disparaît.
  stamp() { return this.picks.map((k) => (this.live(k) ? k.target.object.matrixWorld.elements.map((x) => x.toFixed(5)).join() : 'x')).join('|'); }

  paint(g, E, color) {
    if (E.kind === 'vertex') {
      const s = new THREE.Points(new THREE.BufferGeometry().setFromPoints([E.p]), new THREE.PointsMaterial({ color, size: 10 * devicePixelRatio, sizeAttenuation: false, depthTest: false }));
      s.renderOrder = 6; g.add(s);
    } else if (E.prims[0].length === 3) {
      const f = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(E.prims.flat()), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      f.renderOrder = 4; g.add(f);
    } else this.segments(g, E.prims, color, 5);
  }
  segments(g, segs, color, linewidth) {
    const l = new LineSegments2(new LineSegmentsGeometry().setPositions(segs.flat().flatMap((p) => p.toArray())), new LineMaterial({ color, linewidth, depthTest: false }));
    l.renderOrder = 5; g.add(l);
  }

  update() {
    this.drop('marks');
    if (!this.picks.every((k) => this.live(k))) this.picks = [];
    this.seen = this.stamp();
    const out = document.getElementById('measure-out'), g = (this.marks = new THREE.Group()), lines = [], say = (t, strong) => lines.push(el('div', { textContent: t, className: strong ? 'measure-main' : '' }));
    const E = this.picks.map((k) => place(k.ent, k.target.mesh, k.target.object.matrixWorld)), P = this.picks.map((k) => k.p.clone().applyMatrix4(k.target.object.matrixWorld));
    E.forEach((e, i) => { this.paint(g, e, COLORS[i]); say(`${i + 1}. ${this.picks[i].target.name ? `${this.picks[i].target.name} : ` : ''}${describe(e)}`); });
    if (E.length === 2) {
      const [a, b] = E, same = this.picks[0].target.object === this.picks[1].target.object && a.kind === b.kind && a.prims.length === b.prims.length && a.prims.every((q, i) => q.every((p, j) => p.distanceTo(b.prims[i][j]) < 1e-6));
      const near = same ? null : closest(a, b);
      if (near) say(`Distance minimale : ${r2(near.d)} mm`, true);
      for (const { label, value, unit } of relations(a, b)) say(`${label}${label.includes(',') ? '' : ' :'} ${r2(value)}${unit === '°' ? '°' : ` ${unit}`}`, true);
      const [p, q] = near && near.d > 1e-6 ? [near.a, near.b] : P, d = P[1].clone().sub(P[0]);
      say(`Points cliqués. Distance : ${r2(d.length())} mm`); say(`Δx ${r2(d.x)} · Δy ${r2(d.y)} · Δz ${r2(d.z)} mm`);
      if (p.distanceTo(q) > 1e-6) this.segments(g, [[p, q]], 0xd6336c, 3);
    }
    this.ctx.viewport.scene.add(g);
    if (out) out.replaceChildren(...(lines.length ? lines : [el('div', { textContent: HINT })]));
  }
}

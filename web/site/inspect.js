// Propriétés physiques (Black Book ch. 8) : volume, masse par matière et centre de gravité d'une
// pièce ou d'un mécanisme (une matière par pièce ; le centre suit le mouvement).
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { choice, row } from './dialogs.js';

const DENSITY = { PLA: 1.24, PETG: 1.27, ABS: 1.04, ASA: 1.07, TPU: 1.21, Nylon: 1.14, Aluminium: 2.7, Acier: 7.85, Laiton: 8.5 }; // g/cm³

// Volume (mm³) et centre de gravité d'un maillage fermé (tétraèdres depuis l'origine).
export function massProps({ vertices: V, triangles: T }) {
  let vol = 0; const c = [0, 0, 0];
  for (let t = 0; t < T.length; t += 3) {
    const [a, b, d] = [T[t], T[t + 1], T[t + 2]].map((i) => [V[3 * i], V[3 * i + 1], V[3 * i + 2]]);
    const det = a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0]);
    vol += det / 6;
    for (let k = 0; k < 3; k++) c[k] += ((a[k] + b[k] + d[k]) * det) / 24;
  }
  return { volume: vol, center: c.map((x) => (vol ? x / vol : 0)) };
}

export class Inspect {
  // ctx : viewport, dialogs, notify, targets() → [{ object, mesh, name? }] (pièces affichées)
  constructor(ctx) { this.ctx = ctx; this.mark = null; this.mats = new Map(); }
  drop() { cancelAnimationFrame(this.loop); if (this.mark) { this.ctx.viewport.scene.remove(this.mark); this.mark.geometry.dispose(); this.mark.material.dispose(); this.mark = null; } }

  properties() {
    const T = this.ctx.targets();
    if (!T.length) { this.ctx.notify('Pas de pièce.', true); return; }
    const parts = T.map((t) => ({ ...t, ...massProps(t.mesh) })), total = parts.reduce((s, p) => s + p.volume, 0), many = parts.length > 1;
    const mat = (p) => this.mats.get(p.name ?? '') ?? 'PLA', grams = (p) => (p.volume / 1000) * DENSITY[mat(p)];
    const mass = el('span', { id: 'props-mass' }), center = el('span', { id: 'props-center' });
    const names = Object.fromEntries(Object.keys(DENSITY).map((k) => [k, k])), weights = parts.map(() => el('span', { className: 'unit' }));
    const selects = parts.map((p) => choice(names, mat(p), (v) => { this.mats.set(p.name ?? '', v); upd(); }));
    const upd = () => {
      const m = parts.reduce((s, p) => s + grams(p), 0), c = new THREE.Vector3();
      for (const p of parts) { p.object.updateMatrixWorld(true); c.addScaledVector(new THREE.Vector3(...p.center).applyMatrix4(p.object.matrixWorld), grams(p) / (m || 1)); }
      mass.textContent = `${fmt(m)} g (plein${many ? '' : `, ${DENSITY[mat(parts[0])]} g/cm³`})`;
      center.textContent = `(${c.toArray().map((x) => fmt(Math.round(x * 100) / 100 + 0)).join(', ')})`;
      weights.forEach((w, i) => { w.textContent = `${fmt(grams(parts[i]))} g`; });
      this.mark.position.copy(c);
    };
    this.ctx.dialogs.open('PROPRIÉTÉS', [
      row('Volume', el('span', { id: 'props-volume', textContent: `${fmt(total / 1000)} cm³` })),
      row('Centre de gravité', center),
      ...(many ? [
        row('Masse totale', mass),
        row('Matière', choice({ '': 'Choisir pour toutes…', ...names }, '', (v) => { if (!v) return; parts.forEach((p, i) => { this.mats.set(p.name ?? '', v); selects[i].value = v; }); upd(); })),
        ...parts.map((p, i) => row(p.name, selects[i], weights[i])),
      ] : [row('Matière', selects[0]), row('Masse', mass)]),
    ], { key: 'props', okLabel: 'Fermer', cancel: false });
    this.drop();
    this.mark = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 10), new THREE.MeshBasicMaterial({ color: 0x9b59b6, depthTest: false }));
    this.mark.renderOrder = 5; this.ctx.viewport.scene.add(this.mark);
    this.ctx.dialogs.ctx.onCloseExtra = () => this.drop();
    const follow = () => { const s = parts.map((p) => p.object.matrix.elements.join()).join('|'); if (s !== this.seen) { this.seen = s; upd(); } this.loop = requestAnimationFrame(follow); };
    this.seen = null; follow();
  }
}

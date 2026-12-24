// Analyse d'épaisseur (Black Book ch. 8, Inspect ; utile à l'impression 3D) : en chaque point,
// distance à la paroi d'en face le long de la normale rentrante ; rouge sous le seuil (parois trop
// fines pour la buse), jaune sous le double, gris au-delà. Épaisseur mini affichée, avec ce qu'un
// trancheur en fait.
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { num, row } from './dialogs.js';
import { RayBvh } from './ray_bvh.js';

const STEP = 2; // mm : les grands triangles sont découpés, une paroi en biseau n'a pas une seule épaisseur
const SMALL = 0.05;
const FACING = 0.95; // cosinus : au-delà de 18° entre les deux faces, c'est le bord d'une arête vive, pas une paroi

// Points P (9 par triangle) → { pos, th, area } : triangles découpés, épaisseur et aire de chacun ;
// th = Infinity sans paroi en face. Par tranches ([yield] rend la main à la page, le résultat vient
// à la fin) : une grosse pièce prend plusieurs secondes. min : la plus petite, coins compris, sur au moins SMALL mm² (pas un pli).
export function* thicknesses(P) {
  const bvh = new RayBvh(P), n = P.length / 9, N = new Float32Array(3 * n), pos = [], th = [], area = [];
  const at = (t, u, v) => [0, 1, 2].map((c) => P[9 * t + c] * (1 - u - v) + P[9 * t + 3 + c] * u + P[9 * t + 6 + c] * v);
  const A = new Float32Array(n);
  yield;
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [at(t, 0, 0), at(t, 1, 0), at(t, 0, 1)], u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
    const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...w);
    A[t] = l / 2; if (l > 0) for (let k = 0; k < 3; k++) N[3 * t + k] = w[k] / l;
  }
  const probe = (t, u, v) => {
    const d = [-N[3 * t], -N[3 * t + 1], -N[3 * t + 2]], h = bvh.hit(at(t, u, v).map((x, k) => x + 1e-4 * d[k]), d);
    if (!h) return Infinity;
    const q = 3 * h.tri;
    return N[q] * d[0] + N[q + 1] * d[1] + N[q + 2] * d[2] > FACING ? h.t : Infinity;
  };
  const corners = [];
  for (let t = 0; t < n; t++) {
    if (t % 256 === 255) yield;
    if (A[t] < 1e-9) continue;
    const c = [at(t, 0, 0), at(t, 1, 0), at(t, 0, 1)], long = Math.max(...[0, 1, 2].map((k) => Math.hypot(...c[k].map((x, i) => x - c[(k + 1) % 3][i]))));
    const m = Math.min(24, Math.max(1, Math.ceil(long / STEP)));
    const tri = (...uv) => {
      const v = probe(t, (uv[0] + uv[2] + uv[4]) / 3, (uv[1] + uv[3] + uv[5]) / 3);
      th.push(v); area.push(A[t] / (m * m));
      for (let k = 0; k < 6; k += 2) pos.push(...at(t, uv[k], uv[k + 1]));
    };
    for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) {
      tri(i / m, j / m, (i + 1) / m, j / m, i / m, (j + 1) / m);
      if (i + j < m - 1) tri((i + 1) / m, j / m, (i + 1) / m, (j + 1) / m, i / m, (j + 1) / m);
    }
    if (m > 1) for (const [u, v] of [[0.01, 0.01], [0.98, 0.01], [0.01, 0.98]]) corners.push([probe(t, u, v), A[t] / (m * m)]);
  }
  let min = Infinity, seen = 0;
  for (const [v, s] of th.map((v, i) => [v, area[i]]).concat(corners).filter(([v]) => v < Infinity).sort((p, q) => p[0] - q[0])) { min = v; seen += s; if (seen >= SMALL) break; }
  return { pos: Float32Array.from(pos), th: Float32Array.from(th), area: Float32Array.from(area), min };
}

// Mesuré avec PrusaSlicer 2.7, buse de 0,4 mm : murs droits de 0,05 à 1,2 mm.
export function slicerVerdict(t) {
  if (t <= 0.1) return 'le trancheur ne l’imprime pas';
  if (t < 0.38) return 'imprimée plus large que dessinée (un trait de 0,38 mm)';
  if (t < 0.8) return 'un seul trait de buse, fragile';
  return '';
}

export function thicknessDialog(d, vp) {
  const part = vp.part;
  if (!part) { d.ctx.notify('Pas de pièce à analyser.', true); return; }
  const P = { min: 1.2 }, info = el('div', { id: 'thickness-info', className: 'hint' });
  const g = new THREE.BufferGeometry(), map = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6 }));
  let found = null, col, closed = false;
  const paint = () => {
    if (!found) return;
    const { th, area, min } = found;
    let thin = 0, total = 0;
    th.forEach((v, t) => {
      total += area[t]; if (v < P.min) thin += area[t];
      const rgb = v < P.min ? [0.85, 0.25, 0.2] : v < 2 * P.min ? [0.95, 0.8, 0.2] : [0.6, 0.65, 0.7];
      for (let k = 0; k < 3; k++) col.set(rgb, 3 * (3 * t + k));
    });
    g.attributes.color.needsUpdate = true;
    const verdict = slicerVerdict(min);
    info.textContent = min === Infinity ? 'Aucune paroi à mesurer.'
      : `Épaisseur minimale : ${fmt(Math.round(min * 100) / 100)} mm${verdict && ` (${verdict})`} · sous ${fmt(P.min)} mm : ${fmt(Math.round((100 * thin) / total))} % de la surface`;
  };
  d.open('ÉPAISSEUR', [
    row('Seuil', num(P.min, (v) => { if (v > 0) { P.min = v; paint(); } }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    el('div', { className: 'hint', textContent: 'Rouge : plus fin que le seuil (1,2 mm : trois traits d’une buse de 0,4) ; jaune : moins du double.' }),
    info,
  ], { key: 'thickness', okLabel: 'Fermer', cancel: false });
  d.ctx.onCloseExtra = () => { closed = true; vp.scene.remove(map); g.dispose(); map.material.dispose(); part.visible = true; };
  // Une grosse pièce prend plusieurs secondes : le dialogue s'affiche d'abord, le calcul suit.
  info.textContent = 'Analyse en cours…';
  const work = thicknesses(part.geometry.attributes.position.array);
  let left = Infinity;
  const step = () => {
    if (closed) return;
    // Tranche d'au moins 30 ms, et aussi longue que ce que la page a pris entre deux (dessin de la
    // vue, lent sans carte graphique) : le calcul garde la moitié du temps.
    const now = performance.now(), end = now + Math.min(400, Math.max(30, now - left));
    let s; do s = work.next(); while (!s.done && performance.now() < end);
    if (!s.done) { left = performance.now(); setTimeout(step); return; }
    found = s.value; col = new Float32Array(found.pos.length);
    g.setAttribute('position', new THREE.BufferAttribute(found.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    part.visible = false; vp.scene.add(map);
    paint();
  };
  requestAnimationFrame(() => setTimeout(step));
}

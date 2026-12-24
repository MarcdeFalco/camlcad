// Aperçu du texte : les vrais traits de Cad_parts.Text (glyphs.js, engendré), épais de hauteur / 7,
// à plat ou enroulés sur un arbre.
import * as THREE from 'three';
import { ADVANCE, GLYPHS } from './glyphs.js';

const glyph = (c) => GLYPHS[c] ?? GLYPHS[c.toUpperCase()] ?? GLYPHS['?'];
const LEADING = 11; // interligne de Cad_parts.Text
const longest = (text) => Math.max(...text.split('\n').map((l) => [...l].length));
// Largeur en mm, épaisseur du trait comprise.
export const textWidth = (text, size) => Math.max(0, ADVANCE * longest(text) - 2) * size / 6 + size / 7;

// `place` : point (x, y) du texte centré et hauteur t (0 dessous, 1 dessus) -> Vector3.
export function textMesh(text, size, place) {
  const k = size / 6, w = size / 7, x0 = -Math.max(0, ADVANCE * longest(text) - 2) / 2, rows = text.split('\n'), pos = [], idx = [];
  const bar = (ax, ay, bx, by) => {
    const L = Math.hypot(bx - ax, by - ay), ux = L > 1e-9 ? (bx - ax) / L : 1, uy = L > 1e-9 ? (by - ay) / L : 0;
    const len = L + w, n = Math.max(1, Math.ceil(len / 2)), first = pos.length / 3; // tronçons de 2 mm : le trait suit l'arbre
    for (let i = 0; i <= n; i++) for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      const a = (len * i) / n - w / 2;
      pos.push(...place(ax + ux * a - uy * s * w / 2, ay + uy * a + ux * s * w / 2, t).toArray());
    }
    const quad = (a, b, c, d) => idx.push(first + a, first + b, first + c, first + a, first + c, first + d);
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) quad(4 * i + j, 4 * i + 4 + j, 4 * i + 4 + (j + 1) % 4, 4 * i + (j + 1) % 4);
    quad(0, 1, 2, 3); quad(4 * n + 3, 4 * n + 2, 4 * n + 1, 4 * n);
  };
  rows.forEach((row, r) => [...row].forEach((c, i) => {
    const y0 = LEADING * ((rows.length - 1) / 2 - r) - 3, at = (s, j) => [(s[2 * j] + ADVANCE * i + x0) * k, (s[2 * j + 1] + y0) * k];
    for (const s of glyph(c)) for (let j = 0; j < Math.max(1, s.length / 2 - 1); j++) bar(...at(s, j), ...at(s, s.length > 2 ? j + 1 : j));
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g);
}

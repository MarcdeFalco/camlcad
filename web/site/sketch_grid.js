// Quadrillage du plan d'esquisse, avec son pas : sans lui, un plan vertical est vide et rien ne dit
// si l'on dessine un bouton ou une porte. Le pas (1, 2 ou 5 × 10ⁿ mm) suit le zoom.
import * as THREE from 'three';

const niceStep = (x) => { const p = 10 ** Math.floor(Math.log10(x)); return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= x); };
const mm = (x) => `${String(Number(x.toPrecision(3))).replace('.', ',')} mm`;
export const setScale = (step) => { document.getElementById('scale').textContent = `Carreau : ${mm(step)}`; };

const shown = () => document.querySelector('[data-nav=grid]').classList.contains('on');

export class SketchGrid {
  constructor({ scene, camera, renderer }, frame) {
    this.scene = scene; this.camera = camera; this.canvas = renderer.domElement; this.frame = frame; this.step = null;
    this.toggle = () => setTimeout(() => this.update());
    document.querySelector('[data-nav=grid]').addEventListener('click', this.toggle);
    this.update();
  }
  update() {
    const f = this.frame, cam = this.camera, dist = Math.abs(cam.position.clone().sub(f.origin).dot(f.z));
    const h = 2 * dist * Math.tan((cam.fov * Math.PI) / 360); // hauteur du plan à l'écran, en mm
    const step = niceStep((h * 28) / (this.canvas.clientHeight || 800)); // au moins 28 pixels par carreau
    const at = cam.position.clone().sub(f.origin), big = 10 * step, half = Math.ceil((h * Math.max(1, cam.aspect)) / big) * big;
    const cx = Math.round(at.dot(f.x) / big) * big, cy = Math.round(at.dot(f.y) / big) * big, key = [step, cx, cy, half].join();
    if (this.lines) this.lines.visible = shown();
    if (key === this.key) return;
    this.key = key; this.step = step; setScale(step);
    this.clear();
    const thin = [], bold = [];
    for (let i = -half; i <= half + step / 2; i += step) {
      const k = Math.round(i / step) * step;
      (Math.round((cx + k) / step) % 10 ? thin : bold).push(cx + k, cy - half, 0, cx + k, cy + half, 0);
      (Math.round((cy + k) / step) % 10 ? thin : bold).push(cx - half, cy + k, 0, cx + half, cy + k, 0);
    }
    this.lines = new THREE.Group();
    for (const [pts, opacity] of [[thin, 0.35], [bold, 0.8]]) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.lines.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xa9b0ba, transparent: true, opacity, depthWrite: false })));
    }
    this.lines.matrixAutoUpdate = false;
    this.lines.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin.clone().addScaledVector(f.z, 0.01));
    this.lines.visible = shown();
    this.scene.add(this.lines);
  }
  clear() {
    if (!this.lines) return;
    this.scene.remove(this.lines); for (const l of this.lines.children) { l.geometry.dispose(); l.material.dispose(); }
    this.lines = null;
  }
  dispose() { this.clear(); document.querySelector('[data-nav=grid]').removeEventListener('click', this.toggle); setScale(10); } // 10 mm : la grille du sol
}

// Encombrement (monde) du dessin d'une esquisse : ses points, et les cercles et ellipses entiers.
export function drawingBox({ plane: f, pts, circles, ellipses }) {
  const b = new THREE.Box3(), at = (x, y) => b.expandByPoint(f.origin.clone().addScaledVector(f.x, x).addScaledVector(f.y, y));
  pts.forEach((p) => at(p.x, p.y));
  const round = [...circles, ...ellipses.map((e) => ({ c: e.c, r: Math.max(e.ry, Math.hypot(pts[e.a].x - pts[e.c].x, pts[e.a].y - pts[e.c].y)) }))];
  for (const { c, r } of round) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) at(pts[c].x + i * r, pts[c].y + j * r);
  return b;
}

// Impression 3D (Black Book ch. 1, « 3D Print ») : orienter la pièce sur le plateau en
// cliquant la face à poser, vérifier qu'elle tient dans le volume de l'imprimante, voir les
// surplombs à supporter (> 45°), exporter le STL dans cette orientation.
import * as THREE from 'three';
import { el, fmt, stlBlob } from './timeline.js';
import { facets } from './status.js'; // 19.99 (facettes) se lit 20, comme la ligne d'état
import { choice, row } from './dialogs.js';
import { planarFace } from './planes.js';
import { Layers } from './print_layers.js';
import { PrintBeds } from './print_beds.js';

export const PRINTERS = { mk4: ['Prusa MK4', 250, 210, 220], bambu: ['Bambu Lab X1/P1', 256, 256, 256], ender: ['Creality Ender 3', 220, 220, 250], mini: ['Prusa Mini', 180, 180, 180] };
const COS45 = Math.SQRT1_2 + 1e-4; // une pente à 45° juste s'imprime sans support : les arrondis de calcul ne la rougissent pas

export class Print3D extends PrintBeds {
  // ctx : viewport, dialogs, notify, mesh() (maillage évalué ; mécanisme : pièces placées, avec bodies),
  // show(oui) (pièces d'un mécanisme), export3mf('place', 'groups' ou 'flat', { down, copies, gap, width }), assembly() (Mech.printable), asm(), settled(), download(blob, ext, nom), name()
  constructor(ctx) { super(); this.ctx = ctx; this.preview = null; this.plate = null; this.q = new THREE.Quaternion(); this.printer = 'mk4'; this.layers = new Layers(this); this.copies = 1; this.gap = 5; }
  bed() { return PRINTERS[this.printer]; } // nom, largeur, profondeur, hauteur
  get active() { return this.preview != null; }

  open() {
    const m = this.ctx.mesh();
    if (!m || !m.triangles.length) { this.ctx.notify('Pas de pièce à imprimer.', true); return; }
    this.q.identity(); this.startBeds();
    const info = el('div', { id: 'print-info', className: 'hint' });
    this.ctx.dialogs.open('IMPRESSION 3D', [
      row('Imprimante', choice(Object.fromEntries(Object.entries(PRINTERS).map(([k, p]) => [k, `${p[0]} (${p[1]} × ${p[2]} × ${p[3]})`])), this.printer, (v) => { this.printer = v; this.update(); })),
      el('div', { className: 'hint', textContent: 'Cliquez la face à poser sur le plateau, elle devient bleue. Rouge : surplombs de plus de 45° (supports).' }),
      ...this.bedRows(),
      Object.assign(row('Exemplaires', Object.assign(el('input', { type: 'number', min: 1, max: 64, step: 1, value: this.copies, id: 'print-copies' }), { oninput: (e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 64) { this.copies = n; this.update(); } else if (e.target.value !== '') this.ctx.notify('Exemplaires : de 1 à 64 ; le plateau garde le nombre d’avant.', true); } }),
        el('span', { className: 'unit', textContent: 'écart' }), Object.assign(el('input', { type: 'number', min: 0, step: 'any', value: this.gap, id: 'print-gap' }), { oninput: (e) => { const g = Number(e.target.value); if (g >= 0) { this.gap = g; this.update(); } else if (e.target.value !== '') this.ctx.notify('Écart : positif ou nul ; le plateau garde l’écart d’avant.', true); } }), el('span', { className: 'unit', textContent: 'mm' })), { id: 'print-copies-row' }),
      info,
      ...this.layers.rows(),
      Object.assign(el('button', { textContent: 'Exporter le STL orienté' }), { onclick: () => this.export() }),
      ...(m.bodies ? [
        Object.assign(el('button', { textContent: '3MF, pièces en place' }), { onclick: () => this.exportPlace() }),
        Object.assign(el('button', { textContent: '3MF, pièces à plat' }), { onclick: () => this.exportPlate() }),
        el('div', { className: 'hint', textContent: 'À plat : chaque pièce côte à côte sur sa face, pour les imprimer puis les assembler.' })]
        : [Object.assign(el('button', { textContent: 'Exporter le 3MF orienté' }), { onclick: () => this.exportPlace() })]),
    ], { key: 'print', okLabel: this.parts ? 'OK' : 'Fermer', cancel: this.parts ? undefined : false, ok: () => { this.saveBeds(); } });
    this.ctx.dialogs.ctx.onCloseExtra = () => this.close();
    this.update();
  }

  // Maillage orienté : sommets tournés par q, posés sur z = 0 et centrés sur le plateau.
  oriented() {
    if (this.plated) return this.platedMesh();
    const { vertices: V, triangles: T } = this.ctx.mesh(), n = V.length / 3, out = new Float32Array(V.length), v = new THREE.Vector3();
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      v.set(V[3 * i], V[3 * i + 1], V[3 * i + 2]).applyQuaternion(this.q);
      for (let k = 0; k < 3; k++) { out[3 * i + k] = v.getComponent(k); lo[k] = Math.min(lo[k], out[3 * i + k]); hi[k] = Math.max(hi[k], out[3 * i + k]); }
    }
    const sh = [-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]], size = hi.map((h, k) => h - lo[k]);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[3 * i + k] += sh[k];
    // Exemplaires (Arrange) : grille presque carrée, centrée, écart this.gap entre les pièces.
    const c = this.copies, one = { vertices: out, triangles: T };
    if (c <= 1) return { ...one, size, one };
    const cols = Math.ceil(Math.sqrt(c)), rows = Math.ceil(c / cols), sx = size[0] + this.gap, sy = size[1] + this.gap;
    const V2 = new Float32Array(out.length * c), T2 = new T.constructor(T.length * c);
    for (let k = 0; k < c; k++) {
      const dx = ((k % cols) - (cols - 1) / 2) * sx, dy = (Math.floor(k / cols) - (rows - 1) / 2) * sy;
      for (let i = 0; i < n; i++) { V2[3 * (k * n + i)] = out[3 * i] + dx; V2[3 * (k * n + i) + 1] = out[3 * i + 1] + dy; V2[3 * (k * n + i) + 2] = out[3 * i + 2]; }
      for (let t = 0; t < T.length; t++) T2[k * T.length + t] = T[t] + k * n;
    }
    return { vertices: V2, triangles: T2, size: [cols * sx - this.gap, rows * sy - this.gap, size[2]], one };
  }

  // fit : recadrer la vue (non après un clic sur une pièce du plateau : on enchaîne sur la suivante).
  update(fit = true) {
    const o = this.oriented(), vp = this.ctx.viewport, P = PRINTERS[this.printer];
    // Surplombs : triangles tournés vers le bas à moins de 45° de la verticale, hors plateau.
    const { vertices: V, triangles: T } = o, pos = [], col = [];
    let over = 0, bed = 0, total = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t < T.length; t += 3) {
      a.fromArray(V, 3 * T[t]); b.fromArray(V, 3 * T[t + 1]); c.fromArray(V, 3 * T[t + 2]);
      const nrm = b.clone().sub(a).cross(c.clone().sub(a)), area = nrm.length() / 2; nrm.normalize();
      const onBed = Math.max(a.z, b.z, c.z) < 1e-3, down = nrm.z < -COS45 && !onBed;
      total += area; if (down) over += area; if (onBed) bed += area;
      for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); col.push(...(down ? [0.85, 0.25, 0.2] : onBed ? [0.2, 0.55, 0.95] : [0.6, 0.65, 0.7])); }
    }
    this.clear(true);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    this.preview = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6 }));
    const box = new THREE.Box3(new THREE.Vector3(-P[1] / 2, -P[2] / 2, 0), new THREE.Vector3(P[1] / 2, P[2] / 2, P[3]));
    this.plate = new THREE.Group();
    this.plate.add(new THREE.Box3Helper(box, 0x7a8594));
    const bedMesh = new THREE.Mesh(new THREE.PlaneGeometry(P[1], P[2]), new THREE.MeshBasicMaterial({ color: 0x2d333b, transparent: true, opacity: 0.12, side: THREE.DoubleSide }));
    this.plate.add(bedMesh);
    vp.scene.add(this.preview, this.plate);
    this.ctx.show(false); if (vp.part) vp.part.visible = false; if (vp.edges) vp.edges.visible = false;
    if (vp.grid) vp.grid.visible = false;
    const fits = o.size[0] <= P[1] && o.size[1] <= P[2] && o.size[2] <= P[3];
    const info = document.getElementById('print-info');
    if (info) info.replaceChildren(
      el('div', { id: 'print-size', textContent: `Encombrement : ${o.size.map((x) => fmt(facets(x))).join(' × ')} mm ${fits ? '✓ tient dans le volume' : '✗ dépasse le volume'}` }),
      el('div', { id: 'print-bed', textContent: `Appui sur le plateau : ${fmt(Math.round(bed))} mm²` }),
      el('div', { id: 'print-over', textContent: `Surplombs : ${fmt(Math.round(over))} mm² (${fmt(Math.round((100 * over) / total))} % de la surface)` }));
    this.fits = fits; this.overhang = over;
    // Cadré sur la pièce et le plateau autour, pas sur tout le volume : une petite pièce y était un
    // point, et c'est sa face qu'on clique. Pièce trop grande : le volume entier, pour voir où elle dépasse.
    const [sx, sy, sz] = o.size, around = new THREE.Mesh(new THREE.BoxGeometry(Math.min(P[1], 1.6 * sx), Math.min(P[2], 1.6 * sy), sz).translate(0, 0, sz / 2));
    this.plate.updateMatrixWorld(true); if (fit) vp.fit(fits ? [around] : [this.plate, this.preview]); around.geometry.dispose(); around.material.dispose();
    this.lastO = o; this.showBeds(); this.layers.reset();
  }

  // Clic sur le triangle k de l'aperçu.
  click(k) {
    if (this.plated) { this.pickBed(k); return; }
    const m = this.ctx.mesh(); this.pickFace(planarFace(m, k % (m.triangles.length / 3)));
  }
  // Direction de la pièce (ou de l'assemblage en place) tournée vers le bas, pour l'export 3MF.
  down() { return new THREE.Vector3(0, 0, -1).applyQuaternion(this.q.clone().invert()).toArray(); }
  // Clic sur la pièce affichée : la face plane touchée va sur le plateau (normale vers −z).
  pickFace(face) {
    if (!face) return;
    const n = face.frame.z.clone().normalize();
    this.q.setFromUnitVectors(n, new THREE.Vector3(0, 0, -1));
    this.update();
  }

  export() {
    const o = this.oriented();
    this.ctx.download(stlBlob(o), 'stl', `${this.ctx.name()}-impression`);
  }

  // Le même plateau que l'aperçu : orientation, exemplaires et écart.
  exportPlace() { this.ctx.export3mf('place', { down: this.down(), copies: this.copies, gap: this.gap }); }

  clear(keepPart) {
    const vp = this.ctx.viewport;
    this.layers.clear();
    for (const o of [this.preview, this.plate]) if (o) { vp.scene.remove(o); o.traverse((x) => { x.geometry?.dispose(); x.material?.dispose?.(); }); }
    this.preview = this.plate = null;
    if (!keepPart) { this.ctx.show(true); if (vp.part) vp.part.visible = true; if (vp.edges) vp.edges.visible = vp.style === 0; if (vp.grid) vp.grid.visible = true; }
  }
  close() { this.clear(false); this.ctx.viewport.fit(); }
}

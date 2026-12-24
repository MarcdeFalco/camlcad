// Mécanismes : une pièce par maillage, placée par sa matrice ; panneau
// « Mouvement » (un curseur par articulation, animation, interférences).
import * as THREE from 'three';
import { Viewport } from './viewport.js';
import { el, fmt } from './timeline.js';

export class Mech {
  // ctx : viewport, pose(drivers Map) (envoie au worker), dialogs
  constructor(ctx) {
    this.ctx = ctx; this.state = null; this.drivers = new Map(); this.anim = null;
    this.inflight = false; this.next = null;
  }
  get active() { return this.state != null; }
  // Pièces affichées, avec leur nom et leur maillage (mesurer).
  targets() { return this.state.meshes.map((o) => ({ object: o, ...o.userData.source })); }

  clear() {
    if (!this.state) return;
    for (const o of this.state.meshes) { this.ctx.viewport.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    this.state = null; this.stop();
  }

  show(m) {
    this.clear();
    const vp = this.ctx.viewport;
    vp.clearPart();
    const meshes = m.parts.map((p) => {
      const c = p.color ? new THREE.Color(p.color[0] / 255, p.color[1] / 255, p.color[2] / 255) : new THREE.Color(0x8c9aa8);
      const o = new THREE.Mesh(Viewport.geometry(p), new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, flatShading: true }));
      o.matrixAutoUpdate = false; o.userData.source = { name: p.name, mesh: { vertices: p.vertices, triangles: p.triangles } }; vp.scene.add(o); return o;
    });
    this.state = { meshes, coords: m.coords, parts: m.parts.map((p) => ({ name: p.name, vertices: p.vertices, triangles: p.triangles })), pose: new Map(), inter: [] };
    const known = new Set(m.coords.map((c) => c.name));
    for (const k of [...this.drivers.keys()]) if (!known.has(k)) this.drivers.delete(k);
    this.onPose(m);
    if (!vp.fitted) { meshes.forEach((o) => o.updateMatrixWorld(true)); vp.fit(meshes); vp.fitted = true; }
  }

  // Toutes les pièces à la pose courante en un maillage, un corps par pièce (impression 3D).
  mesh() {
    const s = this.state;
    if (!s?.base) return null;
    this.stop();
    const vertices = [], triangles = [], body = [], v = new THREE.Vector3();
    s.meshes.forEach((o, i) => {
      const p = s.parts[i], from = vertices.length / 3;
      for (let k = 0; k < p.vertices.length; k += 3) { v.fromArray(p.vertices, k).applyMatrix4(s.base[i]); vertices.push(v.x, v.y, v.z); }
      for (const t of p.triangles) triangles.push(t + from);
      for (let t = 0; t < p.triangles.length / 3; t++) body.push(i);
    });
    return { vertices: Float32Array.from(vertices), triangles: Uint32Array.from(triangles), bodies: { count: s.parts.length, body, names: s.parts.map((p) => p.name) } };
  }
  visible(on) { for (const o of this.state?.meshes ?? []) o.visible = on; }
  // L'assemblage en un maillage pour la mise en plan : triangle → pièce, noms des pièces.
  assemblyMesh() { const m = this.mesh(); return m && { ...m, partOf: Int32Array.from(m.bodies.body), names: m.bodies.names }; }

  onPose(m) {
    this.inflight = false;
    if (this.next) { const d = this.next; this.next = null; this.send(d); }
    const s = this.state;
    if (!s) return;
    if (!m.ok) { s.inter = [m.error]; this.refresh(); return; }
    s.base = s.meshes.map((_, i) => new THREE.Matrix4().fromArray(m.matrices.slice(16 * i, 16 * i + 16)));
    this.place();
    s.pose = new Map(m.pose);
    s.inter = m.interferences;
    this.refresh(); this.paintInter();
  }

  // Vue éclatée (Black Book ch. 10, Auto Explode) : chaque pièce s'écarte du centre de
  // l'assemblage, le long de la direction de son propre centre, d'un facteur f (0 : assemblé).
  place() {
    const s = this.state;
    if (!s?.base) return;
    const centers = s.meshes.map((o, i) => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(s.base[i]); });
    const mid = centers.reduce((a, c) => a.add(c), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, centers.length));
    s.meshes.forEach((o, i) => {
      const off = centers[i].clone().sub(mid).multiplyScalar(this.explode ?? 0);
      o.matrix.copy(s.base[i]).premultiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z));
      o.matrixWorldNeedsUpdate = true;
    });
  }
  setExplode(f) { this.explode = f; this.place(); }
  // Vidéo de l'animation (Black Book ch. 10, Publish Video) : un cycle de la première
  // liaison (4 s), enregistré depuis la vue en WebM. done(blob) à la fin.
  record(done) {
    if (!this.state?.coords.length || this.recording) return false;
    const canvas = this.ctx.viewport.renderer.domElement, stream = canvas.captureStream(30), chunks = [];
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
    this.recording = true;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => { this.recording = false; done(new Blob(chunks, { type: 'video/webm' })); };
    if (!this.anim) this.toggle();
    rec.start(250);
    setTimeout(() => { this.stop(); rec.stop(); }, 4000);
    return true;
  }

  // Interférences (Black Book ch. 8, Interference) : les paires de pièces qui se chevauchent à
  // la pose courante, listées ; les pièces en cause sont rougies tant que le dialogue est ouvert.
  interPanel() {
    if (!this.state) return;
    this.showInter = true;
    this.ctx.dialogs.open('INTERFÉRENCES', [el('ul', { id: 'inter-list', className: 'inter-list' }),
      el('div', { className: 'hint', textContent: 'À la pose courante (Mouvement pour en changer).' })], { key: 'inter', okLabel: 'Fermer', cancel: false });
    this.ctx.dialogs.ctx.onCloseExtra = () => { this.showInter = false; this.paintInter(); };
    this.paintInter();
  }
  paintInter() {
    const s = this.state; if (!s) return;
    const pairs = (s.inter ?? []).map((t) => /^(.+) \/ (.+) : ([\d.]+) mm³$/.exec(t)).filter(Boolean);
    const bad = new Set(this.showInter ? pairs.flatMap((m) => [m[1], m[2]]) : []);
    s.meshes.forEach((o, i) => o.material.emissive?.setHex(bad.has(s.parts[i].name) ? 0x990000 : 0x000000));
    const ul = document.getElementById('inter-list');
    if (ul) ul.replaceChildren(...(pairs.length ? pairs.map((m) => el('li', { textContent: `${m[1]} et ${m[2]} : ${m[3]} mm³` })) : [el('li', { textContent: 'Aucune interférence.' })]));
  }
  explodePanel() {
    if (!this.state) return;
    const input = el('input', { type: 'range', min: 0, max: 2, step: 0.05, value: this.explode ?? 0, id: 'explode' });
    const out = el('span', { className: 'unit', textContent: `${fmt(this.explode ?? 0)} ×` });
    input.oninput = () => { this.setExplode(Number(input.value)); out.textContent = `${fmt(Number(input.value))} ×`; };
    this.ctx.dialogs.open('VUE ÉCLATÉE', [el('div', { className: 'drow' }, el('label', { textContent: 'Écartement' }), el('div', { className: 'dctrl' }, input, out)),
      el('div', { className: 'hint', textContent: 'Fermer rassemble les pièces.' })], { key: 'explode', okLabel: 'Fermer', cancel: false });
    this.ctx.dialogs.ctx.onCloseExtra = () => this.setExplode(0);
  }

  send(d) {
    if (this.inflight) { this.next = d; return; }
    this.inflight = true;
    this.ctx.pose(d);
  }

  // Panneau « Mouvement » (dialogue de droite).
  panel() {
    const s = this.state;
    if (!s) return;
    const rows = s.coords.map((c) => {
      const v = s.pose.get(c.name) ?? 0;
      const out = el('span', { className: 'unit', textContent: `${fmt(v)} ${c.unit}` });
      const input = el('input', { type: 'range', min: c.lo, max: c.hi, step: (c.hi - c.lo) / 360, value: v });
      input.dataset.name = c.name;
      input.oninput = () => {
        this.stop();
        // un seul pilote à la fois : les autres coordonnées sont résolues
        this.drivers = new Map([[c.name, Number(input.value)]]);
        out.textContent = `${fmt(Number(input.value))} ${c.unit}`;
        this.send(this.drivers);
      };
      return el('div', { className: 'drow' }, el('label', { textContent: c.name }), el('div', { className: 'dctrl' }, input, out));
    });
    this.ctx.dialogs.panel('MOUVEMENT', [...rows, el('div', { id: 'inter', className: 'hint' })], 'motion');
    this.refresh();
  }
  refresh() {
    const s = this.state;
    const inter = document.getElementById('inter');
    if (inter) inter.textContent = s.inter.length ? 'Interférences : ' + s.inter.join(', ') : 'Aucune interférence.';
    for (const i of document.querySelectorAll('#dialog input[type=range][data-name]')) {
      const v = s.pose.get(i.dataset.name);
      if (v != null && !this.drivers.has(i.dataset.name)) { i.value = v; i.nextSibling.textContent = `${fmt(v)} ${s.coords.find((c) => c.name === i.dataset.name).unit}`; }
    }
  }

  stop() { if (this.anim) { cancelAnimationFrame(this.anim); this.anim = null; document.querySelector('#animate i').textContent = '▶'; } }
  toggle() {
    if (this.anim) { this.stop(); return; }
    const s = this.state;
    if (!s || !s.coords.length) return;
    const c = s.coords[0], t0 = performance.now();
    document.querySelector('#animate i').textContent = '⏸';
    const step = (t) => {
      const q = c.lo + ((((t - t0) / 4000) % 1) * (c.hi - c.lo));
      this.drivers = new Map([[c.name, q]]);
      if (!this.inflight) this.send(this.drivers);
      this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }
}

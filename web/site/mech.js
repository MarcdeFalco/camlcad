// Mécanismes : une pièce par maillage, placée par sa matrice ; panneau
// « Mouvement » (un curseur par articulation, animation, interférences).
import * as THREE from 'three';
import { Viewport } from './viewport.js';
import { el, fmt } from './timeline.js';
import { explodeOffsets } from './exploded.js';

export class Mech {
  // ctx : viewport, pose(drivers Map, check) et pull(message) (envoient au worker), dialogs
  constructor(ctx) {
    this.ctx = ctx; this.state = null; this.drivers = new Map(); this.anim = null;
    this.inflight = false; this.next = null; this.selected = new Set(); this.only = null;
    this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; ctx.viewport.scene.add(this.group);
  }
  // Assemblage affiché et piloté (faux quand un composant est ouvert : la vue est à lui).
  get active() { return this.state != null && this.only == null; }
  // Pièces affichées, avec leur nom et leur maillage (mesurer).
  targets() { return this.state.meshes.map((o) => ({ object: o, ...o.userData.source })); }

  clear() {
    if (!this.state) return;
    for (const o of this.state.meshes) { this.group.remove(o); o.traverse((x) => { x.geometry?.dispose(); x.material?.dispose(); }); }
    this.state = null; this.only = null; this.stop();
  }

  // m : résultat du worker ; only : nom du composant ouvert (les autres en transparence), ou null.
  show(m, only = null) {
    this.clear();
    const vp = this.ctx.viewport;
    vp.clearPart();
    const meshes = m.parts.map((p, i) => {
      const c = p.color ? new THREE.Color(p.color[0] / 255, p.color[1] / 255, p.color[2] / 255) : new THREE.Color(0x8c9aa8);
      const g = Viewport.geometry(p);
      const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, flatShading: true, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      o.add(Viewport.edges(g)); o.children[0].material.transparent = true;
      o.matrixAutoUpdate = false; o.userData.part = i; o.userData.source = { name: p.name, mesh: { vertices: p.vertices, triangles: p.triangles } }; this.group.add(o); return o;
    });
    const same = JSON.stringify(this.lastCoords) === JSON.stringify(m.coords); this.lastCoords = m.coords;
    this.state = { meshes, coords: m.coords, links: m.links ?? [], stages: m.stages ?? [], parts: m.parts, pose: new Map(), inter: [] };
    const known = new Set(m.coords.map((c) => c.name)), names = new Set(m.parts.map((p) => p.name));
    for (const k of [...this.drivers.keys()]) if (!known.has(k)) this.drivers.delete(k);
    for (const n of [...this.selected]) if (!names.has(n)) this.selected.delete(n);
    this.only = names.has(only) ? only : null;
    const late = this.inflight && this.drivers.size > 0; this.inflight = false; this.next = null;
    this.onPose(m);
    if (late) this.send(this.drivers); // geste fait pendant l'évaluation : il compte
    if (this.ctx.dialogs?.key === 'fold') this.onStale?.(same); if (!same && this.ctx.dialogs?.key === 'motion') this.panel(); // liaison changée panneau ouvert : ses curseurs aussi
    if (!vp.fitted && !this.only) { this.fit(); vp.fitted = true; }
  }
  // Ouvre un composant (ou revient à l'assemblage : null) sans réévaluer.
  open(name) { if (!this.state) return; this.stop(); this.only = this.state.parts.some((p) => p.name === name) ? name : null; this.place(); this.frameGroup(); this.paint(); }
  index(name) { return this.state?.parts.findIndex((p) => p.name === name) ?? -1; }
  // Pièces reliées à la pièce i par des liaisons (elle comprise).
  cluster(i) {
    const out = new Set([i]), l = this.state.links;
    for (let n = -1; n !== out.size;) { n = out.size; for (const { a, b } of l) if (out.has(a) || out.has(b)) { out.add(a); out.add(b); } }
    return out;
  }
  // Deux pièces (noms) qui ne bougent pas l'une par rapport à l'autre : reliées par des encastrements.
  welded(a, b) {
    const g = new Set([this.index(a)]), l = this.state.links.filter((x) => x.kind === 'fixed');
    for (let n = -1; n !== g.size;) { n = g.size; for (const x of l) if (g.has(x.a) || g.has(x.b)) { g.add(x.a); g.add(x.b); } }
    return g.has(this.index(b));
  }
  // Le groupe de la pièce i est-il tenu par la pièce fixe ? (elle est la première des racines)
  grounded(i) { return this.cluster(i).has(this.state.parts.findIndex((p) => p.root)); }
  // Déplacement provisoire de pièces (aperçu d'une liaison, pièce libre glissée) : Map i → matrice.
  shiftParts(m) { if (this.state) { this.state.extra = m; this.place(); } }
  fit() { this.group.updateMatrixWorld(true); this.ctx.viewport.fit(this.state.meshes); }
  // Composant ouvert : la vue est dans son repère ; les autres pièces, à leur place autour de lui,
  // transparentes. Sinon le repère du monde.
  frameGroup() {
    const s = this.state, k = this.only == null ? -1 : s.parts.findIndex((p) => p.name === this.only);
    this.group.matrix.copy(k < 0 ? new THREE.Matrix4() : s.base[k].clone().invert()); this.group.matrixWorldNeedsUpdate = true;
    s.meshes.forEach((o, i) => {
      o.visible = i !== k; o.material.opacity = k < 0 ? 1 : 0.18; o.material.depthWrite = k < 0;
      const e = o.children[0]; e.material.opacity = k < 0 ? e.userData.opacity : Math.min(0.15, e.userData.opacity);
    });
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
  // Les pièces, une par une, à leur place : { name, vertices, triangles } (export d'un STL par pièce).
  placed() {
    const m = this.mesh(); if (!m) return null; let v = 0;
    return this.state.parts.map((p, i) => {
      const vertices = m.vertices.slice(v, v += p.vertices.length);
      return { name: p.name, color: p.color, fixed: this.state.links.some((l) => l.kind === 'fixed' && (l.a === i || l.b === i)), vertices, triangles: Uint32Array.from(p.triangles) };
    });
  }
  // Pour le plateau d'impression : les pièces dans leur repère, leur place, leur face posée (direction) et leurs liaisons.
  printable() {
    const s = this.state; if (!s?.base || !this.active) return null;
    return { links: s.links, parts: s.parts.map((p, i) => ({ name: p.name, vertices: p.vertices, triangles: p.triangles, matrix: s.base[i], bed: p.bed ? new THREE.Vector3(...p.bed) : null })) };
  }
  visible(on) { for (const o of this.state?.meshes ?? []) o.visible = on; }
  // L'assemblage en un maillage pour la mise en plan : triangle → pièce, noms des pièces.
  assemblyMesh() { const m = this.mesh(); return m && { ...m, partOf: Int32Array.from(m.bodies.body), names: m.bodies.names }; }

  onPose(m) {
    this.inflight = false; const posed = this.posed; this.posed = null; if (posed) setTimeout(posed); // pièces placées
    if (this.next) { const f = this.next; this.next = null; this.post(f); }
    // Triés tout de suite : la bonne réponse peut suivre une réponse périmée sans laisser la main (ask2).
    const w = this.waiting ?? [], mine = (x) => m.kind !== 'pose' || x.id == null || x.id === m.id;
    this.waiting = w.filter((x) => !mine(x)); setTimeout(() => w.filter(mine).forEach((x) => x.ok(m)));
    const s = this.state;
    if (!s || (this.muted && m.ok)) return; // muted : contrôle dont la vue ne montre pas les poses
    if (!m.ok) { s.inter = [m.error]; this.refresh(); this.onFail?.(m.error); return; }
    s.base = s.meshes.map((_, i) => new THREE.Matrix4().fromArray(m.matrices.slice(16 * i, 16 * i + 16)));
    this.place(); this.frameGroup();
    s.pose = new Map(m.pose);
    // Contrôle trop long pour suivre le geste : redemandé quand le mouvement s'arrête.
    clearTimeout(this.idle);
    s.overlaps = m.interferences ? m.overlaps : null;
    if (m.interferences) s.inter = m.interferences; else this.idle = setTimeout(() => { if (!this.inflight) this.send(new Map(), true); }, 200); // jamais à la place d'une pose qui attend
    this.refresh(); this.paint(); this.onMove?.();
  }

  // Pièces à leur pose, écartées d'un facteur f par la vue éclatée (exploded.js ; 0 : assemblé).
  place() {
    const s = this.state;
    if (!s?.base) return;
    const f = this.explode ?? 0, offsets = f ? explodeOffsets(s.meshes.map((o, i) => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox.clone().applyMatrix4(s.base[i]); }), this.explodeMode) : null;
    s.meshes.forEach((o, i) => {
      const off = offsets ? offsets[i].multiplyScalar(f) : { x: 0, y: 0, z: 0 };
      o.matrix.copy(s.base[i]); if (s.extra?.has(i)) o.matrix.premultiply(s.extra.get(i));
      o.matrix.premultiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z));
      o.matrixWorldNeedsUpdate = true;
    });
  }
  setExplode(f) { this.explode = f; this.place(); this.ctx.viewport.wake(); }
  // Vidéo de l'animation (Black Book ch. 10, Publish Video) : un cycle de la première
  // liaison (4 s), ou l'animation lancée par start, enregistrée depuis la vue en WebM. done(blob) à la fin.
  record(done, start) {
    if (!this.state || (!start && !this.state.coords.length) || this.recording) return false;
    const canvas = this.ctx.viewport.renderer.domElement, stream = canvas.captureStream(30), chunks = [];
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
    this.recording = true;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => { this.recording = false; done(new Blob(chunks, { type: 'video/webm' })); };
    if (start) start(); else if (!this.anim) this.toggle();
    rec.start(250);
    setTimeout(() => { this.stop(); rec.stop(); }, 4000);
    return true;
  }

  paint() {
    const s = this.state; if (!s) return;
    const pairs = (s.inter ?? []).map((t) => /^(.+) \/ (.+) : ([\d.]+) mm³$/.exec(t)).filter(Boolean);
    const bad = new Set(this.showInter ? pairs.flatMap((m) => [m[1], m[2]]) : []);
    s.meshes.forEach((o, i) => { const n = s.parts[i].name; o.material.emissive?.setHex(bad.has(n) ? 0x990000 : this.selected.has(n) && !this.only ? 0x1f4fa0 : 0x000000); });
    const ul = document.getElementById('inter-list');
    if (ul) ul.replaceChildren(...(pairs.length ? pairs.map((m) => el('li', { textContent: `${m[1]} et ${m[2]} : ${m[3]} mm³` })) : [el('li', { textContent: 'Aucune interférence.' })]));
  }
  // Un seul message en route : le dernier demandé remplace celui qui attend.
  post(f) { if (this.inflight) { this.next = f; return; } this.inflight = true; f(); }
  send(d, check = false) { this.post(() => this.ctx.pose(d, check)); }
  // Pose demandée avec contrôle ; promesse de la réponse (ou du prochain résultat d'évaluation).
  ask(d = new Map()) { return new Promise((ok) => { (this.waiting ??= []).push({ ok }); this.send(d, true); }); }
  // Demande quelconque (f envoie le message, numéroté id) ; promesse de SA réponse, ou du résultat d'une
  // évaluation. La réponse à une demande d'avant une évaluation peut arriver après elle : on la passe.
  async ask2(id, f) {
    while (this.inflight) await new Promise((ok) => setTimeout(ok, 2));
    return new Promise((ok) => { (this.waiting ??= []).push({ ok, id }); this.post(f); });
  }

  // Pose demandée ; promesse tenue quand les pièces y sont.
  async settle(d) { while (this.inflight) await new Promise((ok) => setTimeout(ok, 5)); return new Promise((ok) => { this.posed = ok; this.send(d); }); }

  // Panneau « Mouvement » (dialogue de droite).
  panel() {
    const s = this.state;
    if (!s) return;
    const rows = s.coords.map((c) => {
      const v = s.pose.get(c.name) ?? 0;
      const out = el('span', { className: 'unit', textContent: `${fmt(v)} ${c.unit}` });
      const input = el('input', { type: 'range', min: c.lo, max: c.hi, step: (c.hi - c.lo) / 360, value: c.hi });
      if (Number(input.value) !== c.hi) input.step = ((c.hi - c.lo) / 360) * (1 - 1e-9); // l'arrondi du pas interdisait le dernier cran
      input.value = v;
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

// Cadrage de la vue 3D : cube de vue, vues normalisées, vue de trois quarts, tout voir.
// Complète la classe Viewport (viewport.js).
import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';

const $ = (id) => document.getElementById(id);

// Vues normalisées : direction vers la caméra et « haut » de l'écran.
export const VIEWS = {
  Dessus: { dir: [0, 0, 1], up: [0, 1, 0] }, Dessous: { dir: [0, 0, -1], up: [0, -1, 0] },
  Avant: { dir: [0, -1, 0], up: [0, 0, 1] }, Arrière: { dir: [0, 1, 0], up: [0, 0, 1] },
  Droite: { dir: [1, 0, 0], up: [0, 0, 1] }, Gauche: { dir: [-1, 0, 0], up: [0, 0, 1] },
};
const ISO = new THREE.Vector3(1, -1.5, 1.1).normalize();

export const withCamera = (Base) => class extends Base {
  // ---------- Cube de vue (DOM en CSS 3D, faces cliquables) ----------
  initCube() {
    const box = $('viewcube');
    this.cubeRenderer = new CSS3DRenderer();
    this.cubeRenderer.setSize(96, 96);
    box.append(this.cubeRenderer.domElement);
    this.cubeScene = new THREE.Scene();
    this.cubeCam = new THREE.PerspectiveCamera(30, 1, 1, 1000);
    const r = 30;
    for (const [name, v] of Object.entries(VIEWS)) {
      const div = document.createElement('div');
      div.className = 'cubeface'; div.textContent = name;
      div.onclick = () => this.view(name);
      const o = new CSS3DObject(div);
      const n = new THREE.Vector3(...v.dir);
      o.position.copy(n.clone().multiplyScalar(r));
      o.up.set(...v.up);
      o.lookAt(n.clone().multiplyScalar(2 * r));
      this.cubeScene.add(o);
    }
    $('home').onclick = () => this.home();
    // Flèches autour du cube : amène à l'écran la face voisine (vue de face comprise).
    for (const [k, t, title] of [['up', '▲', 'Face du dessus'], ['down', '▼', 'Face du dessous'], ['left', '◀', 'Face de gauche'], ['right', '▶', 'Face de droite']]) {
      const b = document.createElement('button');
      b.className = `cubearrow ${k}`; b.textContent = t; b.title = title; b.onclick = () => this.roll(k);
      box.append(b);
    }
  }

  // Tourne la vue d'un quart de tour vers la face voisine (repère de l'écran).
  roll(k) {
    const q = this.camera.quaternion, d = this.camera.position.clone().sub(this.controls.target).normalize();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), right = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const snap = (v) => { const a = v.toArray().map(Math.abs), i = a.indexOf(Math.max(...a)); return a[i] > 0.97 ? new THREE.Vector3().setComponent(i, Math.sign(v.getComponent(i))) : v; };
    const [nd, nu] = { up: [up, d.clone().negate()], down: [up.clone().negate(), d], left: [right.clone().negate(), up], right: [right, up] }[k];
    this.orient(snap(nd), snap(nu), ...(this.aroundSelection() ?? this.framing()));
  }
  // Centre et distance qui cadrent la pièce (cube de vue, vue de départ) : sinon la cible reste
  // l'origine de la dernière esquisse et la pièce sort de l'écran.
  framing() {
    const objs = this.part ? [this.part] : this.content?.() ?? []; if (!objs.length) return []; // content : pièces de l'assemblage
    const box = new THREE.Box3(); objs.forEach((o) => box.expandByObject(o));
    const s = box.getBoundingSphere(new THREE.Sphere()), half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    return [s.center, (1.2 * Math.max(s.radius, 5)) / Math.sin(half) / Math.min(1, this.room)];
  }

  // Oriente la caméra (animation courte) : direction vers la caméra et haut d'écran.
  orient(dir, up, target = this.controls.target.clone(), dist = this.camera.position.distanceTo(this.controls.target)) {
    const d = dir.clone().normalize();
    // Vue exactement selon z : léger décalage pour garder OrbitControls (z en haut) stable.
    if (Math.abs(d.z) > 0.999) d.add(up.clone().multiplyScalar(-1e-3)).normalize();
    const p0 = this.camera.position.clone().sub(this.controls.target), t0 = this.controls.target.clone();
    const p1 = d.multiplyScalar(dist), start = performance.now();
    this.anim = () => {
      const s = Math.min(1, (performance.now() - start) / 250), e = s * s * (3 - 2 * s);
      this.controls.target.lerpVectors(t0, target, e);
      const p = p0.clone().lerp(p1, e).setLength(dist);
      this.camera.position.copy(this.controls.target).add(p);
      if (s >= 1) this.anim = null;
    };
  }
  view(name) { const v = VIEWS[name]; this.orient(new THREE.Vector3(...v.dir), new THREE.Vector3(...v.up), ...(this.aroundSelection() ?? this.framing())); }
  home() { this.orient(ISO.clone(), new THREE.Vector3(0, 0, 1), ...this.framing()); }
  // Vue de trois quarts sur un plan (après une esquisse, pour voir l'extrusion) : le dessin entier,
  // dans la partie de la vue que le dialogue (à droite) ne couvre pas ; le zoom ne change que s'il le faut.
  threeQuarter(frame, drawing, sk) {
    const d = ISO.clone().addScaledVector(frame.z, 0.8), b = new THREE.Box3(); // vue de départ, penchée vers la normale du plan
    d.z = Math.sign(d.z || 1) * Math.max(Math.abs(d.z), 0.5 * Math.hypot(d.x, d.y)); d.normalize(); // jamais rasante
    if (drawing) b.union(drawing);
    if (b.isEmpty()) { this.orient(d, new THREE.Vector3(0, 0, 1)); return; }
    if (this.part) { // première vue d'où le centre des profils n'est pas caché par la pièce (oreille derrière un moyeu)
      const P = [...(sk?.loops ?? []).flat(), ...(sk?.circles ?? [])], c = P.length ? frame.origin.clone().addScaledVector(frame.x, P.reduce((a, p) => a + p.x, 0) / P.length).addScaledVector(frame.y, P.reduce((a, p) => a + p.y, 0) / P.length) : b.getCenter(new THREE.Vector3()), dist = this.camera.position.distanceTo(this.controls.target), rc = new THREE.Raycaster();
      const seen = (v) => { rc.set(c.clone().addScaledVector(v, dist), v.clone().negate()); const h = rc.intersectObject(this.part, true)[0]; return !h || h.distance > dist - 0.5; };
      const alt = [d, d.clone().setY(-d.y), d.clone().setX(-d.x), d.clone().setX(-d.x).setY(-d.y)].map((v) => v.normalize()).find(seen);
      if (alt) d.copy(alt);
    }
    const s = b.expandByPoint(b.getCenter(new THREE.Vector3()).addScaledVector(frame.z, 15)).getBoundingSphere(new THREE.Sphere());
    this.orient(d, new THREE.Vector3(0, 0, 1), ...this.beside(s, d, true, this.camera.position.distanceTo(this.controls.target)));
  }
  // Cible et distance qui montrent une sphère vue selon d, à gauche du dialogue s'il y en a un.
  beside(s, d, dialog, min = 0) {
    const w = this.renderer.domElement.clientWidth, side = dialog && w > 640 && !this.inset ? 320 / w : 0, // setInset recentre déjà l'image
       t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const dist = Math.max(min, (1.2 * Math.max(s.radius, 5)) / Math.sin(Math.atan(t * Math.min(1, this.inset ? this.room : this.camera.aspect * (1 - side)))));
    const right = this.camera.up.clone().cross(d).normalize();
    return [s.center.clone().addScaledVector(right, side * dist * t * this.camera.aspect), dist];
  }
  lookAt(frame) { this.orient(frame.z.clone(), frame.y.clone(), frame.origin.clone()); }

  fit(objs) {
    const b = new THREE.Box3();
    for (const o of objs ?? [this.part]) if (o) b.expandByObject(o);
    if (b.isEmpty()) { b.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(60, 60, 60)); }
    const s = b.getBoundingSphere(new THREE.Sphere());
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const [target, dist] = this.beside(s, dir, !document.getElementById('dialog').hidden);
    this.anim = null;
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(dir, dist);
  }
};

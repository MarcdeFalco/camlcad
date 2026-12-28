// Vue 3D : scène three.js, pièce affichée, plans d'origine (choix du plan d'esquisse). Axe z
// vers le haut, en mm. Cadrage et cube de vue : view_camera.js ; centre de rotation : view_pivot.js ; styles et analyses : view_styles.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { withCamera } from './view_camera.js';
import { withStyles } from './view_styles.js';
import { withPivot } from './view_pivot.js';

export class Viewport extends withStyles(withPivot(withCamera(class {}))) {
  constructor(el) {
    super();
    this.el = el;
    const scene = (this.scene = new THREE.Scene());
    const camera = (this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 5000));
    camera.up.set(0, 0, 1);
    camera.position.set(80, -120, 90);
    const renderer = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })); renderer.localClippingEnabled = true; // plans de coupe : Coupe, esquisse, couches d'impression
    renderer.setPixelRatio(devicePixelRatio);
    el.prepend(renderer.domElement);
    this.controls = new OrbitControls(camera, renderer.domElement);
    // Molette : on approche de ce qui est sous le curseur. La cible passe d'abord à la profondeur
    // du point visé (l'image ne bouge pas) : l'approche ne s'arrête plus avant une pièce plus proche.
    renderer.domElement.addEventListener('wheel', (e) => this.aim(e), { capture: true, passive: true });
    scene.add(new THREE.HemisphereLight(0xffffff, 0x666677, 2.2));
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 1.6)); sun.position.set(1, -2, 3); scene.add(sun);
    this.grid = new THREE.GridHelper(200, 20, 0x8a8f99, 0xc9ccd2); this.grid.rotation.x = Math.PI / 2; scene.add(this.grid);
    this.axes = this.makeAxes(); scene.add(this.axes);
    this.material = new THREE.MeshStandardMaterial({ color: 0x8c9aa8, roughness: 0.5, metalness: 0.1, flatShading: true, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    this.hiMaterial = new THREE.MeshStandardMaterial({ color: 0x3d8bff, roughness: 0.5, flatShading: true, transparent: true, opacity: 0.75, depthTest: false });
    this.style = 0; // 0 ombré + arêtes, 1 ombré, 2 filaire
    this.part = null; this.edges = null; this.highlight = null; this.planes = null; this.fitted = false;
    new ResizeObserver(() => this.resize()).observe(el);
    // La page ne défile jamais (un défilement du code la décalait vers le haut).
    // (la racine ou le corps, défilés par CodeMirror malgré overflow:hidden).
    addEventListener('scroll', () => { for (const e of [document.documentElement, document.body]) if (e.scrollTop || e.scrollLeft) { e.scrollTop = 0; e.scrollLeft = 0; } }, true);
    this.initCube(); this.initPivot();
    for (const t of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown', 'input', 'click']) addEventListener(t, () => this.wake(), { capture: true, passive: true });
    renderer.setAnimationLoop(() => this.frame());
  }

  makeAxes() {
    const g = new THREE.Group();
    for (const [d, c] of [[[1, 0, 0], 0xd9534f], [[0, 1, 0], 0x5cb85c], [[0, 0, 1], 0x3d7bd9]]) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(...d).multiplyScalar(100)]);
      g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: c })));
    }
    return g;
  }

  resize() {
    const r = this.el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.wake(); this.renderer.setSize(r.width, r.height); this.camera.aspect = r.width / r.height; this.setInset(this.inset ?? 0);
  }
  // Bande de droite couverte par un dialogue (pixels) : l'image est recentrée dans ce qui reste.
  setInset(px) {
    const r = this.el.getBoundingClientRect(); this.inset = Math.min(px, r.width / 2);
    if (this.inset) this.camera.setViewOffset(r.width, r.height, this.inset / 2, 0, r.width, r.height); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }
  get room() { const r = this.el.getBoundingClientRect(); return (r.width - (this.inset ?? 0)) / r.height; }
  // Ces objets tiennent-ils à l'écran, hors du dialogue ?
  sees(objs) {
    const b = new THREE.Box3(), w = 1 - (2 * (this.inset ?? 0)) / this.el.getBoundingClientRect().width; for (const o of objs) if (o.isVector3) b.expandByPoint(o); else b.expandByObject(o);
    this.camera.updateMatrixWorld();
    return [0, 1, 2, 3, 4, 5, 6, 7].every((k) => { const p = new THREE.Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).project(this.camera); return Math.abs(p.y) < 1 && p.x > -1 && p.x < w; });
  }

  // La vue n'est redessinée en continu que s'il se passe quelque chose : [wake] (un geste, un résultat
  // du calcul) pour une demi-seconde, caméra ou taille qui change ; sinon quatre images par seconde.
  wake() { this.awake = performance.now() + 500; }
  frame() {
    if (this.anim) this.anim();
    this.controls.update(); this.camera.updateMatrixWorld();
    const t = performance.now(), key = [...this.camera.matrixWorld.elements, ...this.camera.projectionMatrix.elements, this.renderer.domElement.width, this.renderer.domElement.height].join();
    if (!this.anim && key === this.drawn && t > (this.awake ?? 0) && t < (this.last ?? 0) + 250) return;
    this.drawn = key; this.last = t;
    this.renderer.render(this.scene, this.camera);
    // Cube de vue : même orientation que la caméra principale.
    const d = this.camera.position.clone().sub(this.controls.target).normalize();
    this.cubeCam.position.copy(d.multiplyScalar(150));
    this.cubeCam.up.copy(this.camera.up);
    this.cubeCam.lookAt(0, 0, 0);
    this.cubeRenderer.render(this.cubeScene, this.cubeCam);
  }

  aim(e) {
    this.controls.zoomToCursor = e.deltaY < 0; // en reculant, autour du centre : la pièce revient dans la vue
    if (this.flat?.()) return; // esquisse : la cible reste dans son plan
    const hit = this.ray(e).intersectObjects(this.part ? [this.part] : this.content?.() ?? [], false)[0]; if (!hit) return;
    const dir = this.controls.target.clone().sub(this.camera.position).normalize(), depth = hit.point.clone().sub(this.camera.position).dot(dir);
    if (depth > 1) this.controls.target.copy(this.camera.position).addScaledVector(dir, depth);
  }

  // La pièce (ou `o`) tient-elle entière à l'écran ? (vrai s'il n'y en a pas, ou vide)
  partVisible(o = this.part) {
    if (!o) return true;
    this.camera.updateMatrixWorld(); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o);
    return b.isEmpty() || [0, 1, 2, 3, 4, 5, 6, 7].every((i) => {
      const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(this.camera);
      return Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z <= 1;
    });
  }

  setMode(mode) {
    this.controls.mouseButtons.LEFT = mode === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  }
  // Capture d'image (Black Book ch. 1, Capture Image) : la vue telle qu'affichée, en PNG.
  capture() { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }

  // ---------- Pièce affichée ----------
  // Arêtes vives ; très nombreuses (filet), elles noirciraient la pièce : presque effacées.
  static edges(g) {
    const e = new THREE.EdgesGeometry(g, 25), dense = e.attributes.position.count > 16000, l = new THREE.LineSegments(e, new THREE.LineBasicMaterial({ color: 0x1c2733, transparent: dense, opacity: dense ? 0.12 : 1 }));
    l.userData.opacity = dense ? 0.12 : 0.8; return l;
  }
  static geometry(m) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.vertices, 3));
    g.setIndex(new THREE.BufferAttribute(m.triangles, 1));
    return g.toNonIndexed();
  }
  // Coupe : plan de découpe de la pièce (null : aucune) ; l'intérieur coupé est rendu en rouge.
  setClip(plane) {
    this.clip = plane;
    const planes = plane ? [plane] : [];
    this.material.clippingPlanes = planes; this.material.needsUpdate = true;
    if (this.edges) this.edges.material.clippingPlanes = planes;
    if (this.inside) { this.scene.remove(this.inside); this.inside = null; }
    if (plane && this.part) {
      this.inside = new THREE.Mesh(this.part.geometry, new THREE.MeshBasicMaterial({ color: 0xd0453a, side: THREE.BackSide, clippingPlanes: planes }));
      this.scene.add(this.inside);
    }
  }
  setPart(m) {
    const whole = this.partVisible(); // vue rapprochée exprès par l'utilisateur : on n'y touche pas
    this.clearPart();
    if (!m) return;
    const g = Viewport.geometry(m);
    this.part = new THREE.Mesh(g, this.material);
    this.edges = Viewport.edges(g);
    this.scene.add(this.part, this.edges);
    this.part.visible = !this.partHidden;
    this.applyStyle();
    if (this.zebra || this.draftOn) { g.computeVertexNormals(); this.part.material = this.zebra ? this.zebraMat : this.draftMat; }
    if (this.clip) this.setClip(this.clip);
    if (!this.fitted || (whole && !this.partVisible())) { this.fit(); this.fitted = true; } // la pièce qui grandit reste à l'écran
  }
  // Corps masqué (œil du navigateur) : reste masqué d'une évaluation à l'autre.
  togglePart() { this.partHidden = !this.partHidden; if (this.part) { this.part.visible = !this.partHidden; this.applyStyle(); } }
  clearPart() {
    if (this.inside) { this.scene.remove(this.inside); this.inside = null; }
    for (const o of [this.part, this.edges]) if (o) { this.scene.remove(o); o.geometry.dispose(); }
    this.part = this.edges = null;
  }
  setHighlight(m) {
    if (this.highlight) { this.scene.remove(this.highlight); this.highlight.geometry.dispose(); this.highlight = null; }
    this.material.opacity = m ? 0.35 : (this.appearance?.opacity ?? 1);
    if (!m) return;
    this.highlight = new THREE.Mesh(Viewport.geometry(m), this.hiMaterial);
    this.highlight.renderOrder = 1;
    this.scene.add(this.highlight);
  }

  // Face plane choisie, surlignée (positions de triangles à plat).
  faceOverlay(pos) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x3d8bff, transparent: true, opacity: 0.55, depthTest: false, side: THREE.DoubleSide }));
    m.renderOrder = 2; this.scene.add(m);
    return m;
  }

  // Rayon sous la souris.
  ray(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return rc;
  }

  // ---------- Plans d'origine (choix du plan d'esquisse) ----------
  showPlanes(planes) {
    this.hidePlanes();
    this.planes = new THREE.Group();
    const colors = { XY: 0x3d7bd9, XZ: 0x5cb85c, YZ: 0xd9534f };
    for (const [name, p] of Object.entries(planes)) {
      const f = p.frame, m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40),
        new THREE.MeshBasicMaterial({ color: colors[name] ?? 0xe0a030, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
      m.matrixAutoUpdate = false;
      m.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin.clone().addScaledVector(f.x.clone().add(f.y), 20));
      m.userData.plane = name; m.userData.face = p.face;
      this.planes.add(m);
    }
    this.scene.add(this.planes);
  }
  hidePlanes() { if (this.planes) { this.scene.remove(this.planes); this.planes = null; } }
  pickPlane(e) {
    if (!this.planes) return null;
    this.planes.updateMatrixWorld(true);
    // Plans qui se recouvrent à l'écran : celui dont on vise le plus le milieu (on vise le centre
    // du carré du plan voulu, pas le bord d'un autre qui passe devant).
    // Un plan caché derrière la pièce ne se prend pas : on vise la face qui est devant. Si le
    // plan visé est confondu avec elle (dessous d'une pièce posée sur XY), c'est la face, qu'on voit.
    // Le plan d'une face déjà utilisée ne passe pas devant la face visée (petite pièce posée dessous).
    const r = this.ray(e), front = (this.part && r.intersectObject(this.part)[0]?.distance) ?? Infinity;
    const hits = r.intersectObjects(this.planes.children).filter((h) => h.distance <= front + 0.01 && !(h.object.userData.face && front < Infinity));
    const inner = (h) => { const u = h.uv ?? { x: 0.5, y: 0.5 }; return Math.min(u.x, 1 - u.x, u.y, 1 - u.y); };
    hits.sort((a, b) => inner(b) - inner(a));
    return hits.length && hits[0].distance < front - 0.01 ? hits[0].object.userData.plane : null;
  }
  hoverPlane(name) {
    if (!this.planes) return;
    for (const m of this.planes.children) m.material.opacity = m.userData.plane === name ? 0.55 : 0.25;
  }
}

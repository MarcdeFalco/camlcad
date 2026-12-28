// Centre de rotation de la vue : la vue tourne autour de ce qui est sélectionné, sinon du centre de
// la pièce, sinon (zoom sur un détail) du point visé. Rien à régler avant, et l'image ne saute pas :
// le pivot reste au même endroit de l'écran, où un repère le montre. Complète Viewport (viewport.js).
import * as THREE from 'three';

const ROTATE = [0, 3, 6]; // états d'OrbitControls : souris, un doigt, deux doigts avec zoom

export const withPivot = (Base) => class extends Base {
  // OrbitControls tourne autour de sa cible, toujours au milieu de l'écran. Chaque rotation est donc
  // suivie de la translation de la caméra et de la cible qui rend le pivot immobile.
  initPivot() {
    const { controls: c, camera } = this, canvas = this.renderer.domElement, update = c.update.bind(c);
    this.pivotMark = Object.assign(document.createElement('div'), { id: 'pivot', hidden: true });
    this.el.append(this.pivotMark);
    let from = null; // où le geste a commencé
    canvas.addEventListener('pointerdown', (e) => { from = { clientX: e.clientX, clientY: e.clientY }; }, true);
    c.addEventListener('start', () => { this.pivot = null; if (ROTATE.includes(c.state)) this.anim = null; }); // la main reprend la vue
    c.addEventListener('end', () => { this.pivot = null; this.pivotMark.hidden = true; });
    c.update = (...a) => {
      if (!ROTATE.includes(c.state)) return update(...a);
      camera.lookAt(c.target); camera.updateMatrixWorld();
      const q = camera.quaternion.clone(), target = c.target.clone(), pivot = this.pivot ?? this.findPivot(from), at = pivot.clone().project(camera);
      const r = update(...a), turn = camera.quaternion.clone().multiply(q.invert());
      if (Math.abs(turn.w) > 1 - 1e-12) return r; // simple clic : ni pivot ni repère
      const shift = target.sub(pivot).applyQuaternion(turn).add(pivot).sub(c.target);
      camera.position.add(shift);
      // Cible à la profondeur du pivot : panoramique et molette suivent ce qu'on regarde.
      const dir = camera.getWorldDirection(new THREE.Vector3()), depth = pivot.clone().sub(camera.position).dot(dir);
      if (depth > 1) c.target.copy(camera.position).addScaledVector(dir, depth); else c.target.add(shift);
      camera.updateMatrixWorld();
      if (!this.pivot) { this.pivot = pivot; this.showPivot(at); }
      return r;
    };
  }
  showPivot(at) {
    const s = this.pivotMark.style; this.pivotMark.hidden = at.z > 1;
    s.left = `${((at.x + 1) / 2) * 100}%`; s.top = `${((1 - at.y) / 2) * 100}%`;
  }

  // Sphère autour d'objets, ou null.
  static sphere(objs) {
    const b = new THREE.Box3(); for (const o of objs ?? []) if (o) b.expandByObject(o);
    return b.isEmpty() ? null : b.getBoundingSphere(new THREE.Sphere());
  }
  // focus() (main.js) : { sel, whole }, objets sélectionnés et objets affichés.
  spheres() { const f = this.focus?.() ?? { whole: [this.part] }, S = this.constructor.sphere; return { sel: S(f.sel), whole: S(f.whole), objs: (f.whole ?? []).filter(Boolean) }; }

  findPivot(from) {
    const { sel, whole, objs } = this.spheres(), good = [sel, whole].find((s) => s && this.inSight(s));
    if (good) return good.center.clone();
    // Vue rapprochée, centre hors de l'écran ou loin derrière : le point sous la souris, ou au milieu de la vue.
    const r = this.renderer.domElement.getBoundingClientRect(), mid = { clientX: r.left + (r.width - (this.inset ?? 0)) / 2, clientY: r.top + r.height / 2 };
    for (const p of [from, mid]) { const h = p && this.ray(p).intersectObjects(objs.filter((o) => o.isMesh), false)[0]; if (h) return h.point.clone(); }
    return (whole ?? sel)?.center.clone() ?? this.controls.target.clone();
  }
  // Centre à l'écran, hors du dialogue, et objet qui ne déborde pas de plus du double de la vue.
  inSight(s) {
    const p = s.center.clone().project(this.camera), w = 1 - (2 * (this.inset ?? 0)) / this.renderer.domElement.clientWidth;
    const depth = s.center.clone().sub(this.camera.position).dot(this.camera.getWorldDirection(new THREE.Vector3()));
    return depth > 0 && Math.abs(p.y) < 1 && p.x > -1 && p.x < w && s.radius < 2 * depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
  }

  // Cube de vue pendant un zoom sur la sélection : on la garde au centre, à la même distance.
  aroundSelection() {
    const { sel, objs } = this.spheres(); this.camera.updateMatrixWorld();
    if (!sel || this.sees(objs) || !this.inSight(sel)) return null;
    return [sel.center.clone(), sel.center.distanceTo(this.camera.position)];
  }
  // Amène la sélection (ou la pièce) au centre et à la taille de la vue, sans tourner.
  center() {
    const { sel, whole } = this.spheres(), s = sel ?? whole; if (!s) { this.fit(); return; }
    const d = this.camera.position.clone().sub(this.controls.target).normalize();
    this.orient(d, this.camera.up.clone(), ...this.beside(s, d, !document.getElementById('dialog').hidden));
  }
};

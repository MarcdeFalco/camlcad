// Poignée de distance dans la vue (le « manipulateur » flèche d'un modeleur) : une flèche
// le long d'un axe, que l'on tire à la souris ; onChange(distance) à chaque mouvement.
import * as THREE from 'three';

export function distanceHandle(vp, { origin, dir, value, onChange, onType, onClick, drawing }) {
  const d = dir.clone().normalize(), group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1, 12), new THREE.MeshBasicMaterial({ color: 0x1f6feb, depthTest: false, transparent: true }));
  const head = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4, 16), new THREE.MeshBasicMaterial({ color: 0x1f6feb, depthTest: false, transparent: true }));
  shaft.renderOrder = head.renderOrder = 7; group.add(shaft, head);
  vp.scene.add(group);
  let v = value, drag = null;
  const place = () => {
    const L = Math.max(Math.abs(v), 0.01), s = Math.sign(v) || 1;
    group.position.copy(origin); group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().multiplyScalar(s));
    shaft.scale.set(1, L, 1); shaft.position.set(0, L / 2, 0); head.position.set(0, L + 2, 0);
  };
  // Paramètre sur l'axe du point le plus proche du rayon de la souris.
  const along = (e) => {
    const r = vp.ray(e).ray, w0 = r.origin.clone().sub(origin), b = r.direction.dot(d), den = 1 - b * b;
    if (den < 1e-6) return null;
    return (w0.dot(d) - b * w0.dot(r.direction)) / den;
  };
  const canvas = vp.renderer.domElement;
  const down = (e) => {
    if (e.button !== 0) return;
    group.updateMatrixWorld(true);
    if (!vp.ray(e).intersectObject(group, true).length) return;
    e.stopImmediatePropagation(); e.preventDefault();
    drag = { t0: along(e), v0: v, x: e.clientX, y: e.clientY, moved: false }; vp.controls.enabled = false; canvas.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    if (!drag || !(drag.moved ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4)) return; // un clic qui tremble n'est pas un tirage
    const t = along(e); if (t == null || drag.t0 == null) return;
    v = Math.round((drag.v0 + (t - drag.t0)) * 2) / 2; place(); onChange(v); if (field) field.value = String(v);
  };
  const up = (e) => { if (drag) { const click = !drag.moved; drag = null; vp.controls.enabled = true; if (click) onClick?.(e); } }; // simple clic : pour ce qui est sous la flèche
  canvas.addEventListener('pointerdown', down, true); canvas.addEventListener('pointermove', move, true); addEventListener('pointerup', up, true);
  place();
  // Champ flottant près de la pointe (comme dans un modeleur) : la distance s'y tape ; il suit la vue.
  let field = null, raf = 0;
  if (onType) {
    field = Object.assign(document.createElement('input'), { id: 'gizmo-field', type: 'number', step: 'any', value: String(v), title: 'Distance (négative : de l’autre côté ; Entrée pour valider le dialogue)' });
    field.oninput = () => { const x = Number(field.value); if (field.value !== '' && Number.isFinite(x)) onType(x); };
    field.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') document.querySelector('#dialog button.primary')?.click(); if (e.key === 'Escape') document.querySelector('#dialog .dfoot button:not(.primary)')?.click(); };
    canvas.parentElement.append(field);
    // On tape la distance tout de suite ; repris après coup si un dialogue ouvert ensuite a pris le clavier.
    const grab = () => { if (document.activeElement !== field) { field.focus(); field.select(); } };
    grab(); setTimeout(grab);
    // À gauche de la pointe (le dialogue est à droite), et à côté du dessin plutôt que dessus :
    // ses régions se cliquent. Toujours entier dans la vue.
    const W = 72, H = 24, GAP = 12, corner = new THREE.Vector3();
    const follow = () => {
      group.updateMatrixWorld(true);
      const r = canvas.getBoundingClientRect(), pr = canvas.parentElement.getBoundingClientRect(), px = (q) => [r.left - pr.left + ((q.x + 1) / 2) * r.width, r.top - pr.top + ((1 - q.y) / 2) * r.height];
      const tip = px(head.getWorldPosition(new THREE.Vector3()).project(vp.camera));
      let left = tip[0] - W - 2 * GAP, top = tip[1] - H / 2;
      if (drawing && !drawing.isEmpty()) {
        let x0 = Infinity, y0 = Infinity, y1 = -Infinity;
        for (let i = 0; i < 8; i++) { const [x, y] = px(corner.set(i & 1 ? drawing.max.x : drawing.min.x, i & 2 ? drawing.max.y : drawing.min.y, i & 4 ? drawing.max.z : drawing.min.z).project(vp.camera)); x0 = Math.min(x0, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        left = Math.min(left, x0 - W - GAP);
        if (left < GAP) top = y0 - H - GAP > 0 ? y0 - H - GAP : y1 + GAP; // pas de place à gauche : au-dessus, sinon au-dessous
      }
      field.style.left = `${Math.max(GAP, Math.min(left, r.width - W - GAP))}px`; field.style.top = `${Math.max(GAP, Math.min(top, r.height - H - GAP))}px`;
      raf = requestAnimationFrame(follow);
    };
    follow();
  }
  return {
    set(x) { v = x; place(); if (field && document.activeElement !== field) field.value = String(x); },
    focus() { field?.focus(); field?.select(); }, // après un clic dans la vue (choix d'une région), la frappe va encore au champ
    // Position de la pointe à l'écran (aide aux scénarios et à l'aide contextuelle).
    tip() { group.updateMatrixWorld(true); return head.getWorldPosition(new THREE.Vector3()); },
    dispose() {
      cancelAnimationFrame(raf); field?.remove();
      canvas.removeEventListener('pointerdown', down, true); canvas.removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true);
      vp.scene.remove(group); group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); vp.controls.enabled = true;
    },
  };
}

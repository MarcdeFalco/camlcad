// Pièce tirée à la souris dans l'assemblage : une pièce mobile entraîne le mécanisme (le worker
// résout), une pièce libre glisse dans le plan de l'écran et garde sa place dans le code (~at).
// Ailleurs (pièce fixe, vide), la souris tourne la vue comme d'habitude.
import * as THREE from 'three';
import { applyChanges, setArg, seated } from './assembly_code.js';
import { atCode } from './components.js';

// ctx : mech, viewport, comps, code(), write(code), pull(message), busy() (dialogue de liaison ouvert)
export function mechDrag(ctx) {
  const { mech, viewport: vp } = ctx, canvas = vp.renderer.domElement; let g = null;
  const plane = (e) => { const t = new THREE.Vector3(); return vp.ray(e).ray.intersectPlane(g.plane, t) ? t : null; };
  // Normale à l'écran ; vue de face d'un axe (à 2° près) : cet axe, la pièce glisse alors à cote ronde.
  const facing = () => { const n = vp.camera.getWorldDirection(new THREE.Vector3()), k = [0, 1, 2].find((i) => Math.abs(n.getComponent(i)) > 0.9994); return k == null ? n : new THREE.Vector3().setComponent(k, 1); };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !mech.active || ctx.busy() || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const hit = vp.ray(e).intersectObjects(mech.state.meshes, false)[0]; if (!hit) return;
    const i = hit.object.userData.part, p = mech.state.parts[i], free = !mech.grounded(i);
    if (p.driver == null && !free) return;
    const root = free && [...mech.cluster(i)].find((k) => mech.state.parts[k].root);
    g = { i, x: e.clientX, y: e.clientY, on: false, pull: p.driver != null, root, point: hit.object.worldToLocal(hit.point.clone()), start: hit.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(facing(), hit.point) };
    vp.controls.enabled = false; canvas.setPointerCapture?.(e.pointerId);
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!g) { if (mech.active && !ctx.busy() && !e.buttons) { const h = vp.ray(e).intersectObjects(mech.state.meshes, false)[0], i = h?.object.userData.part; canvas.style.cursor = h && (mech.state.parts[i].driver != null || !mech.grounded(i)) ? 'grab' : ''; } return; }
    if (!g.on && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 5) return;
    if (!g.on) { g.on = true; mech.stop(); canvas.style.cursor = 'grabbing'; }
    if (g.pull) { const r = vp.ray(e).ray, m = { part: mech.state.parts[g.i].name, point: g.point.toArray(), origin: r.origin.toArray(), dir: r.direction.toArray() }; mech.drivers = new Map(); mech.post(() => ctx.pull(m)); }
    else { const t = plane(e); if (t) { g.d = new THREE.Matrix4().makeTranslation(t.sub(g.start)); mech.shiftParts(new Map([...mech.cluster(g.i)].map((k) => [k, g.d]))); } }
  });
  const end = () => {
    if (!g) return; const { on, pull, root, d } = g; g = null;
    vp.controls.enabled = true; canvas.style.cursor = '';
    if (!on) return;
    if (pull) { mech.send(new Map(), true); return; }
    const def = d && ctx.comps.byName(mech.state.parts[root].name); if (!def) { mech.shiftParts(null); return; }
    const m = mech.state.base[root].clone().premultiply(d); for (const k of [12, 13, 14]) m.elements[k] = Math.round(m.elements[k] * 10) / 10;
    // Tenues par une liaison « en place », les autres pièces du groupe gardent leur place par rapport à celle-ci.
    const drawn = (k) => new THREE.Matrix4().fromArray(mech.state.parts[k].at), move = m.clone().multiply(drawn(root).invert()), seats = seated(ctx.code());
    const rest = [...mech.cluster(root)].filter((k) => k !== root).map((k) => ({ k, def: ctx.comps.byName(mech.state.parts[k].name) })).filter((x) => x.def && seats.has(x.def.id));
    ctx.write(applyChanges(ctx.code(), [setArg(def, def.atArg, 'at', atCode(m)), ...rest.map((x) => setArg(x.def, x.def.atArg, 'at', atCode(move.clone().multiply(drawn(x.k)))))]));
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
}

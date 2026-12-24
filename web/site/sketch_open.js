// Ouvrir une esquisse : choix du plan ou de la face, plan qu'on vient de créer, réouverture
// d'une esquisse du code.
import { frameCode } from './sketch.js';
import { faceLoops, modelPoints, faceSketch, faceCorners } from './planes.js'; import { section as planeSection, sectionLoops, sectionCorners } from './rib_plane.js';
import { prepareEdit, sameCode, descOf } from './sketch_parse.js';

const $ = (id) => document.getElementById(id);

// ctx : mesh(), journal(), selected(), face() (choisie), code() ; le reste : services de l'éditeur.
export function initSketchOpen(ctx) {
  const { showFace, selectFeature, sketch, vp, worker, dialogs, notify, allPlanes, insertPlane, here } = ctx;
  let picking = false, extrudePick = false;
  function startSketch(frame, code, data, editing, loops) { dialogs.close(true); showFace(null); if (ctx.selected() != null) selectFeature(null, false); sketch.modelPts = modelPoints(ctx.mesh(), frame); sketch.mesh = ctx.mesh(); sketch.modelPts.snaps?.unshift(...sectionCorners(planeSection(vp.part, frame))); sketch.cutLoops = loops ? null : sectionLoops(vp.part, frame); sketch.faceCorners = faceCorners(ctx.journal(), code, allPlanes(), frame); sketch.start(frame, code, data, editing, loops); }
  // « Modifier l'esquisse » : relue du code, vérifiée (le solveur doit réécrire exactement le même texte).
  let verify = null; // réouverture vérifiée
  function editSketch(name, reuse = false) {
    if (sketch.active) return;
    const r = prepareEdit(ctx.code(), name, allPlanes(), ctx.journal()?.params ?? []);
    if (typeof r === 'string') { notify(r, true); return; }
    verify = { ...r, reuse }; worker.postMessage({ kind: 'sketch', id: 0, sketch: descOf(r.data), overrides: [] });
  }
  function openVerified(v, m) {
    if (!m.ok || !sameCode(m.code, v.text)) { notify(`Esquisse « ${v.name} » modifiée à la main : modifiez-la dans le code.`, true); return; }
    stopPicking(); startSketch(v.frame, v.planeCode, v.data, { name: v.name, reuse: v.reuse });
    // Extruder une esquisse existante : dès qu'elle est résolue, le dialogue d'extrusion (régions).
    // Régions comme dans le code : pas de nouvelle découpe, qui les renuméroterait.
    if (v.reuse) { sketch.split = true; let n = 0; const go = () => (sketch.code ? sketch.finish(v.reuse) : ++n < 100 && setTimeout(go, 50)); go(); }
  }
  // Esquisse sur une face : plan « Face.on feature "nom" » qui suit les paramètres, sinon repère littéral.
  const onFace = (f) => { const s = faceSketch(here(), f); startSketch(s.frame, s.code, null, null, faceLoops(ctx.mesh(), { ...f, frame: s.frame })); };
  // Plan de construction qui vient d'être créé : montré, et pris par la commande Esquisse.
  let fresh = null;
  const newPlane = (code) => { const k = insertPlane(code); setTimeout(() => { const p = k && allPlanes()[k]; if (p && !sketch.active) { fresh = k; if (picking) startPicking(extrudePick); else vp.showPlanes({ [k]: p }); } }); }; // après la fermeture du dialogue (S déjà tapé : l'esquisse s'ouvre)
  const newFrame = (f) => newPlane(`(* construction *) ${frameCode(f)}`);
  function startPicking(extrude = false) {
    if (sketch.active) return;
    if (ctx.face()) { onFace(ctx.face()); return; }
    const fp = fresh && !extrude && allPlanes()[fresh]; fresh = null;
    if (fp) { stopPicking(); startSketch(fp.frame, fp.code); return; } // plan qu'on vient de créer : l'esquisse s'y pose
    const empty = !ctx.mesh() || !ctx.mesh().triangles.length;
    picking = true; extrudePick = extrude && !empty; vp.showPlanes(allPlanes());
    if (empty) { vp.planes.updateMatrixWorld(true); vp.fit([vp.planes]); } // document vide : les trois plans entiers à l'écran
    else if (vp.partVisible() && !vp.partVisible(vp.planes)) vp.fit([vp.part, vp.planes]); // les plans à choisir se voient aussi, sauf vue rapprochée exprès
    hint(extrudePick ? 'Cliquez la face plane à extruder, une esquisse du navigateur, ou un plan pour y esquisser le profil (Échap pour annuler).' : `Choisissez un plan d’origine : XY à plat, XZ de face, YZ de côté${empty ? '' : ' ou une face plane de la pièce'}${extrude ? ' pour esquisser le profil à extruder' : ''} (Échap pour annuler).`);
  }
  function stopPicking() { fresh = null; picking = extrudePick = false; vp.hidePlanes(); hint(null); }
  function hint(t) { $('hint').hidden = !t; $('hint').textContent = t ?? ''; }
  return {
    startSketch, editSketch, onFace, newPlane, newFrame, hint, pick: startPicking, stop: stopPicking,
    get picking() { return picking; }, get extrude() { return extrudePick; }, get fresh() { return fresh; },
    // Réponse du solveur à une réouverture ; faux si elle n'est pas pour nous.
    onSolved(m) { if (m.id !== 0 || !verify) return false; const v = verify; verify = null; openVerified(v, m); return true; },
  };
}

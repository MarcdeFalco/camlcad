// Éditeur camlcad : code (CodeMirror) ↔ worker OCaml ↔ vue 3D (three.js).
// Disposition d'un modeleur paramétrique : barre d'outils à onglets, navigateur
// à gauche, vue au centre (cube de vue, barre de navigation), dialogues à
// droite, frise en bas, code repliable. Le code reste la seule source de vérité.
import { EditorView, basicSetup } from 'codemirror'; import * as THREE from 'three';
import { undo, redo } from '@codemirror/commands'; import { StreamLanguage } from '@codemirror/language'; import { oCaml } from '@codemirror/legacy-modes/mode/mllike';
import { setDiagnostics } from '@codemirror/lint';
import { StateEffect, StateField, Compartment } from '@codemirror/state';
import { Decoration } from '@codemirror/view';
import * as paths from './dialogs_paths.js';
import { SketchEditor, toggleConstruction, planarFace, frameCode } from './sketch.js'; import { startsDim } from './sketch_input.js';
import { faceLoops, modelPoints, faceSketch, faceCorners } from './planes.js'; import { section as planeSection, sectionLoops, sectionCorners } from './rib_plane.js'; import { useParams } from './dim_input.js';
import { FaceCommands } from './face_commands.js';
import { groupMenus, shortcutsHelp, foldablePalette } from './toolbar.js';
import { markingMenu } from './marking.js';
import { initFiles, saveBlob } from './files.js'; import { initDocuments } from './documents.js'; import { openParams as paramsDialog } from './params.js'; import { showSketch, hideSketch, refreshSketches } from './sketch_overlay.js'; import { importStl, missingFile, sendImports } from './imports.js'; import { drawingSolid } from './dialogs_drawing.js'; import { importDrawing } from './sketch_import.js'; import { sketchUndo, sketchRedo, savedSketch } from './sketch_history.js'; import { appearanceDialog, applyLook } from './appearance.js'; import { thicknessDialog } from './thickness.js'; import { faceJumps } from './face_watch.js';
import { initAssembly } from './assembly.js'; import { cycleImages } from './exploded.js'; import { Timeline, replaceCode, clearKept, notify } from './timeline.js';
import { Viewport } from './viewport.js'; import { showStatus } from './status.js'; import { apiHelp, explain } from './api.js'; import { codePanel } from './code_panel.js';
import { Dialogs } from './dialogs.js'; import { gear } from './dialogs_gear.js';
import { loftProfiles } from './dialogs_loft.js'; import { springDialog } from './dialogs_spring.js'; import { shellDialog } from './dialogs_shell.js'; import { offsetPlane, anglePlane } from './dialogs_planes.js'; import { tangentPlane, pathPlane } from './dialogs_planes_on.js';
import { codeEdits, locRangeIn, step } from './code_edit.js';
import { Bodies } from './bodies.js';
import { Inspect } from './inspect.js'; import { Measure } from './measure.js'; import { Section } from './section.js';
import { Print3D } from './print.js'; import { Exporter } from './export.js'; import { DrawingWorkspace } from './drawing_ws.js';
import { prepareEdit, sameCode, sketchOf, findSketch, descOf } from './sketch_parse.js';
import * as feats from './dialogs_features.js'; import { pattern } from './dialogs_pattern.js'; import { mirror } from './dialogs_mirror.js';

const $ = (id) => document.getElementById(id);
// ---------- Worker ----------
// Par un blob : le worker hérite ainsi de la Content-Security-Policy de la page (un modèle ouvert ne parle pas au réseau).
const worker = new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL('worker.js', location.href).href)};`], { type: 'text/javascript' })), { type: 'module' });
let ready = false, nextId = 1, pending = null, inflight = false;
let overrides = new Map(); // nom -> valeur (essais de paramètres non écrits)
let journal = null, lastMesh = null, selected = null, rollbackAt = null, lastStatus = '';
let sentCode = null, evaluatedCode = null; // code du dernier « eval » envoyé / dont le journal est affiché

function send(msg) {
  if (!ready) return;
  if (inflight) { pending = msg; return; }
  inflight = true;
  sentCode = msg.kind === 'eval' ? msg.code : null;
  worker.postMessage({ ...msg, id: nextId++, overrides: [...overrides] });
}
// Réécriture du code par le worker : seulement sur le code dont le journal est affiché.
const edits = new Map(), settled = async () => { for (let t = 0; inflight || pending || view.state.doc.toString() !== evaluatedCode; t += 50) { if (t > 20000) return false; await new Promise((r) => setTimeout(r, 50)); } return true; }; // code affiché évalué
async function edit(msg) { // pendant une évaluation : on l'attend (geste enchaîné), si la feature visée n'a pas changé
  const was = journal?.features[msg.fid]?.name;
  if (!await settled()) throw new Error('Code en cours d\'évaluation : réessayez dans un instant.');
  if (msg.fid != null && journal?.features[msg.fid]?.name !== was) throw new Error('La pièce a changé entre-temps : refaites l\'action.');
  const code = view.state.doc.toString(), id = nextId++;
  return new Promise((resolve) => { edits.set(id, resolve); worker.postMessage({ ...msg, kind: 'edit', id, code, overrides: [] }); });
}
function evalCode() { send({ kind: 'eval', code: view.state.doc.toString() }); }
function evalParams() { send({ kind: 'params' }); }
const featureMesh = (fid, id) => worker.postMessage({ kind: 'feature', id, fid, overrides: [] });

const t0 = performance.now();
const docName = () => docs.name();
worker.onmessage = async ({ data: m }) => { vp.wake();
  if (m.kind === 'ready') {
    await sendImports(worker); ready = true; const ss = savedSketch(view.state.doc.toString()); // esquisse en cours avant un rechargement
    if (ss) { const v = (a) => new THREE.Vector3(...a); startSketch({ origin: v(ss.plane.origin), x: v(ss.plane.x), y: v(ss.plane.y), z: v(ss.plane.z) }, ss.planeCode, ss.data, ss.editing); notify('Esquisse en cours reprise après le rechargement.'); }
    $('status').textContent = `prêt en ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    evalCode();
    return;
  }
  if (m.kind === 'feature') {
    if (m.id === -1) bodies.onMesh(m);
    else if (m.fid === selected) vp.setHighlight(m);
    return;
  }
  if (m.kind === 'sketch') { if (m.id === 0 && waiter) { const w = waiter; waiter = null; w(m); } else if (m.id === 0 && verify) { const v = verify; verify = null; openVerified(v, m); } else sketch.onSolved(m); return; }
  if (m.kind === 'edit') { edits.get(m.id)?.(m); edits.delete(m.id); return; }
  if (exporter.onMessage(m)) return;
  if (m.kind === 'pick') { const k = waitPick; waitPick = null; if (sketch.active) return; if (m.fid >= 0) selectFeature(m.fid, true); if (typeof k === 'string') COMMANDS[k](); return; }
  if (asm.onMessage(m)) return;
  inflight = false;
  const fromEval = sentCode != null;
  if (fromEval) evaluatedCode = sentCode;
  onResult(m);
  if (fromEval && afterEval && !pending) { const f = afterEval; afterEval = null; if (m.ok && $('dialog').hidden && !sketch.active) f(); }
  if (pending) { const p = pending; pending = null; send(p); }
};

// ---------- Code ----------
const setFeatLine = StateEffect.define();
const featLine = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(setFeatLine)) {
      deco = e.value == null ? Decoration.none
        : Decoration.set([Decoration.line({ class: 'cm-feat-line' }).range(tr.state.doc.line(e.value).from)]);
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});
let debounce = null; const core = new Compartment(); // basicSetup : retiré puis remis pour vider l'historique au premier document
const view = new EditorView({
  parent: $('code'),
  extensions: [
    core.of(basicSetup), StreamLanguage.define(oCaml), featLine, apiHelp,
    EditorView.updateListener.of((u) => {
      if (u.docChanged) { panel.update(); clearTimeout(debounce); debounce = setTimeout(evalCode, 250); }
      if (u.selectionSet && !u.docChanged && journal && u.view.hasFocus) {
        const line = u.state.doc.lineAt(u.state.selection.main.head).number;
        const f = featureAtLine(line);
        if (f && f.id !== selected) selectFeature(f.id, false);
      }
    }),
  ],
});
const locRange = (loc) => locRangeIn(view, loc);
function featureAtLine(line) {
  let best = null;
  for (const f of journal.features) if (f.loc && f.loc.line <= line) best = f;
  return best;
}
function gotoLine(n) {
  panel.show(true);
  const line = view.state.doc.line(Math.min(n, view.state.doc.lines));
  view.dispatch({ selection: { anchor: line.from }, scrollIntoView: true });
}
const panel = codePanel({ code: () => view.state.doc.toString() });
const { resultExpr, deleteSketch, deletePlane, insertFeature, insertLets, insertResult, insertParam, insertPlane, constructionPlanes, allPlanes, nextIndex, sketchesInCode } = codeEdits({
  view, notify, changed: () => { clearTimeout(debounce); evalCode(); }, journal: () => journal, component: () => asm.comps.target(), region: () => asm.comps.region(), newBody: (c, f) => asm.comps.addBody(c, f),
  beforeInsert: () => { if (selected != null) selectFeature(null, false); showFace(null); if (rollbackAt != null) { timeline.setMarker(null); notify('Retour arrière quitté : la nouvelle étape s’ajoute à la fin de l’historique.'); } }, // sinon elle partait, invisible, après le marqueur
});
// ---------- Vue 3D ----------
const vp = new Viewport($('view'));
window.camlcadView = vp; vp.upToDate = () => !inflight && !pending && view.state.doc.toString() === evaluatedCode; // inspection (tests)
const bodies = new Bodies({ viewport: vp, featureMesh: (fid, id) => featureMesh(fid, id) });
const dialogs = new Dialogs({
  mesh: () => lastMesh, scene: vp.scene, viewport: vp, resolveSketch: (desc) => new Promise((ok) => { waiter = ok; worker.postMessage({ kind: 'sketch', id: 0, sketch: desc, overrides: [] }); }), insert: insertFeature, insertLets, showSketch: (n, sk, on) => showSketch(vp.scene, n, sk, on), resultExpr, faceAt: (e) => { const h = vp.part && lastMesh ? vp.ray(e).intersectObject(vp.part)[0] : null; return h ? planarFace(lastMesh, h.faceIndex) : null; }, hideSketch: (n) => hideSketch(vp.scene, n), pickFace: (t, cb) => faces.start(t, cb), codeText: () => view.state.doc.toString(), allPlanes, insertResult, addParam: insertParam, nextIndex, part: () => vp.part, edit, notify, journal: () => here(),
  run: (msg, done) => timeline.run(msg, done), isEmpty: () => !/let%feat\b/.test(asm.comps.text()), // d’après le code : l’évaluation peut être en retard sur des commandes enchaînées
  onClose: () => { if (picking) stopPicking(); if (faces.active) faces.cancel(); },
});
const print = new Print3D({ viewport: vp, dialogs, notify, mesh: () => lastMesh ?? mech.mesh(), show: (on) => mech.visible(on), export3mf: (flat) => exporter.send3mf(flat), name: () => docName(), download: (b, ext, name) => download(b, ext, name) });
// Assemblage et composant ouvert : la vue, la frise et les commandes se limitent à lui.
const asm = initAssembly({ viewport: vp, dialogs, notify, worker, code: () => view.state.doc.toString(), docName: () => docName(), download: (...a) => download(...a), journal: () => journal, rerender: () => renderTimeline(), settled,
  write: (c) => { replaceCode(view, c); clearTimeout(debounce); evalCode(); }, opened: () => { if (sketch.active) sketch.stop(); stopPicking(); selected = null; vp.setHighlight(null); showFace(null); if (rollbackAt != null) timeline.setMarker(null); asm.reopen(); showMesh(asm.mesh()); if (lastMesh) vp.fit(); showTab(null); renderTimeline(); } });
const mech = asm.mech, here = () => asm.comps.scope(journal);
window.camlcadMech = mech; // inspection (tests)

const shown = () => (mech.active ? mech.targets() : rollbackAt == null && lastMesh?.triangles.length && vp.part ? [{ object: vp.part, mesh: lastMesh }] : []); // pièces affichées, à inspecter
const inspect = new Inspect({ viewport: vp, dialogs, notify, targets: shown }); const section = new Section({ viewport: vp, dialogs, notify, targets: shown, measure: (done) => measure.start(done) }); const measure = new Measure({ viewport: vp, dialogs, notify, targets: () => [...shown(), ...section.targets()], visible: (p) => section.visible(p) });
// Clic (sans glisser) : plan d'esquisse, face plane, ou feature sous la souris.
let down = null, face = null, faceMesh = null, picking = false, extrudePick = false;
const canvas = vp.renderer.domElement;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; }); canvas.addEventListener('mousedown', (e) => { if (e.shiftKey) e.preventDefault(); }); // Maj-clic : sélection d'esquisse, pas du texte de la page
canvas.addEventListener('pointermove', (e) => { if (picking) vp.hoverPlane(vp.pickPlane(e)); if (sketch.active) sketch.move(e); else if (faces.edge) faces.hover(e); else if (measure.active && !e.buttons) measure.hover(e); });
canvas.addEventListener('pointerup', (e) => {
  const d = down; down = null; if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 4 || e.button !== 0) return;
  if (measure.active) { measure.click(e); return; }
  if (dialogs.canvasClick?.(e)) return; // région cliquée pendant l'extrusion
  if (sketch.active) { sketch.click(e); return; }
  if (print.active) { const h = vp.ray(e).intersectObject(print.preview)[0]; if (h) { const m = print.ctx.mesh(); print.pickFace(planarFace(m, h.faceIndex % (m.triangles.length / 3))); } return; }
  if (asm.active) { asm.click(e); return; }
  const onPart = extrudePick && vp.part && vp.ray(e).intersectObject(vp.part).length; // Extrusion : la face avant le plan d'origine qui la porte
  const plane = picking && !onPart && vp.pickPlane(e);
  if (plane) { const P = allPlanes()[plane]; stopPicking(); startSketch(P.frame, P.code); return; }
  if (rollbackAt == null && !mech.active && faces.pickEdge(e)) return;
  const hit = vp.part ? vp.ray(e).intersectObject(vp.part)[0] : null;
  if (hit && rollbackAt == null) {
    const f = planarFace(lastMesh, hit.faceIndex);
    if (faces.active) { if (f) faces.onFace(hit, f); return; }
    if (picking) { if (f) { const ex = extrudePick; stopPicking(); if (ex) faces.extrude(f); else onFace(f); } return; }
    waitPick = true; worker.postMessage({ kind: 'pick', id: 0, point: hit.point.toArray(), only: asm.comps.active ? here().features.map((f) => f.id) : null, overrides: [] });
    showFace(f);
  } else if (!picking) { selectFeature(null, false); showFace(null); }
});
function showFace(f) {
  face = f;
  if (faceMesh) { vp.scene.remove(faceMesh); faceMesh.geometry.dispose(); faceMesh = null; }
  if (!f) return;
  const V = lastMesh.vertices, T = lastMesh.triangles, pos = [];
  for (const t of f.tris) for (let k = 0; k < 3; k++) { const i = T[3 * t + k]; pos.push(V[3 * i], V[3 * i + 1], V[3 * i + 2]); }
  faceMesh = vp.faceOverlay(pos);
}
// ---------- Esquisse ----------
vp.flat = () => sketch.active; // la molette garde la cible dans le plan de l'esquisse
const sketch = new SketchEditor({
  scene: vp.scene, camera: vp.camera, controls: vp.controls, renderer: vp.renderer, clip: (p) => vp.setClip(p ?? (section.active ? section.plane : null)), // sans coupe d'esquisse : celle de l'outil Coupe, si elle est gardée
  params: () => journal?.params ?? [], code: () => view.state.doc.toString(), solve: (desc, id = 0) => worker.postMessage({ kind: 'sketch', id, sketch: desc, overrides: [] }),
  mode: (on) => { if (on) vp.anim = null; showTab(on ? 'sketch' : null); if (on) docs.showEmpty(false); else if (journal) setTimeout(renderTimeline); }, // une animation en cours ne reprend pas la vue de face ; la carte « Document vide » cachait le dessin (plan pris dans le navigateur)
  finish: (data) => {
    vp.threeQuarter(data.frame, data.drawing, data);
    if (data.editing?.reuse) { if (data.kind === 'sweep') paths.sweep(dialogs, data, () => sketch.stop()); else dialogs[data.editing.reuse]({ ...data, existing: data.editing.name }, () => sketch.stop()); return; } // esquisse existante : extrusion ou révolution seule, ou chemin d'un balayage
    if (data.editing) { const b = findSketch(view.state.doc.toString(), data.editing.name); if (b) { const doc = view.state.doc.toString(); view.dispatch({ changes: { from: 0, to: doc.length, insert: data.rename(doc.slice(0, b.from) + data.code + doc.slice(b.to)) }, annotations: step }); clearTimeout(debounce); evalCode(); } return; } (['rib', 'pipe', 'holes', 'loft', 'sweep', 'keep'].includes(data.kind) ? (d, b) => paths[data.kind](dialogs, d, b) : (d, b) => dialogs[data.kind === 'revolve' ? 'revolve' : 'extrude'](d, b))(data, () => sketch.resume()); },
  done: () => showFace(null),
});
useParams(() => journal?.params ?? []); window.camlcadSketch = sketch; window.camlcadCode = () => view.state.doc.toString(); // inspection (tests)
function startSketch(frame, code, data, editing, loops) { dialogs.close(true); showFace(null); if (selected != null) selectFeature(null, false); sketch.modelPts = modelPoints(lastMesh, frame); sketch.mesh = lastMesh; sketch.modelPts.snaps?.unshift(...sectionCorners(planeSection(vp.part, frame))); sketch.cutLoops = loops ? null : sectionLoops(vp.part, frame); sketch.faceCorners = faceCorners(journal, code, allPlanes(), frame); sketch.start(frame, code, data, editing, loops); }
// « Modifier l'esquisse » : relue du code, vérifiée (le solveur doit réécrire exactement le même texte).
let verify = null, waiter = null; // réouverture vérifiée ; réécriture d'une esquisse (profils choisis)
function editSketch(name, reuse = false) {
  if (sketch.active) return;
  const r = prepareEdit(view.state.doc.toString(), name, allPlanes(), journal?.params ?? []);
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
const onFace = (f) => { const s = faceSketch(here(), f); startSketch(s.frame, s.code, null, null, faceLoops(lastMesh, { ...f, frame: s.frame })); };
// Plan de construction qui vient d'être créé : montré, et pris par la commande Esquisse.
let fresh = null;
const newPlane = (code) => { const k = insertPlane(code); setTimeout(() => { const p = k && allPlanes()[k]; if (p && !sketch.active) { fresh = k; if (picking) startPicking(extrudePick); else vp.showPlanes({ [k]: p }); } }); }; // après la fermeture du dialogue (S déjà tapé : l'esquisse s'ouvre)
const newFrame = (f) => newPlane(`(* construction *) ${frameCode(f)}`);
function startPicking(extrude = false) {
  if (sketch.active) return;
  if (face) { onFace(face); return; }
  const fp = fresh && !extrude && allPlanes()[fresh]; fresh = null;
  if (fp) { stopPicking(); startSketch(fp.frame, fp.code); return; } // plan qu'on vient de créer : l'esquisse s'y pose
  const empty = !lastMesh || !lastMesh.triangles.length;
  picking = true; extrudePick = extrude && !empty; vp.showPlanes(allPlanes());
  if (empty) { vp.planes.updateMatrixWorld(true); vp.fit([vp.planes]); } // document vide : les trois plans entiers à l'écran
  else if (vp.partVisible() && !vp.partVisible(vp.planes)) vp.fit([vp.part, vp.planes]); // les plans à choisir se voient aussi, sauf vue rapprochée exprès
  hint(extrudePick ? 'Cliquez la face plane à extruder, une esquisse du navigateur, ou un plan pour y esquisser le profil (Échap pour annuler).' : `Choisissez un plan d’origine : XY à plat, XZ de face, YZ de côté${empty ? '' : ' ou une face plane de la pièce'}${extrude ? ' pour esquisser le profil à extruder' : ''} (Échap pour annuler).`);
}
// Perçage : un clic sur une face plane donne la position et la direction (Black Book ch. 4).
const faces = new FaceCommands({ viewport: vp, showFace: (f) => showFace(f), mesh: () => lastMesh, hint, notify, dialogs, insertPlane: (c) => newPlane(c), clearFace: () => showFace(null) });
const selGeo = () => vp.highlight?.geometry, withGeo = (f, k = 0) => selected != null && (vp.highlight || k > 100 ? f() : setTimeout(withGeo, 50, f, k + 1)); // le maillage de la feature choisie arrive du worker un peu après le clic
function stopPicking() { fresh = null; picking = extrudePick = false; vp.hidePlanes(); hint(null); }
function hint(t) { $('hint').hidden = !t; $('hint').textContent = t ?? ''; }
for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => sketch.setTool(b.dataset.tool);
$('sketch-finish').onclick = () => (sketch.finish('keep') ? notify(`Esquisse enregistrée.${sketch.editing ? '' : ' Extrusion (E) lui donne de l’épaisseur.'}`) : notify('Esquisse vide ou en erreur : rien à enregistrer.', true)); const finish = (k) => sketch.finish(k) || notify('Pas de contour fermé dans cette esquisse : reliez les bouts des lignes et des arcs.', true); $('sketch-extrude').onclick = () => finish();
$('sketch-revolve').onclick = () => finish('revolve'); $('sketch-rib').onclick = () => sketch.finish('rib'); $('sketch-pipe').onclick = () => sketch.finish('pipe'); $('sketch-loft').onclick = () => finish('loft'); $('sketch-sweep').onclick = () => sketch.finish('sweep'); $('sketch-construct').onclick = () => { if (toggleConstruction(sketch)) sketch.changed(); }; $('sketch-holes').onclick = () => sketch.finish('holes'); $('sketch-delete').onclick = () => sketch.remove(); $('sketch-project').onclick = () => sketch.project(); $('sketch-intersect').onclick = () => sketch.intersect(); $('sketch-import').onclick = () => importDrawing(sketch, notify, () => vp.fit([sketch.group]), (polys) => { const { plane, planeCode } = sketch; sketch.stop(); drawingSolid(dialogs, polys, plane, planeCode); }); $('sketch-scale').onclick = () => { sketch.asking = { kind: 'scale', label: 'Facteur d’échelle', refs: [], value: 2 }; sketch.redraw(); };
$('sketch-cancel').onclick = (e) => { const b = e.currentTarget, reset = () => { delete b.dataset.armed; b.lastChild.textContent = 'Abandonner'; }; if (!sketch.hist?.past.length || b.dataset.armed) { reset(); sketch.stop(); return; } b.dataset.armed = 1; b.lastChild.textContent = 'Confirmer ?'; notify('Cliquez encore pour abandonner l’esquisse : tout ce qui est dessiné sera perdu.'); setTimeout(reset, 4000); }; // un clic de travers ne perd plus les tracés (sans changement : abandon direct)
// ---------- Barre d'outils ----------
function showTab(tab) {
  const t = tab ?? (mech.active ? 'mech' : 'solid');
  document.querySelector('[data-tab=sketch]').hidden = tab !== 'sketch';
  document.querySelector('[data-tab=mech]').hidden = !mech.active;
  for (const b of document.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === t);
  for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== t;
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => { if (b.dataset.tab !== 'sketch' || sketch.active) showTab(sketch.active ? 'sketch' : b.dataset.tab); };
// La feature est un outil retranché (poche, perçage, tuyau ou sphère coupés) : réseau et symétrie coupent aussi.
const usedAsCut = (id) => journal.features.some((r) => r.op === 'difference' && r.deps.includes(id) && r.deps[0] !== id);
// Dernière esquisse terminée qu'aucune feature n'utilise encore : Extrusion la prend d'office.
const freeSketch = () => { const c = asm.comps.text(); return [...c.matchAll(/let%sketch ([a-z_][\w']*)/g)].map((m) => m[1]).reverse().find((n) => (c.match(new RegExp(`\\b${n}\\b`, 'g')) ?? []).length === 1); };
let waitPick = null; // clic envoyé au worker (true), et la commande lancée avant sa réponse (son nom)
const needSel = (cmd) => { if (waitPick) { waitPick = cmd; return false; } if (selected == null) notify('Sélectionnez d’abord une étape (frise, navigateur ou pièce).', true); return selected != null; };
const lastStep = () => journal?.features.findLast((f) => !f.suppressed)?.id ?? null; // sans sélection, Réseau répète la dernière étape
const COMMANDS = {
  sketch: startPicking,
  // Extrusion : l'esquisse en cours, la face déjà cliquée, ou une face (ou un plan) à cliquer.
  extrude: () => (sketch.active ? sketch.finish() || notify('Fermez un contour ou tracez un cercle avant d’extruder.', true) : face ? faces.extrude(face) : freeSketch() ? editSketch(freeSketch(), 'extrude') : startPicking(true)),
  revolve: () => (sketch.active ? sketch.finish('revolve') || notify('Fermez un contour ou tracez un cercle avant la révolution.', true) : freeSketch() ? editSketch(freeSketch(), 'revolve') : (notify('Esquissez d’abord le profil, puis « Révolution ».'), startPicking())),
  ...faces.commands,
  torus: () => dialogs.primitive('torus'), coil: () => springDialog(dialogs), gear: () => gear(dialogs),
  pattern: () => (waitPick || selected != null || selectFeature(lastStep()), needSel('pattern')) && withGeo(() => pattern(dialogs, journal.features[selected], selGeo(), usedAsCut(selected))),
  mirror: () => (waitPick ? needSel('mirror') : true) && (selected == null ? mirror(dialogs, null) : withGeo(() => mirror(dialogs, journal.features[selected], selGeo(), usedAsCut(selected)))), // sans sélection : toute la pièce
  measure: () => measure.start(), zebra: () => notify(vp.toggleZebra() ? 'Analyse zébrée : bandes réfléchies.' : 'Analyse zébrée retirée.'), draft: () => notify(vp.toggleDraft() ? 'Dépouille (démoulage selon +z) : vert en dépouille, jaune vertical, rouge en contre-dépouille.' : 'Analyse de dépouille retirée.'), section: () => section.open(), props: () => inspect.properties(), capture: async () => download(await (await fetch(vp.capture())).blob(), 'png', `${docName()}-vue`),
  help: () => shortcutsHelp(dialogs), shell: () => { const f = face; showFace(null); shellDialog(dialogs, { face: f, feat: f || selected == null ? null : journal.features[selected] }); }, loft: () => (sketch.active ? sketch.finish('loft') : loftProfiles(dialogs)), sweep: () => (sketch.active ? sketch.finish('sweep') : paths.sweepPath(view.state.doc.toString(), allPlanes(), journal?.params ?? [], editSketch, notify)), repeat: () => { const c = view.state.doc.toString(), s = (here()?.features ?? []).map((f) => sketchOf(c, f.name)).filter(Boolean).at(-1); if (s) editSketch(s, 'extrude'); else COMMANDS.extrude(); }, split: () => feats.split(dialogs, allPlanes()), combine: () => feats.combine(dialogs, here()), move: () => feats.move(dialogs), scale: () => feats.scale(dialogs),
  offsetplane: () => { const f = face; showFace(null); offsetPlane(dialogs, newPlane, f); }, angleplane: () => anglePlane(dialogs, newFrame), tangentplane: () => tangentPlane(dialogs, newFrame), pathplane: () => pathPlane(dialogs, newFrame),
  box: () => dialogs.primitive('box'), cylinder: () => dialogs.primitive('cylinder'), sphere: () => dialogs.primitive('sphere'),
  edit: () => needSel('edit') && dialogs.feature(selected),
  params: openParams,
  suppress: () => needSel('suppress') && timeline.run({ op: 'suppress', fid: selected, on: !journal.features[selected].suppressed }),
  delete: () => needSel('delete') && timeline.remove(selected),
  look: () => (face ? vp.lookAt(face.frame) : notify('Cliquez d’abord une face plane de la pièce.', true)),
  fit: () => vp.fit(sketch.active ? [sketch.pts.length > 1 ? sketch.group : vp.part] : mech.active ? mech.state.meshes : undefined), // en esquisse : le dessin, ou la pièce s'il est vide
  ...asm.commands, importstl: () => importStl(dialogs, worker), appearance: () => appearanceDialog(dialogs, vp), thickness: () => thicknessDialog(dialogs, vp), video: () => mech.record((b) => download(b, 'webm')) && notify('Enregistrement d’un cycle (4 s)…'), images: async () => { if (mech.state?.coords.length) { notify('Une course en images…'); download(await cycleImages(mech, vp, docName()), 'zip'); } },
};
const run = (k) => { if (faces.active) faces.cancel(); if (asm.models(k) && $('status').classList.contains('err')) return notify('Le code a une erreur : corrigez-la (ou Ctrl+Z) avant d’ajouter une étape ; la pièce affichée est l’ancienne.', true); if (rollbackAt != null && k in faces.commands) { timeline.setMarker(null); notify('Retour arrière quitté : la face se clique sur la pièce entière, et la nouvelle étape s’ajoute à la fin.'); } return asm.blocked(k) || COMMANDS[k](); }; // une commande lancée abandonne le clic de face que la précédente attendait
for (const b of document.querySelectorAll('[data-cmd]')) b.onclick = () => run(b.dataset.cmd);
groupMenus(); foldablePalette(); applyLook(vp);
markingMenu(canvas, [...[['Esquisse', '✎', 'sketch'], ['Extrusion', '⬆', 'extrude'], ['Répéter l’extrusion', '⟳', 'repeat'], ['Pousser/tirer', '⇕', 'presspull'], ['Congé', '◟', 'fillet'],
  ['Perçage', '⊙', 'hole'], ['Mesurer', '📏', 'measure'], ['Ajuster', '⤢', 'fit']].map(([l, i, k]) => [l, i, () => run(k)]), ['Annuler', '↶', () => undo(view)]], () => !sketch.active);
$('animate').onclick = () => mech.toggle();
for (const b of document.querySelectorAll('[data-nav]')) b.onclick = () => {
  const n = b.dataset.nav;
  if (n === 'orbit' || n === 'pan') { vp.setMode(n); for (const x of document.querySelectorAll('[data-nav=orbit],[data-nav=pan]')) x.classList.toggle('on', x === b); }
  else if (n === 'style') notify(['Ombré avec arêtes', 'Ombré', 'Filaire', 'Rendu (éclairage d’ambiance, ombre portée)'][vp.cycleStyle()]);
  else if (n === 'grid') b.classList.toggle('on', vp.toggleGrid());
  else COMMANDS[n]();
};
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === 'e') { e.preventDefault(); panel.toggle(); return; } if ((e.ctrlKey || e.metaKey) && !e.shiftKey && 'so'.includes(e.key.toLowerCase())) { e.preventDefault(); $(e.key.toLowerCase() === 's' ? 'file-save' : 'file-open').click(); return; } // Ctrl+S / Ctrl+O : le document, pas la page web
  if (drawingWs.active) return; // la feuille a ses propres touches : Suppr y effaçait aussi l'étape choisie dans le modèle
  if (e.target.closest('input:not([type=checkbox]),select,textarea,.cm-editor')) return;
  // Annuler / rétablir : l'historique du code (toute action de l'éditeur est une réécriture).
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !sketch.active) { e.preventDefault(); (e.shiftKey ? redo : undo)(view); return; }
  if (sketch.active) { if (document.getElementById('sketch-type') || startsDim(sketch, e)) sketch.key(e); else if (e.key === 'f') COMMANDS.fit(); else if (e.key === 'e') { e.preventDefault(); finish(); /* sinon le « e » s'écrit dans le champ de distance */ } else if (e.key === 'Enter' && !sketch.spl) $('sketch-finish').onclick(); else sketch.key(e); return; }
  if (e.key === 'Escape' && (picking || fresh)) { stopPicking(); return; }
  if (e.key === 'Escape' && faces.active) { faces.cancel(); return; }
  const keys = { s: 'sketch', e: 'extrude', f: 'fit', q: 'presspull', h: 'hole', m: 'measure', j: 'joint', Delete: 'delete', Backspace: 'delete', '?': 'help' }; // Backspace : la touche « effacer » d'un Mac
  if (keys[e.key] && !e.ctrlKey && !e.metaKey) { e.preventDefault(); run(keys[e.key]); }
});
// ---------- Frise et navigateur ----------
const timeline = new Timeline({
  edit, notify, select: (fid, move) => selectFeature(fid, move),
  apply: (code) => { replaceCode(view, code); clearTimeout(debounce); evalCode(); },
  openEdit: (fid, rename) => dialogs.feature(fid, rename), openParams,
  sketchOn: (k) => { if (dialogs.planePick?.(k)) return; const P = allPlanes()[k]; if (asm.blocked('sketch')) return; stopPicking(); startSketch(P.frame, P.code); },
  gotoLine, editSketch, deleteSketch, deletePlane, code: () => view.state.doc.toString(), sketchOf: (f) => sketchOf(view.state.doc.toString(), f.name), sketchClick: (s) => dialogs.sketchPick?.(s.name) || (extrudePick ? (stopPicking(), editSketch(s.name, 'extrude')) : gotoLine(s.line)), toggleOrigin: () => vp.toggleGrid(), originVisible: () => vp.grid.visible, togglePart: () => vp.togglePart(), partVisible: () => !vp.partHidden,
  rollback: (k) => {
    rollbackAt = k; bodies.cancel();
    vp.setHighlight(null);
    if (k == null) { if (lastMesh) vp.setPart(lastMesh); else vp.clearPart(); }
    else if (k === 0) vp.clearPart();
    else bodies.request(here(), k);
    const b = timeline.boundaries(); // étapes visibles de la frise
    $('status').textContent = k == null ? lastStatus : `retour à l’étape ${b.indexOf(k)} / ${b.length - 1}`;
  },
});
window.camlcadDialogs = dialogs; window.camlcadSection = section; window.camlcadTimeline = timeline; // inspection (tests)
function selectFeature(fid, moveCursor) {
  selected = fid;
  renderTimeline();
  vp.setHighlight(null);
  if (fid == null) { view.dispatch({ effects: setFeatLine.of(null) }); return; }
  const f = journal.features[fid];
  if (f.loc) {
    view.dispatch({ effects: setFeatLine.of(f.loc.line) });
    if (moveCursor) {
      const line = view.state.doc.line(f.loc.line);
      view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) });
    }
  }
  featureMesh(fid, 0);
}
function renderTimeline() {
  if ($('dialog').hidden) refreshSketches(vp.scene, asm.active ? '' : asm.comps.text()); // dialogue ouvert : l'esquisse qu'il montre reste
  docs.showEmpty(!mech.active && !journal?.features?.length && !/let%(feat|sketch)/.test(view.state.doc.toString()) && !sketch.active && $('dialog').hidden && $('hint').hidden); // pas sur un document en erreur
  timeline.update(journal, selected, { doc: docName(), sketches: sketchesInCode(), planes: Object.keys(constructionPlanes()), features: here()?.features, assembly: asm.active, folders: (t) => asm.comps.folders(t) });
}
// ---------- Paramètres ----------
let afterEval = null; // une fois le code réévalué (dialogue des paramètres rouvert après un ajout)
function openParams() { paramsDialog({ dialogs, journal: () => journal, overrides: () => overrides, setOverrides: (m) => { overrides = m; }, evalParams, code: () => view.state.doc.toString(), write: (changes) => view.dispatch({ changes, annotations: step }), locRange, addParam: insertParam, afterEval: (f) => { afterEval = f; } }); }
// ---------- Résultats ----------
let lastTri = 0; function onResult(m) { // lastTri : triangles du dernier résultat (pièce devenue vide)
  const ntri = m.mode === 'mech' ? m.parts.reduce((n, p) => n + p.triangles.length / 3, 0) : m.triangles.length / 3;
  lastStatus = showStatus($('status'), m, ntri); if (!m.ok) $('export-stl').disabled = $('export-3mf').disabled = $('print3d').disabled = $('drawing').disabled = true; // pas d'export de l'ancienne pièce sous un code en erreur
  const diags = [];
  if (!m.error) clearKept();
  else {
    const help = explain(m.error, view.state.doc), text = m.error.message.trim().split('\n').slice(-3).join('\n');
    notify(missingFile(dialogs, worker, m.error.message, evalCode) ?? text + (help ? `\n→ ${help}` : ''), true, true);
    if (m.error.line > 0) {
      const l0 = view.state.doc.line(Math.min(m.error.line, view.state.doc.lines));
      const from = Math.min(l0.from + m.error.col, l0.to);
      let to = from + 1;
      if (m.error.end_line > 0) {
        const l1 = view.state.doc.line(Math.min(m.error.end_line, view.state.doc.lines));
        to = Math.max(from + 1, Math.min(l1.from + m.error.end_col, view.state.doc.length));
      }
      diags.push({ from, to, severity: 'error', message: m.error.message.trim() + (help ? `\n→ ${help}` : '') });
    }
  }
  view.dispatch(setDiagnostics(view.state, diags));
  if (m.journal !== 'null') {
    journal = JSON.parse(m.journal);
    if (selected != null && selected >= journal.features.length) selected = null;
  }
  // Pièce devenue vide (perçage plus large qu'elle, congé trop grand…) : dit, sinon la vue se vide sans explication.
  if (m.ok && m.mode !== 'mech' && !ntri && lastTri && journal?.features.length) { const off = journal.features.at(-1).suppressed && journal.features.at(-1).name; notify(off ? `« ${off} » est désactivée : c'est le résultat, la pièce est donc vide (clic droit sur l'étape : Réactiver).` : `La pièce est devenue vide (dernière étape : « ${journal.features.filter((f) => !/^resultat\d+$/.test(f.name)).at(-1)?.name} ») : vérifiez ses dimensions, ou Ctrl+Z.`, true); }
  if (m.ok) lastTri = m.mode === 'mech' ? 0 : ntri; const fj = m.ok && faceJumps(evaluatedCode ?? '', journal, docName()); if (fj) notify(fj, true); // esquisse posée sur une face renumérotée
  if (m.ok) { showMesh(asm.onResult(m)); if (selected != null && lastMesh) featureMesh(selected, 0); }
  if (!sketch.active) showTab(null);
  renderTimeline();
}
// Maillage à modeler (pièce, ou composant ouvert) ; null : l'assemblage entier est affiché.
function showMesh(m) {
  lastMesh = m; const none = !m?.triangles.length; $('export-stl').disabled = $('export-3mf').disabled = none && !mech.active; $('drawing').disabled = none && !mech.active; $('print3d').disabled = none && !(mech.active && !asm.comps.active); // pièce vide : rien à exporter
  if (!m) vp.clearPart(); else if (rollbackAt == null) vp.setPart(m); else timeline.setMarker(rollbackAt);
}
// ---------- Export ----------
const exporter = new Exporter({ worker, viewport: vp, dialogs, notify, mesh: () => lastMesh ?? mech.mesh(), parts: () => (mech.active ? mech.placed() : null), name: () => docName(), download: (b, ext, name) => download(b, ext, name), highlight: () => { if (selected != null) featureMesh(selected, 0); } });
$('export-stl').onclick = () => exporter.stl(); $('export-3mf').onclick = () => exporter.threemf();
$('print3d').onclick = () => print.open(); $('undo').onclick = () => (sketch.active ? sketchUndo(sketch) : undo(view)); $('redo').onclick = () => (sketch.active ? sketchRedo(sketch) : redo(view)); // en esquisse : ses propres tracés
const drawingWs = new DrawingWorkspace({ notify, mesh: () => lastMesh ?? mech.assemblyMesh(), name: () => docName(), download: (b, ext, name) => download(b, ext, name) }); $('drawing').onclick = () => drawingWs.open();
const download = (blob, ext, name) => saveBlob(blob, `${name ?? (docName())}.${ext}`);
// ---------- Documents ----------
async function loadDoc(name, code) {
  if (sketch.active && sketch.hist?.past.length) { notify('Esquisse en cours : terminez-la (ou abandonnez-la) avant de changer de document.', true); return false; } if (sketch.active) sketch.stop();
  dialogs.close(true); section.stop(); stopPicking();
  $("status").textContent = lastStatus = `ouverture de « ${name} »…`; $('status').classList.remove('err');
  $('export-stl').disabled = $('export-3mf').disabled = $('print3d').disabled = $('drawing').disabled = true; // rien à exporter avant le premier résultat
  if (journal) selectFeature(null, false);
  timeline.setMarker(null); // avant de vider : remettrait l'ancienne pièce
  overrides = new Map(); vp.fitted = false; journal = null; lastMesh = null; asm.clear(); vp.clearPart();
  docs.setName(name);
  const first = !view.state.doc.length; // premier document de la session : rien avant lui à annuler (Ctrl+Z ramène sinon le document précédent)
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } }); if (first) { view.dispatch({ effects: core.reconfigure([]) }); view.dispatch({ effects: core.reconfigure(basicSetup) }); }
}
const docs = initDocuments({ load: loadDoc, notify, code: () => view.state.doc.toString(), renamed: (a, b) => drawingWs.renamed(a, b) });
if (!initFiles({ view, load: docs.load, name: docName, download, notify })()) docs.fresh();
panel.start(!/let%(feat|sketch|param)/.test(view.state.doc.toString()));

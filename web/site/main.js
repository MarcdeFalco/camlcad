// Éditeur camlcad : code (CodeMirror) ↔ worker OCaml ↔ vue 3D (three.js).
// Disposition d'un modeleur paramétrique : barre d'outils à onglets, navigateur
// et historique à gauche, vue au centre (cube de vue, barre de navigation), dialogues à
// droite, code repliable. Le code reste la seule source de vérité.
import { EditorView, basicSetup } from 'codemirror'; import * as THREE from 'three';
import { undo, redo } from '@codemirror/commands'; import { StreamLanguage } from '@codemirror/language'; import { oCaml } from '@codemirror/legacy-modes/mode/mllike';
import { Compartment } from '@codemirror/state';
import * as paths from './dialogs_paths.js';
import { SketchEditor, planarFace } from './sketch.js';
import { useParams } from './dim_input.js'; import { namedValues } from './ocaml_value.js'; import { modelTail } from './code_tail.js'; import { nameable } from './part_scope.js';
import { FaceCommands } from './face_commands.js';
import { shortcutsHelp } from './toolbar.js';
import { initFiles, saveBlob } from './files.js'; import { initDocuments } from './documents.js'; import { openParams as paramsDialog } from './params.js'; import { showSketch, hideSketch, refreshSketches, drawPicked } from './sketch_overlay.js'; import { importStl, sendImports } from './imports.js'; import { sketchUndo, sketchRedo, savedSketch } from './sketch_history.js'; import { appearanceDialog } from './appearance.js'; import { thicknessDialog } from './thickness.js'; import { faceJumps } from './face_watch.js';
import { initAssembly } from './assembly.js'; import { cycleImages } from './exploded.js'; import { Timeline, replaceCode, notify } from './timeline.js';
import { Viewport } from './viewport.js'; import { showStatus } from './status.js'; import { apiHelp } from './api.js'; import { codePanel } from './code_panel.js';
import { Dialogs } from './dialogs.js'; import { gear } from './dialogs_gear.js';
import { loftProfiles } from './dialogs_loft.js'; import { springDialog } from './dialogs_spring.js'; import { shellDialog } from './dialogs_shell.js'; import { offsetPlane, anglePlane } from './dialogs_planes.js'; import { tangentPlane, pathPlane } from './dialogs_planes_on.js';
import { codeEdits, locRangeIn, step } from './code_edit.js';
import { Bodies } from './bodies.js';
import { Inspect } from './inspect.js'; import { Measure } from './measure.js'; import { Section } from './section.js';
import { Print3D } from './print.js'; import { Exporter } from './export.js'; import { DrawingWorkspace } from './drawing_ws.js';
import { sketchOf, findSketch } from './sketch_parse.js';
import * as feats from './dialogs_features.js'; import { pattern } from './dialogs_pattern.js'; import { mirror } from './dialogs_mirror.js';
import { initShortcuts } from './shortcuts.js'; import { initSketchButtons } from './sketch_buttons.js'; import { initSketchOpen } from './sketch_open.js';
import { initErrors } from './code_errors.js'; import { featLine, setFeatLine } from './feature_line.js';

const $ = (id) => document.getElementById(id);
// ---------- Worker ----------
// Par un blob : le worker hérite ainsi de la Content-Security-Policy de la page (un modèle ouvert ne parle pas au réseau).
const worker = new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL('worker.js', location.href).href)};`], { type: 'text/javascript' })), { type: 'module' });
let ready = false, nextId = 1, pending = null, inflight = false;
let overrides = new Map(); // nom -> valeur (essais de paramètres non écrits)
let journal = null, lastMesh = null, selected = null, rollbackAt = null, lastStatus = '';
let codeError = null, lastEmpty = []; // erreur du dernier résultat, étapes sans matière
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
  if (m.kind === 'sketch') { if (m.id === 0 && waiter) { const w = waiter; waiter = null; w(m); } else if (!plan.onSolved(m)) sketch.onSolved(m); return; }
  if (m.kind === 'sketch_source') { plan.onLocated(m); return; }
  if (m.kind === 'edit') { edits.get(m.id)?.(m); edits.delete(m.id); return; }
  if (exporter.onMessage(m)) return;
  if (m.kind === 'pick') { const k = waitPick; waitPick = null; if (sketch.active) return; if (m.fid >= 0) selectFeature(m.fid, true); faceLast = !!face; if (typeof k === 'string') COMMANDS[k](); return; }
  if (asm.onMessage(m)) return;
  inflight = false;
  const fromEval = sentCode != null;
  if (fromEval) evaluatedCode = sentCode;
  onResult(m);
  if (fromEval && afterEval && !pending) { const f = afterEval; afterEval = null; if (m.ok && $('dialog').hidden && !sketch.active) f(); }
  if (pending) { const p = pending; pending = null; send(p); }
};

// ---------- Code ----------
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
  view, notify, changed: () => { clearTimeout(debounce); evalCode(); }, journal: () => spot(journal), component: () => asm.comps.target(), region: () => asm.comps.region(), newBody: (c, f) => asm.comps.addBody(c, f),
  beforeInsert: () => { if (selected != null) selectFeature(null, false); showFace(null); if (rollbackAt != null) { timeline.setMarker(null); notify('Retour arrière quitté : la nouvelle étape s’ajoute à la fin de l’historique.'); } }, // sinon elle partait, invisible, après le marqueur
});
// ---------- Vue 3D ----------
const vp = new Viewport($('view'));
window.camlcadView = vp; vp.upToDate = () => !inflight && !pending && view.state.doc.toString() === evaluatedCode; // inspection (tests)
const bodies = new Bodies({ viewport: vp, featureMesh: (fid, id) => featureMesh(fid, id) });
const dialogs = new Dialogs({
  mesh: () => lastMesh, scene: vp.scene, viewport: vp, resolveSketch: (desc) => new Promise((ok) => { waiter = ok; worker.postMessage({ kind: 'sketch', id: 0, sketch: desc, overrides: [] }); }), insert: insertFeature, insertLets, showSketch: (n, sk, on) => showSketch(vp.scene, n, sk, on), resultExpr, faceAt: (e) => { const h = vp.part && lastMesh ? vp.ray(e).intersectObject(vp.part)[0] : null; return h ? planarFace(lastMesh, h.faceIndex) : null; }, hideSketch: (n) => hideSketch(vp.scene, n), pickFace: (t, cb) => faces.start(t, cb), codeText: () => view.state.doc.toString(), allPlanes, insertResult, addParam: insertParam, nextIndex, part: () => vp.part, edit, notify, journal: () => spot(here()),
  run: (msg, done) => timeline.run(msg, done), isEmpty: () => !/let%feat\b/.test(asm.comps.text()), // d’après le code : l’évaluation peut être en retard sur des commandes enchaînées
  onClose: () => { if (plan.picking) stopPicking(); if (faces.active) faces.cancel(); },
});
const print = new Print3D({ viewport: vp, dialogs, notify, mesh: () => lastMesh ?? mech.mesh(), show: (on) => mech.visible(on), export3mf: (layout, more) => exporter.send3mf(layout, more), assembly: () => mech.printable(), settled, asm: () => asm, name: () => docName(), download: (b, ext, name) => download(b, ext, name) });
// Assemblage et composant ouvert : la vue, l'historique et les commandes se limitent à lui.
const asm = initAssembly({ viewport: vp, dialogs, notify, worker, code: () => view.state.doc.toString(), docName: () => docName(), download: (...a) => download(...a), journal: () => journal, rerender: () => renderTimeline(), settled,
  write: (c) => { replaceCode(view, c); clearTimeout(debounce); evalCode(); }, opened: () => { if (sketch.active) sketch.stop(); stopPicking(); selected = null; vp.setHighlight(null); showFace(null); if (rollbackAt != null) timeline.setMarker(null); asm.reopen(); showMesh(asm.mesh()); if (lastMesh) vp.fit(); showTab(null); renderTimeline(); } });
const mech = asm.mech, here = () => asm.comps.scope(journal);
// Où s'écrira la prochaine étape, et le journal tel qu'on peut le nommer là.
const writeAt = (c) => asm.comps.def()?.start ?? modelTail(c)?.from ?? c.length;
const spot = (j) => { const c = view.state.doc.toString(); return nameable(c, j, writeAt(c)); };
window.camlcadMech = mech; // inspection (tests)

const shown = () => (mech.active ? mech.targets() : rollbackAt == null && lastMesh?.triangles.length && vp.part ? [{ object: vp.part, mesh: lastMesh }] : []); // pièces affichées, à inspecter
const inspect = new Inspect({ viewport: vp, dialogs, notify, targets: shown }); const section = new Section({ viewport: vp, dialogs, notify, targets: shown, measure: (done) => measure.start(done) }); const measure = new Measure({ viewport: vp, dialogs, notify, targets: () => [...shown(), ...section.targets()], visible: (p) => section.visible(p) });
// Clic (sans glisser) : plan d'esquisse, face plane, ou feature sous la souris.
let down = null, face = null, faceMesh = null, faceLast = false; // faceLast : la face a été cliquée après l'étape choisie
const canvas = vp.renderer.domElement;
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; }); canvas.addEventListener('mousedown', (e) => { if (e.shiftKey) e.preventDefault(); }); // Maj-clic : sélection d'esquisse, pas du texte de la page
canvas.addEventListener('pointermove', (e) => { if (plan.picking) vp.hoverPlane(vp.pickPlane(e)); if (sketch.active) sketch.move(e); else if (faces.edge) faces.hover(e); else if (measure.active && !e.buttons) measure.hover(e); });
canvas.addEventListener('pointerup', (e) => {
  const d = down; down = null; if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 4 || e.button !== 0) return;
  if (measure.active) { measure.click(e); return; }
  if (dialogs.canvasClick?.(e)) return; // région cliquée pendant l'extrusion
  if (sketch.active) { sketch.click(e); return; }
  if (print.active) { const h = vp.ray(e).intersectObject(print.preview)[0]; if (h) print.click(h.faceIndex); return; }
  if (asm.active) { asm.click(e); return; }
  const onPart = plan.extrude && vp.part && vp.ray(e).intersectObject(vp.part).length; // Extrusion : la face avant le plan d'origine qui la porte
  const plane = plan.picking && !onPart && vp.pickPlane(e);
  if (plane) { const P = allPlanes()[plane]; stopPicking(); startSketch(P.frame, P.code); return; }
  if (rollbackAt == null && !mech.active && faces.pickEdge(e)) return;
  const hit = vp.part ? vp.ray(e).intersectObject(vp.part)[0] : null;
  if (hit && rollbackAt == null) {
    const f = planarFace(lastMesh, hit.faceIndex);
    if (faces.active) { if (f) faces.onFace(hit, f); return; }
    if (plan.picking) { if (f) { const ex = plan.extrude; stopPicking(); if (ex) faces.extrude(f); else onFace(f); } return; }
    waitPick = true; worker.postMessage({ kind: 'pick', id: 0, point: hit.point.toArray(), only: asm.comps.active ? here().features.map((f) => f.id) : null, overrides: [] });
    showFace(f);
  } else if (!plan.picking) { selectFeature(null, false); showFace(null); }
});
function showFace(f) {
  face = f; faceLast = !!f;
  if (faceMesh) { vp.scene.remove(faceMesh); faceMesh.geometry.dispose(); faceMesh = null; }
  if (!f) return;
  const V = lastMesh.vertices, T = lastMesh.triangles, pos = [];
  for (const t of f.tris) for (let k = 0; k < 3; k++) { const i = T[3 * t + k]; pos.push(V[3 * i], V[3 * i + 1], V[3 * i + 2]); }
  faceMesh = vp.faceOverlay(pos);
}
// ---------- Esquisse ----------
// Ce qui est sélectionné et ce qui est affiché : centre de rotation et cadrage (view_pivot.js).
vp.focus = () => (print.active ? { whole: [print.preview] } : mech.active ? { sel: [...mech.selected].map((n) => mech.state.meshes[mech.index(n)]), whole: mech.state.meshes }
  : { sel: [faceLast && faceMesh ? faceMesh : vp.highlight ?? faceMesh], whole: [vp.part ?? dialogs.preview] });
vp.flat = () => sketch.active; // la molette garde la cible dans le plan de l'esquisse
const sketch = new SketchEditor({
  scene: vp.scene, camera: vp.camera, controls: vp.controls, renderer: vp.renderer, clip: (p) => vp.setClip(p ?? (section.active ? section.plane : null)), // sans coupe d'esquisse : celle de l'outil Coupe, si elle est gardée
  params: () => named(), code: () => view.state.doc.toString(), solve: (desc, id = 0) => worker.postMessage({ kind: 'sketch', id, sketch: desc, overrides: [] }),
  mode: (on) => { if (on) vp.anim = null; showTab(on ? 'sketch' : null); if (on) docs.showEmpty(false); else if (journal) setTimeout(renderTimeline); }, // une animation en cours ne reprend pas la vue de face ; la carte « Document vide » cachait le dessin (plan pris dans le navigateur)
  finish: (data) => {
    vp.threeQuarter(data.frame, data.drawing, data);
    if (data.editing?.reuse) { if (data.kind === 'sweep') paths.sweep(dialogs, data, () => sketch.stop()); else dialogs[data.editing.reuse]({ ...data, existing: data.editing.name }, () => sketch.stop()); return; } // esquisse existante : extrusion ou révolution seule, ou chemin d'un balayage
    if (data.source != null) { const doc = view.state.doc.toString(); if (doc !== data.source) { sketch.resume(); notify('Le code a changé pendant l’esquisse : annulez ce changement (Ctrl+Z dans le code) pour la terminer, ou Abandonner.', true); return; } if (data.code !== doc) replaceCode(view, data.rename(data.code)); clearTimeout(debounce); evalCode(); return; } // écrite à la main : seules les retouches changent
    if (data.editing) { const b = findSketch(view.state.doc.toString(), data.editing.name); if (b) { const doc = view.state.doc.toString(); view.dispatch({ changes: { from: 0, to: doc.length, insert: data.rename(doc.slice(0, b.from) + data.code + doc.slice(b.to)) }, annotations: step }); clearTimeout(debounce); evalCode(); } return; } (['rib', 'pipe', 'holes', 'loft', 'sweep', 'keep'].includes(data.kind) ? (d, b) => paths[data.kind](dialogs, d, b) : (d, b) => dialogs[data.kind === 'revolve' ? 'revolve' : 'extrude'](d, b))(data, () => sketch.resume()); },
  done: () => showFace(null),
});
// Ce qu'une cote peut nommer là où elle s'écrira : paramètres et valeurs du code définies avant.
const named = () => {
  const c = view.state.doc.toString(), e = sketch.active && sketch.editing, at = e ? new RegExp(`let%sketch\\s+${e.name}(?![\\w'])`).exec(c)?.index : null;
  return namedValues(c, at ?? writeAt(c), journal?.params ?? []);
};
useParams(named); window.camlcadSketch = sketch; window.camlcadCode = () => view.state.doc.toString(); // inspection (tests)
const plan = initSketchOpen({ mesh: () => lastMesh, journal: () => journal, selected: () => selected, face: () => face, code: () => view.state.doc.toString(), fresh: () => vp.upToDate(), showFace: (f) => showFace(f), selectFeature, sketch, vp, worker, dialogs, notify, allPlanes, insertPlane, here: () => spot(here()), named });
const { startSketch, editSketch, onFace, newPlane, newFrame, hint, pick: startPicking, stop: stopPicking } = plan;
let waiter = null; // réécriture d'une esquisse (profils choisis)
// Perçage : un clic sur une face plane donne la position et la direction (Black Book ch. 4).
const faces = new FaceCommands({ viewport: vp, showFace: (f) => showFace(f), mesh: () => lastMesh, hint, notify, dialogs, insertPlane: (c) => newPlane(c), clearFace: () => showFace(null) });
const selGeo = () => vp.highlight?.geometry, withGeo = (f, k = 0) => selected != null && (vp.highlight || k > 100 ? f() : setTimeout(withGeo, 50, f, k + 1)); // le maillage de la feature choisie arrive du worker un peu après le clic
const finish = initSketchButtons({ sketch, vp, dialogs, notify });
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
// L'étape id sous le nom qu'on peut écrire à la fin du modèle, ou null (dit pourquoi).
const cited = (id) => {
  const f = spot(journal).features.findLast((x) => x.id === id); if (!f?.hidden) return f;
  notify(`« ${f.name} » est écrite dans une fonction (ligne ${f.loc.line}) : son nom ne se lit pas à la fin du modèle. Répétez-la dans le code, ou choisissez l’étape qui reprend son résultat.`, true); return null;
};
const needSel = (cmd) => { if (waitPick) { waitPick = cmd; return false; } if (selected == null) notify('Sélectionnez d’abord une étape (historique, navigateur ou pièce).', true); return selected != null; };
// Sans sélection, Réseau répète la dernière étape de l'historique : derrière « resultat3 = pièce - percage2 »,
// c'est le perçage (l'historique ne montre que lui), pas toute la pièce.
const lastStep = () => { const f = journal?.features.findLast((g) => !g.suppressed); return !f ? null : /^resultat\d+$/.test(f.name) && ['union', 'difference', 'intersection'].includes(f.op) && f.id > 0 && f.deps.includes(f.id - 1) ? f.id - 1 : f.id; };
const COMMANDS = {
  sketch: startPicking,
  // Extrusion : l'esquisse en cours, la face déjà cliquée, ou une face (ou un plan) à cliquer.
  extrude: () => (sketch.active ? sketch.finish() || notify('Fermez un contour ou tracez un cercle avant d’extruder.', true) : face ? faces.extrude(face) : freeSketch() ? editSketch(freeSketch(), 'extrude') : startPicking(true)),
  revolve: () => (sketch.active ? sketch.finish('revolve') || notify('Fermez un contour ou tracez un cercle avant la révolution.', true) : freeSketch() ? editSketch(freeSketch(), 'revolve') : (notify('Esquissez d’abord le profil, puis « Révolution ».'), startPicking())),
  ...faces.commands,
  torus: () => dialogs.primitive('torus'), coil: () => springDialog(dialogs), gear: () => gear(dialogs),
  pattern: () => (waitPick || selected != null || selectFeature(lastStep()), needSel('pattern')) && cited(selected) && withGeo(() => pattern(dialogs, cited(selected), selGeo(), usedAsCut(selected))),
  mirror: () => (waitPick ? needSel('mirror') : true) && (selected == null ? mirror(dialogs, null) : cited(selected) && withGeo(() => mirror(dialogs, cited(selected), selGeo(), usedAsCut(selected)))), // sans sélection : toute la pièce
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
  center: () => (sketch.active ? COMMANDS.fit() : vp.center()), ...asm.commands, importstl: () => importStl(dialogs, worker), appearance: () => appearanceDialog(dialogs, vp, asm.comps.colorTarget()), thickness: () => thicknessDialog(dialogs, vp), video: () => mech.record((b) => download(b, 'webm')) && notify('Enregistrement d’un cycle (4 s)…'), images: async () => { if (mech.state?.coords.length) { notify('Une course en images…'); download(await cycleImages(mech, vp, docName()), 'zip'); } },
};
const run = (k) => { if (faces.active) faces.cancel(); if (asm.models(k) && $('status').classList.contains('err')) return notify('Le code a une erreur : corrigez-la (ou Ctrl+Z) avant d’ajouter une étape ; la pièce affichée est l’ancienne.', true); if (rollbackAt != null && k in faces.commands) { timeline.setMarker(null); notify('Retour arrière quitté : la face se clique sur la pièce entière, et la nouvelle étape s’ajoute à la fin.'); } return asm.blocked(k) || COMMANDS[k](); }; // une commande lancée abandonne le clic de face que la précédente attendait
initShortcuts({ run, COMMANDS, finish, vp, view, canvas, mech, sketch, faces, panel, drawing: () => drawingWs.active, picking: () => plan.picking || plan.fresh, stopPicking: plan.stop });
// ---------- Historique et navigateur ----------
const timeline = new Timeline({
  edit, notify, select: (fid, move) => selectFeature(fid, move),
  apply: (code) => { replaceCode(view, code); clearTimeout(debounce); evalCode(); },
  openEdit: (fid, rename) => dialogs.feature(fid, rename), openParams,
  sketchOn: (k) => { if (dialogs.planePick?.(k)) return; const P = allPlanes()[k]; if (asm.blocked('sketch')) return; stopPicking(); startSketch(P.frame, P.code); },
  gotoLine, editSketch, deleteSketch, deletePlane, code: () => view.state.doc.toString(), sketchOf: (f) => sketchOf(view.state.doc.toString(), f.name), sketchClick: (s) => dialogs.sketchPick?.(s.name) || (plan.extrude ? (stopPicking(), editSketch(s.name, 'extrude')) : seeSketch(timeline.shownSketch === s.name ? null : s.name)), owner: (line) => asm.comps.owner(line), openPart: (id) => asm.comps.open(id), toggleOrigin: () => vp.toggleGrid(), originVisible: () => vp.grid.visible, togglePart: () => vp.togglePart(), partVisible: () => !vp.partHidden,
  rollback: (k) => {
    rollbackAt = k; bodies.cancel();
    vp.setHighlight(null);
    if (k == null) { if (lastMesh) vp.setPart(lastMesh); else vp.clearPart(); }
    else if (k === 0) vp.clearPart();
    else bodies.request(here(), k);
    const b = timeline.boundaries(); // étapes visibles de l'historique
    $('status').textContent = k == null ? lastStatus : `retour à l’étape ${b.indexOf(k)} / ${b.length - 1}`;
  },
});
window.camlcadDialogs = dialogs; window.camlcadSection = section; window.camlcadTimeline = timeline; // inspection (tests)
// Esquisse choisie dans l'historique ou le navigateur : dessinée sur la pièce, et sa ligne surlignée dans le code.
function seeSketch(name) {
  if (selected != null) selectFeature(null, false);
  timeline.shownSketch = name; const line = name && sketchesInCode().find((s) => s.name === name)?.line;
  view.dispatch({ effects: [setFeatLine.of(line || null), ...(line ? [EditorView.scrollIntoView(view.state.doc.line(line).from, { y: 'center' })] : [])] });
  renderTimeline();
}
function selectFeature(fid, moveCursor) {
  selected = fid; faceLast = false; timeline.shownSketch = null;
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
  timeline.update(journal, selected, { doc: docName(), sketches: sketchesInCode(), planes: Object.keys(constructionPlanes()), planeLines: Object.entries(constructionPlanes()).map(([name, p]) => ({ name, line: p.line })), features: here()?.features, scoped: !!asm.comps.active, assembly: asm.active, folders: (t) => asm.comps.folders(t), error: codeError, empty: lastEmpty });
  drawPicked(vp.scene, sketch.active ? null : timeline.shownSketch, journal, view.state.doc.toString(), allPlanes());
}
// ---------- Paramètres ----------
let afterEval = null; // une fois le code réévalué (dialogue des paramètres rouvert après un ajout)
function openParams() { paramsDialog({ dialogs, journal: () => journal, overrides: () => overrides, setOverrides: (m) => { overrides = m; }, evalParams, code: () => view.state.doc.toString(), write: (changes) => view.dispatch({ changes, annotations: step }), locRange, addParam: insertParam, afterEval: (f) => { afterEval = f; } }); }
// ---------- Résultats ----------
const showError = initErrors({ view, dialogs, worker, evalCode });
let lastTri = 0; function onResult(m) { codeError = m.error ?? null; // lastTri : triangles du dernier résultat (pièce devenue vide)
  const ntri = m.mode === 'mech' ? m.parts.reduce((n, p) => n + p.triangles.length / 3, 0) : m.triangles.length / 3;
  lastStatus = showStatus($('status'), m, ntri); if (!m.ok) $('export-stl').disabled = $('export-3mf').disabled = $('print3d').disabled = $('drawing').disabled = true; // pas d'export de l'ancienne pièce sous un code en erreur
  showError(m);
  if (m.journal !== 'null') {
    journal = JSON.parse(m.journal);
    if (selected != null && selected >= journal.features.length) selected = null;
  }
  // Pièce devenue vide (perçage plus large qu'elle, congé trop grand…) : dit, sinon la vue se vide sans explication.
  if (m.ok && m.mode !== 'mech' && !ntri && lastTri && journal?.features.length) { const off = journal.features.at(-1).suppressed && journal.features.at(-1).name; notify(off ? `« ${off} » est désactivée : c'est le résultat, la pièce est donc vide (clic droit sur l'étape : Réactiver).` : `La pièce est devenue vide (dernière étape : « ${journal.features.filter((f) => !/^resultat\d+$/.test(f.name)).at(-1)?.name} ») : vérifiez ses dimensions, ou Ctrl+Z.`, true); }
  // Étape devenue vide (décalage, cote ou paramètre trop grand) : elle ne fait plus rien, dit une fois.
  const gone = m.ok && ntri ? (m.empty ?? []).filter((n) => !lastEmpty.includes(n)) : [];
  if (gone.length) notify(`${gone.map((n) => `« ${n} »`).join(', ')} ne donne${gone.length > 1 ? 'nt' : ''} plus aucune matière (décalage, cote ou paramètre trop grand ?) : la pièce est faite sans.`, true);
  if (m.ok) lastEmpty = m.empty ?? [];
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
const exporter = new Exporter({ worker, viewport: vp, dialogs, notify, mesh: () => lastMesh ?? mech.mesh(), parts: () => (mech.active ? mech.placed() : null), assembly: () => (mech.state ? mech.placed() : null), name: () => docName(), download: (b, ext, name) => download(b, ext, name), highlight: () => { if (selected != null) featureMesh(selected, 0); } });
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
  overrides = new Map(); vp.fitted = false; journal = null; codeError = null; lastEmpty = []; timeline.shownSketch = null; timeline.folded.clear(); lastMesh = null; asm.clear(); vp.clearPart();
  docs.setName(name);
  const first = !view.state.doc.length; // premier document de la session : rien avant lui à annuler (Ctrl+Z ramène sinon le document précédent)
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } }); if (first) { view.dispatch({ effects: core.reconfigure([]) }); view.dispatch({ effects: core.reconfigure(basicSetup) }); }
}
const docs = initDocuments({ load: loadDoc, notify, code: () => view.state.doc.toString(), renamed: (a, b) => drawingWs.renamed(a, b) });
if (!initFiles({ view, load: docs.load, name: docName, download, notify })()) docs.fresh();
panel.start(!/let%(feat|sketch|param)/.test(view.state.doc.toString()));

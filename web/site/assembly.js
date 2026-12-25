// Assemblage : relie la vue du mécanisme, les composants, les liaisons cliquées et le worker.
import { Mech } from './mech.js';
import { Components } from './components.js';
import { JointSnap } from './joint_snap.js';
import { mechDrag } from './mech_drag.js';
import { jointDialog, linkDialog } from './mech_joint.js';
import { interPanel, gapsPanel } from './mech_check.js';
import { foldDialog } from './fold.js';
import { motionStudy } from './mech_study.js';
import { explodePanel } from './exploded.js';
import { el } from './timeline.js';
import { whereMade, applyChanges, bedChanges, bedFollowers, original, partDefs, stepsOf, nameable } from './assembly_code.js';
import { faceSketch, frameCode } from './planes.js';

// ctx : viewport, dialogs, notify, worker, code(), write(code), docName(), download(blob, ext, nom), journal(),
// opened() (le composant ouvert a changé), rerender() (navigateur)
export function initAssembly(ctx) {
  const { viewport: vp, dialogs, notify, worker } = ctx, post = (m) => worker.postMessage({ id: 0, overrides: [], ...m });
  const mech = new Mech({ viewport: vp, dialogs, pose: (d, check) => post({ kind: 'pose', overrides: [...d], check }) });
  vp.content = () => (mech.state && !mech.only ? mech.state.meshes : null); // cube de vue : cadre l'assemblage
  let fitNext = false;
  const comps = new Components({ code: ctx.code, write: ctx.write, mech, dialogs, notify, docName: ctx.docName, rerender: ctx.rerender, settled: ctx.settled, refit: () => { fitNext = true; }, editJoint: (k) => joint(k), opened: () => { showBar(); ctx.opened(); } });
  const features = (name) => {
    const defs = partDefs(ctx.code()), o = original(defs, defs.find((d) => d.name === name)), was = comps.active; comps.active = o?.id ?? null;
    const f = o ? nameable(ctx.code(), comps.scope(ctx.journal()), o.start)?.features ?? [] : []; comps.active = was; return f;
  };
  const snap = new JointSnap({ mech, viewport: vp, requestRims: () => post({ kind: 'rims' }), features }); window.camlcadSnap = snap; // inspection (tests)
  mechDrag({ mech, viewport: vp, comps, code: ctx.code, write: ctx.write, pull: (m) => post({ kind: 'pull', alone: dialogs.key === 'fold', ...m }), busy: () => ['joint', 'measure', 'section'].includes(dialogs.key) });
  const shared = { dialogs, notify, code: ctx.code, write: ctx.write, mech, snap };
  const joint = (k) => { if (comps.active) comps.finish(); jointDialog(shared, k); };

  // Bandeau du composant ouvert.
  const bar = el('div', { id: 'compbar', hidden: true }), label = el('span'), done = el('button', { className: 'primary', textContent: '✔ Terminer le composant', title: 'Revenir à l’assemblage' });
  bar.append(label, done); document.getElementById('view').append(bar); done.onclick = () => comps.finish();
  function showBar() { const d = comps.def(); bar.hidden = !d; if (d) label.textContent = `Composant ouvert : ${d.name}`; }

  const canvas = vp.renderer.domElement;
  canvas.addEventListener('pointermove', (e) => { if (snap.active && mech.active && !e.buttons) snap.move(e); });
  canvas.addEventListener('dblclick', (e) => { if (!mech.active || ['joint', 'measure'].includes(dialogs.key)) return; const i = under(e); const d = i != null && comps.byName(mech.state.parts[i].name); if (d) comps.open(d.id); });
  const under = (e) => vp.ray(e).intersectObjects(mech.state.meshes, false)[0]?.object.userData.part;
  // Commandes qui modèlent : dans un assemblage, il faut un composant ouvert.
  const free = new Set(['component', 'copycomp', 'params', 'fit', 'help', 'joint', 'appearance', 'look', 'measure', 'section', 'props']);
  const solid = new Set([...document.querySelectorAll('[data-panel=solid] [data-cmd]')].map((b) => b.dataset.cmd).filter((k) => !free.has(k)));
  return {
    mech, comps,
    get active() { return mech.active; },
    models: (cmd) => solid.has(cmd), // commande qui écrit une étape dans le code
    blocked(cmd) { const t = solid.has(cmd) && comps.target(); if (t?.error) notify(t.error, true); return !!t?.error; },
    commands: {
      component: () => comps.create(), copycomp: () => comps.copy(), joint: () => joint(), link: () => linkDialog(shared, mech.state?.coords ?? []),
      motion: () => mech.panel(), study: () => motionStudy(mech, dialogs), fold: () => { if (comps.active) comps.finish(); foldDialog(shared, post); }, explode: () => explodePanel(mech, { viewport: vp, dialogs, notify, name: ctx.docName, download: ctx.download }), interference: () => interPanel(mech, dialogs), gaps: () => gapsPanel(mech, dialogs, (search) => post({ kind: 'gaps', search })),
    },
    onMessage(m) { if (m.kind === 'pose') mech.onPose(m); else if (m.kind === 'rims') snap.onRims(m); else if (m.kind === 'gaps') mech.onGaps?.(m); else if (m.kind === 'order') mech.onOrder?.(m); else return false; return true; },
    // Résultat d'évaluation : rend le maillage du composant ouvert, ou null (assemblage).
    onResult(m) {
      if (m.mode !== 'mech') { mech.clear(); comps.active = null; showBar(); return m; }
      if (!comps.def()) comps.active = null;
      mech.show(m, comps.def()?.name); snap.reset(); showBar();
      if (fitNext && mech.active) { fitNext = false; mech.fit(); }
      return this.mesh();
    },
    // Face f (planarFace) de la pièce nommée, en code : par son nom si une étape écrite avant la pièce
    // la porte (elle suit alors les paramètres), sinon son repère.
    bedCode(name, f) {
      const code = ctx.code(), d = partDefs(code).find((x) => x.name === name), all = (d ? nameable(code, ctx.journal(), d.start) : ctx.journal())?.features ?? [];
      let s = faceSketch({ features: features(name) }, f, true);
      if (!s.ref && d) { const used = stepsOf(code, d, all.map((x) => x.name)); s = faceSketch({ features: all.filter((x) => used.has(x.name)) }, f, true); }
      return s.ref && d && new RegExp(`let%feat ${s.ref[0]}\\b`).test(code.slice(0, d.start)) ? s.code : frameCode(f.frame);
    },
    // Écrit les faces d'impression choisies (nom → code ou null).
    saveBeds(beds) {
      const { changes, lost } = bedChanges(ctx.code(), beds);
      if (changes.length) ctx.write(applyChanges(ctx.code(), changes));
      if (lost.length) notify(`Ajoutez ~bed dans le code : ${lost.map((n) => `« ${n} » est ${whereMade(ctx.code(), n)}`).join(', ')}.`, true);
      return !lost.length;
    },
    bedFollowers: (name) => bedFollowers(ctx.code(), name),
    mesh() { const d = comps.def(); return d ? mech.state?.parts[mech.index(d.name)] ?? null : null; },
    reopen() { mech.open(comps.def()?.name ?? null); if (!mech.active) return; mech.fit(); },
    clear() { mech.clear(); comps.active = null; mech.selected.clear(); showBar(); },
    click(e) { if (snap.active) { snap.click(e); return; } if (dialogs.key === 'joint') return; const i = under(e); comps.select(i == null ? null : mech.state.parts[i].name, e.ctrlKey || e.metaKey); },
  };
}

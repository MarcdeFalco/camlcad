// Boîtes de dialogue de commande (à droite de la vue, comme dans un modeleur
// paramétrique) : cadre commun et modification d'une feature. Un OK écrit le code ; l'aperçu
// est dessiné par three.js en attendant. Les commandes : dialogs_*.js ; les champs : dialog_controls.js.
import { SHAPE } from './open_names.js';
import * as THREE from 'three';
import { el, KIND } from './timeline.js';
import { draggable } from './dialog_drag.js';
import { paramName } from './params.js'; import { coteLabels, stepKind } from './cote_labels.js';
import { OP_COLOR, num, row } from './dialog_controls.js';
import { withPrimitives } from './dialogs_primitives.js'; import { withExtrude } from './dialogs_extrude.js'; import { withRevolve } from './dialogs_revolve.js';
export { dimCode, OPS, BODY_OPS, num, choice, row, mm, xyz } from './dialog_controls.js';

// ---------- Cadre de dialogue ----------
export class Dialogs extends withRevolve(withExtrude(withPrimitives(class {}))) {
  // ctx : scene, insert(code, feat, op), nextIndex(), run(msg, done), edit(msg), journal(), onClose()
  constructor(ctx) {
    super(); this.ctx = ctx; this.box = document.getElementById('dialog'); this.place = draggable(this.box); this.preview = null; this.current = null;
    document.addEventListener('keydown', (e) => {
      if (this.box.hidden || e.target.closest('.cm-editor')) return;
      if (e.key === 'Escape') this.cancel();
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && !e.target.closest('.noenter')) { e.preventDefault(); this.ok(); }
    });
  }
  open(title, rows, { ok, cancel, okLabel = 'OK', cancelLabel = 'Annuler', key } = {}) {
    this.close(true);
    this.current = { ok, cancel, key };
    const okB = el('button', { className: 'primary', textContent: okLabel }); okB.onclick = () => this.ok();
    const ca = el('button', { textContent: cancelLabel }); ca.onclick = () => this.cancel();
    const head = el('div', { className: 'dhead', title: 'Glisser pour déplacer, double-clic pour remettre à sa place' }, el('span', { textContent: title }));
    this.box.replaceChildren(head, el('div', { className: 'dbody' }, ...rows), el('div', { className: 'dfoot' }, ...(cancel === false ? [] : [ca]), okB));
    this.box.hidden = false; this.place();
    const first = this.box.querySelector('input,select');
    first?.focus(); first?.select?.(); // la frappe remplace la valeur proposée
  }
  get key() { return this.box.hidden ? null : this.current?.key; }
  ok() {
    const c = this.current, fields = [...this.box.querySelectorAll('.dimfield, .numfield')].filter((i) => !i.disabled && i.offsetParent);
    const show = (i) => { i.focus(); i.select(); };
    const bad = fields.find((i) => i.classList.contains('bad') || (i.classList.contains('numfield') && i.value === ''));
    if (bad) { show(bad); this.ctx.notify(bad.dataset.low != null ? (Number(bad.dataset.low) === 0 ? 'Valeur négative : cette cote est positive ou nulle.' : `Valeur trop petite : au moins ${bad.dataset.low}.`) : bad.classList.contains('dimfield') ? bad.value.trim() === '' ? 'Champ vide ou illisible : tapez un nombre ou une expression de paramètres.' : `Cote illisible${/[a-zA-Z]/.test(bad.value) ? ` : « ${bad.value.trim()} »` : ''} : un nombre, un calcul, ou une expression des paramètres et valeurs nommées du code.` : 'Champ vide ou illisible : tapez un nombre.', true); return; }
    // Refus sans message du dialogue : on dit au moins pourquoi rien ne se passe.
    const say = this.ctx.notify; let said = false, r;
    this.ctx.notify = (...a) => { said = true; say(...a); };
    try { r = c?.ok?.(); } finally { this.ctx.notify = say; }
    if (r !== false) { this.close(); return; }
    if (!said) { const z = fields.find((i) => Number(i.value) <= 0); if (z) show(z); say('Rien à créer avec ces valeurs : une cote est nulle, négative ou hors limites, ou rien n’est choisi.', true); }
  }
  cancel() { const c = this.current; if (typeof c?.cancel === 'function') c.cancel(); this.close(); }
  close(silent) {
    this.setPreview(null);
    if (this.gizmo) { this.gizmo.dispose(); this.gizmo = null; }
    this.canvasClick = this.planePick = this.sketchPick = null;
    if (!this.box.hidden) {
      this.box.hidden = true; this.box.replaceChildren(); this.current = null;
      const x = this.ctx.onCloseExtra; this.ctx.onCloseExtra = null; x?.(); // nettoyage propre au dialogue (mesure, coupe…)
      if (!silent) this.ctx.onClose?.();
    }
  }
  setPreview(obj, color = 0x2ecc71) {
    if (this.preview) { this.ctx.scene.remove(this.preview); this.preview.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
    this.preview = obj;
    if (!obj) return;
    // Après la pièce (transparente elle aussi) : triés par distance, un aperçu dont l'origine est
    // plus loin que celle de la pièce était dessiné avant elle, puis recouvert (texte sur une face penchée).
    obj.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, flatShading: true }); o.renderOrder = 1; } });
    // Matière retirée : visible à travers la pièce (un perçage était caché dedans jusqu'à OK).
    // Elle s'arrête aussi à 1 mm de la pièce : un perçage traversant (outil de 1000 mm, qui suit la face) ne pointe pas au loin.
    const part = this.ctx.viewport?.part?.geometry, box = part && (part.boundingBox ?? (part.computeBoundingBox(), part.boundingBox));
    const clip = box && !box.isEmpty() ? [[1, 0, 0, -box.min.x], [-1, 0, 0, box.max.x], [0, 1, 0, -box.min.y], [0, -1, 0, box.max.y], [0, 0, 1, -box.min.z], [0, 0, -1, box.max.z]].map(([x, y, z, c]) => new THREE.Plane(new THREE.Vector3(x, y, z), c + 1)) : null;
    if (color === OP_COLOR.cut) obj.traverse((o) => { if (o.isMesh) { o.material.depthTest = false; o.renderOrder = 2; if (clip) o.material.clippingPlanes = clip; } });
    this.ctx.scene.add(obj);
  }

  // ---------- Modifier une feature (cotes littérales, nom, suppression) ----------
  async feature(fid, focusName) {
    const f = this.ctx.journal()?.features.find((x) => x.id === fid);
    if (!f) return;
    let r;
    try { r = await this.ctx.edit({ op: 'literals', fid }); } catch (e) { this.ctx.notify(e.message, true); return; }
    if (!r.ok) { this.ctx.notify(r.error, true); return; }
    const name = el('input', { value: f.name, spellcheck: false, className: 'noenter' });
    // Nom tapé librement (« trous de fixation ») : ramené à un identifiant OCaml, comme un paramètre.
    let last = f.name; const rename = () => { if (name.value === last) return; const n = paramName(name.value, this.ctx.codeText()); if (!n.error && SHAPE.includes(n.name)) n.error = `« ${n.name} » est déjà une fonction de Shape : choisissez un autre nom.`; if (n.error) { this.ctx.notify(n.error, true); return; } name.value = n.name; if (n.name !== last) { last = n.name; this.ctx.run({ op: 'rename', fid, name: n.name }); } };
    name.onkeydown = (e) => { if (e.key === 'Enter') rename(); }; name.onchange = rename;
    const sup = el('input', { type: 'checkbox', checked: f.suppressed });
    sup.onchange = () => this.ctx.run({ op: 'suppress', fid, on: sup.checked });
    const labels = coteLabels(r.literals, KIND[f.op] ?? f.op);
    const all = r.literals.map((l, i) => {
      const input = num(l.value, () => {}, { step: l.int ? 1 : 'any' });
      input.oninput = null;
      input.onchange = () => { const v = Number(input.value); if (input.value !== '' && Number.isFinite(v) && v !== l.value) this.ctx.run({ op: 'set_literal', fid, index: i, value: v }); };
      const { name: label, tech } = labels[i];
      const ctx = el('code', { className: 'ctx', title: l.before + l.text + l.after });
      ctx.append('…' + l.before, el('b', { textContent: l.text }), l.after + '…');
      const promote = el('button', { textContent: 'ƒx', title: 'Remplacer cette cote par un paramètre (let%param)' });
      promote.onclick = () => {
        // Nom d'un paramètre existant (proposé) : la cote s'y lie ; sinon, nouveau paramètre.
        const params = (this.ctx.journal()?.params ?? []).map((p) => p.name), list = el('datalist', { id: `params-${i}` }, ...params.map((n) => new Option(n)));
        const pn = el('input', { value: `${f.name}_${(l.label ?? '').replace(/[~?]/g, '') || 'cote' + (i + 1)}`, spellcheck: false, className: 'noenter', title: 'Nom d’un paramètre existant, ou d’un nouveau' });
        pn.setAttribute('list', list.id);
        const go = () => {
          if (params.includes(pn.value.trim())) { this.ctx.run({ op: 'use_param', fid, index: i, name: pn.value.trim() }, `cote liée à « ${pn.value.trim()} »`); return; }
          const r = paramName(pn.value, this.ctx.codeText());
          if (r.error) { this.ctx.notify(r.error, true); return; }
          this.ctx.run({ op: 'promote', fid, index: i, name: r.name }, `paramètre « ${r.name} » créé`);
        };
        pn.onkeydown = (e) => { if (e.key === 'Enter') go(); };
        const ok = el('button', { textContent: 'créer' }); ok.onclick = go;
        promote.replaceWith(el('span', { className: 'promote' }, pn, list, ok)); pn.select();
      };
      return el('div', { className: tech ? 'lit tech' : 'lit' }, row(label, input, promote), ctx);
    });
    const rows = all.filter((_, i) => !labels[i].tech), tech = all.filter((_, i) => labels[i].tech);
    this.open(`MODIFIER · ${stepKind(f).toUpperCase()}`, [
      ...(rows.length ? rows : [el('div', { className: 'hint', textContent: 'Aucune cote littérale : cette étape dépend seulement de paramètres et d’autres étapes.' })]),
      ...(tech.length ? [el('details', {}, el('summary', { textContent: `Valeurs techniques (${tech.length})` }), ...tech)] : []),
      row('Nom', name), row('Désactivée', sup),
    ], { key: 'edit:' + f.name, okLabel: 'Fermer', cancel: false, ok: () => { document.activeElement?.blur(); } }); // Entrée : la cote en cours de frappe est prise
    if (focusName) name.select();
  }

  // ---------- Paramètres (tableau) ----------
  // overrides : Map nom → valeur (essais sans recompilation) ; commit() écrit dans le code.
  // Panneau libre (mouvement d'un mécanisme…).
  panel(title, rows, key) { this.open(title, rows, { key, okLabel: 'Fermer', cancel: false }); }
}

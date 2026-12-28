// Navigateur (arbre à gauche), menu contextuel, et état partagé avec l'historique (history.js).
// Toute action devient une réécriture du code par le worker (Cad.Source_edit) : le code reste la
// seule source de vérité.
import { withHistory } from './history.js';
import { step } from './code_edit.js';

export const ICONS = {
  cube: '▣', cylinder: '◎', sphere: '●', extrude: '⬆', revolve: '↻', union: '∪',
  difference: '∖', intersection: '∩', mirror: '⇋', empty: '∅', loft: '⏢', sweep: '⤳', cavity: '⊔', rib: '◺', mesh: '△',
};
export const KIND = {
  cube: 'boîte', cylinder: 'cylindre', sphere: 'sphère', extrude: 'extrusion', revolve: 'révolution',
  union: 'union', difference: 'enlèvement', intersection: 'intersection', mirror: 'symétrie', empty: 'vide', loft: 'lissage', sweep: 'balayage', cavity: 'coque', rib: 'nervure', mesh: 'maillage',
};
// Étapes que l'éditeur écrit sous un nom parlant (« percage2 ») : leur opération (union du foret et
// de la fraisure, extrusion du congé) n'est pas ce qu'on a fait ; l'historique montre l'étape.
const STEPS = {
  percage: ['⊙', 'perçage'], conge: ['◜', 'congé'], chanfrein: ['◸', 'chanfrein'], poche: ['⊟', 'poche'], poussee: ['⇕', 'pousser / tirer'],
  coque: ['⊔', 'coque'], nervure: ['◺', 'nervure'], tuyau: ['⌇', 'tuyau'], filetage: ['⌀', 'filetage'], bossage: ['⊕', 'bossage'],
  reseau: ['⁙', 'réseau'], motif: ['⁙', 'motif de trous'], symetrie: ['⇋', 'symétrie'], texte: ['T', 'texte'], engrenage: ['⚙', 'engrenage'], ressort: ['⌇', 'ressort'],
};
const stepOf = (f) => STEPS[/^([a-z]+)\d+$/.exec(f.name)?.[1]];
export const kindOf = (f) => stepOf(f)?.[1] ?? KIND[f.op] ?? f.op;
export const iconOf = (f) => stepOf(f)?.[0] ?? ICONS[f.op] ?? '◇';
export const fmt = (x) => (Math.abs(x) >= 100 ? x.toFixed(0) : Number(x.toPrecision(4)).toString());
// Valeur d'un champ de saisie : `fmt` arrondit pour l'affichage (123.5 → 124), un champ doit montrer la cote elle-même.
export const digits = (x) => Number(Number(x).toPrecision(8)).toString();
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

class Navigator {
  // ctx : edit(msg) -> Promise ; apply(code) ; select(fid, moveCursor) ; notify(texte, erreur?) ;
  // openEdit(fid) ; openParams() ; sketchOn(plan) ; gotoLine(n) ; rollback(k|null) ; toggleOrigin() -> bool ;
  // owner(ligne) -> { id, name } de la pièce ; openPart(id)
  constructor(ctx) {
    this.ctx = ctx;
    this.bar = document.getElementById('timeline'); this.tree = document.getElementById('tree');
    this.menu = document.getElementById('ctxmenu');
    this.journal = null; this.selected = null; this.marker = null; this.doc = ''; this.sketches = []; this.feats = []; this.assembly = false; this.folders = () => [];
    this.error = null; this.empty = []; this.shownSketch = null; this.folded = new Set(); // étape en échec, étapes sans matière, esquisse montrée, pièces repliées
    this.open = new Set(['doc', 'params', 'origin', 'planes', 'bodies', 'sketches', 'mech', 'joints']);
    document.addEventListener('pointerdown', (e) => { if (!this.menu.contains(e.target)) this.hideMenu(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.hideMenu(); });
    for (const b of document.querySelectorAll('[data-tl]')) b.onclick = () => this.player(b.dataset.tl);
    this.bar.addEventListener('keydown', (e) => this.keys(e));
    const head = document.getElementById('browser-head'), side = document.getElementById('side'), KEY = 'camlcad-navigateur';
    const fold = (on) => { side.classList.toggle('nav-folded', on); head.setAttribute('aria-expanded', String(!on)); };
    try { fold(localStorage.getItem(KEY) === 'replié'); } catch { /* stockage refusé */ }
    head.onclick = () => { const on = !side.classList.contains('nav-folded'); fold(on); try { localStorage.setItem(KEY, on ? 'replié' : 'ouvert'); } catch { /* choix non gardé */ } };
  }

  // Appelé à chaque résultat : journal, sélection, nom du document, esquisses du code, mécanisme.
  update(journal, selected, info = {}) {
    this.journal = journal; this.selected = selected;
    Object.assign(this, info); this.feats = info.features ?? journal?.features ?? [];
    const n = this.count;
    if (this.marker != null && this.marker >= n) this.setMarker(null);
    this.renderBar(); this.renderTree();
  }
  // Étapes montrées : tout le journal, ou celles du composant ouvert (numéros du journal, à la suite).
  get count() { return this.feats.length ? this.feats.at(-1).id + 1 : 0; }

  bindFeature(e, f) {
    e.onclick = () => { if (e.dataset.dragged) { delete e.dataset.dragged; return; } this.ctx.select(f.id === this.selected ? null : f.id, true); };
    e.ondblclick = (ev) => { ev.preventDefault(); this.ctx.select(f.id, true); this.ctx.openEdit(f.id); };
    e.oncontextmenu = (ev) => { ev.preventDefault(); this.ctx.select(f.id, true); this.showMenu(f, ev.clientX, ev.clientY); };
  }

  // ---------- Navigateur ----------
  folder(id, label, kids, extra) {
    const li = el('li', { className: 'folder' + (this.open.has(id) ? ' open' : '') });
    const head = el('div', { className: 'row' });
    const tw = el('span', { className: 'twisty', textContent: this.open.has(id) ? '▾' : '▸' });
    head.append(tw, el('span', { className: 'icon', textContent: '▤' }), el('span', { className: 'name', textContent: label }));
    if (extra) head.append(extra);
    head.onclick = (e) => { if (e.target.closest('.eye')) return; this.open.has(id) ? this.open.delete(id) : this.open.add(id); this.renderTree(); };
    li.append(head);
    if (this.open.has(id)) li.append(el('ul', {}, ...kids));
    return li;
  }
  leaf(icon, label, { cls = '', title = '', onclick, ondblclick, onmenu, eye, sub } = {}) {
    const row = el('div', { className: 'row ' + cls, title });
    if (eye) row.append(eye); else row.append(el('span', { className: 'eye-space' }));
    row.append(el('span', { className: 'icon', textContent: icon }), el('span', { className: 'name', textContent: label }));
    if (sub) row.append(el('span', { className: 'sub', textContent: sub }));
    if (onclick) row.onclick = onclick;
    if (ondblclick) row.ondblclick = ondblclick;
    if (onmenu) row.oncontextmenu = (e) => { e.preventDefault(); onmenu(e.clientX, e.clientY); };
    return el('li', {}, row);
  }
  eye(on, title, act) {
    const b = el('button', { className: 'eye', textContent: on ? '◉' : '○', title });
    b.onclick = (e) => { e.stopPropagation(); act(); };
    return b;
  }

  renderTree() {
    const j = this.journal, kids = [];
    if (j && j.params.length)
      kids.push(this.folder('params', `Paramètres (${j.params.length})`, j.params.map((p) =>
        this.leaf('ƒ', p.name, { sub: `${fmt(p.value)}${p.unit ? ' ' + p.unit : ''}`, title: 'Ouvrir les paramètres', onclick: () => this.ctx.openParams() }))));
    const originOn = this.ctx.originVisible();
    kids.push(this.folder('origin', 'Origine', [['XY', 'Plan XY'], ['XZ', 'Plan XZ'], ['YZ', 'Plan YZ']].map(([k, label]) =>
      this.leaf('▱', label, { title: 'Nouvelle esquisse sur ce plan', onclick: () => this.ctx.sketchOn(k) })),
      this.eye(originOn, 'Afficher la grille et les axes', () => { this.ctx.toggleOrigin(); this.renderTree(); })));
    if (this.planes?.length && !this.assembly)
      kids.push(this.folder('planes', `Construction (${this.planes.length})`, this.planes.map((k) =>
        this.leaf('▱', k, { title: 'Nouvelle esquisse sur ce plan · clic droit : supprimer', onclick: () => this.ctx.sketchOn(k), onmenu: (x, y) => this.planeMenu(k, x, y) }))));
    if (this.sketches.length && !this.assembly) // ouvrir un composant pour voir les siennes
      kids.push(this.folder('sketches', `Esquisses (${this.sketches.length})`, this.sketches.map((s) =>
        this.leaf('✎', s.name, { title: 'Clic : la voir sur la pièce (pendant Extrusion : extruder ses régions) · double-clic : modifier l’esquisse', onclick: () => this.ctx.sketchClick(s), ondblclick: () => this.ctx.editSketch(s.name), onmenu: (x, y) => this.sketchMenu(s, x, y) }))));
    // Corps : les solides que rien n'utilise plus (le résultat). Leur construction est dans l'historique.
    if (j && !this.assembly) {
      const used = new Set(this.feats.flatMap((f) => f.deps)), bodies = this.feats.filter((f) => !used.has(f.id));
      const shown = this.ctx.partVisible();
      kids.push(this.folder('bodies', `Corps (${bodies.length})`, bodies.map((f, i) => {
        const li = this.leaf('⬢', /^resultat\d+$/.test(f.name) ? `Corps ${i + 1}` : f.name, {
          cls: (f.id === this.selected ? 'sel' : '') + (shown ? '' : ' off'),
          eye: this.eye(shown, shown ? 'Masquer le corps' : 'Afficher le corps', () => { this.ctx.togglePart(); this.renderTree(); }),
          title: `Solide « ${f.name} » · clic : sélectionner · double-clic : modifier la dernière étape`,
        });
        this.bindFeature(li.firstChild, f);
        return li;
      })));
    }
    kids.push(...this.folders(this));
    const doc = this.folder('doc', this.doc || 'Document', kids);
    this.tree.replaceChildren(doc);
  }

  // ---------- Menu contextuel ----------
  sketchMenu(s, x, y) {
    this.menuAt([
          ['Modifier l’esquisse', () => this.ctx.editSketch(s.name)], ['Extruder', () => this.ctx.editSketch(s.name, 'extrude')], ['Tourner (révolution)', () => this.ctx.editSketch(s.name, 'revolve')],
          ['Aller au code', () => this.ctx.gotoLine(s.line)], ['Supprimer', () => this.ctx.deleteSketch(s.name)]], x, y);
  }
  planeMenu(k, x, y) { this.menuAt([['Esquisse sur ce plan', () => this.ctx.sketchOn(k)], ['Supprimer', () => this.ctx.deletePlane(k)]], x, y); }
  showMenu(f, x, y) {
    const items = [
      ['Modifier la feature…', () => this.ctx.openEdit(f.id)],
      ['Renommer…', () => this.ctx.openEdit(f.id, true)],
      [f.suppressed ? 'Réactiver' : 'Désactiver', () => this.run({ op: 'suppress', fid: f.id, on: !f.suppressed })],
      ['Revenir avant cette étape', () => this.setMarker(f.id)],
      ...(this.ctx.sketchOf(f) ? [[`Modifier l’esquisse (${this.ctx.sketchOf(f)})`, () => this.ctx.editSketch(this.ctx.sketchOf(f))]] : []),
      ['Aller au code', () => this.ctx.select(f.id, true)],
      ['Supprimer', () => this.remove(f.id)],
    ];
    this.menuAt(items, x, y);
  }
  // Menu à la souris : [libellé, action].
  menuAt(items, x, y) {
    this.menu.replaceChildren(...items.map(([label, act]) => {
      const b = el('button', { textContent: label, className: label === 'Supprimer' ? 'danger' : '' });
      b.onclick = () => { this.hideMenu(); act(); };
      return b;
    }));
    this.menu.hidden = false;
    const r = this.menu.getBoundingClientRect();
    this.menu.style.left = Math.min(x, innerWidth - r.width - 4) + 'px';
    this.menu.style.top = Math.min(y, innerHeight - r.height - 4) + 'px';
  }
  hideMenu() { this.menu.hidden = true; }

  remove(fid) {
    const f = this.journal?.features[fid];
    if (f) this.run({ op: 'delete', fid }, `« ${f.name} » supprimée (Ctrl+Z dans le code pour annuler)`);
  }

  // Envoie une réécriture ; applique le code rendu, ou affiche le refus.
  async run(msg, done) {
    let r;
    try { r = await this.ctx.edit(msg); } catch (e) { this.ctx.notify(e.message, true); return null; }
    if (!r.ok) { this.ctx.notify(r.error, true); return null; }
    if (r.code != null) { this.ctx.apply(r.code); if (done) this.ctx.notify(done, false); }
    return r;
  }
}
export class Timeline extends withHistory(Navigator) {}

// ---------- Utilitaires de l'éditeur ----------

// Remplace le code en ne touchant que la partie modifiée (curseur et historique préservés).
export function replaceCode(view, code) {
  const old = view.state.doc.toString();
  let a = 0; while (a < old.length && a < code.length && old[a] === code[a]) a++;
  let z = 0; while (z < old.length - a && z < code.length - a && old[old.length - 1 - z] === code[code.length - 1 - z]) z++;
  view.dispatch({ changes: { from: a, to: old.length - z, insert: code.slice(a, code.length - z) }, annotations: step }); // une commande, un « Annuler », même deux commandes coup sur coup
}

let noticeTimer = null;
// keep : erreur du code, affichée jusqu'à sa correction (clearKept) ; les autres messages s'effacent.
export function notify(text, isError, keep = false) {
  const n = document.getElementById('notice');
  n.dataset.keep = keep ? '1' : '';
  n.textContent = text; n.className = isError ? 'err' : ''; n.hidden = false;
  clearTimeout(noticeTimer); if (!keep) noticeTimer = setTimeout(() => { n.hidden = true; }, isError ? 7000 : 3500);
}
export function clearKept() { const n = document.getElementById('notice'); if (n.dataset.keep) { n.hidden = true; n.dataset.keep = ''; } }

// STL binaire d'un maillage {vertices, triangles}.
export function stlBlob({ vertices: v, triangles: t }) {
  // Sans les triangles réduits à une arête une fois les sommets arrondis en float32 (comme Cad_export.Stl).
  const f = Float32Array.from(v), at = (i) => `${f[3 * i] + 0},${f[3 * i + 1] + 0},${f[3 * i + 2] + 0}`;
  t = Array.from({ length: t.length / 3 }, (_, i) => [t[3 * i], t[3 * i + 1], t[3 * i + 2]]).filter((q) => { const [a, b, c] = q.map(at); return a !== b && b !== c && c !== a; }).flat();
  // Avec les normales : sans elles, une pièce aux cotes rondes n'a aucun octet > 127 en tête et
  // PrusaSlicer la prend pour un STL texte, illisible.
  const n = t.length / 3, buf = new ArrayBuffer(84 + 50 * n), dv = new DataView(buf);
  dv.setUint32(80, n, true);
  for (let i = 0; i < n; i++) {
    const o = 84 + 50 * i;
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((x) => v[3 * t[3 * i + k] + x])), u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
    const nrm = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...nrm) || 1;
    nrm.forEach((x, k) => dv.setFloat32(o + 4 * k, x / l, true));
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) dv.setFloat32(o + 12 + 12 * k + 4 * c, v[3 * t[3 * i + k] + c], true);
  }
  return new Blob([buf], { type: 'model/stl' });
}

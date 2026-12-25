// Export STL et 3MF. Une pièce faite de plusieurs corps séparés (une bouteille et son bouchon)
// s'exporte en un STL par corps ou en un seul fichier ; en 3MF, en un seul objet (corps à leur
// place : un trancheur repose chaque objet sur le plateau) ou un objet par corps, côte à côte.
// Les pièces d'un assemblage gardent leur couleur : un filament par couleur, lu par PrusaSlicer ou
// par OrcaSlicer et Bambu Studio (leurs écritures diffèrent, voir src/export/threemf.mli).
import * as THREE from 'three';
import { el, fmt, stlBlob } from './timeline.js';
import { choice, row } from './dialogs.js';
import { massProps } from './inspect.js';

const size = (b) => { const s = new THREE.Box3().setFromArray(b.vertices).getSize(new THREE.Vector3()); return s.toArray().map((x) => fmt(Math.round(x * 10) / 10)).join(' × '); };

// Trancheur et filaments : gardés d'une séance à l'autre.
const KEY = 'camlcad-3mf';
const prefs = () => { try { return { slicer: 'prusa', mono: false, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { slicer: 'prusa', mono: false }; } };
const keep = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* stockage plein */ } };
const hex = (c) => (c ? `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}` : null);

// ctx : worker, viewport, dialogs, download(blob, ext, nom), name(), mesh(), notify, highlight() (remet la sélection),
// parts() (pièces d'un assemblage affiché en entier, à leur place, avec leur couleur ; null sinon), assembly() (de même, composant ouvert ou non)
export class Exporter {
  constructor(ctx) { this.ctx = ctx; }
  stl() {
    const parts = this.ctx.parts?.();
    if (parts) { this.choose(parts.map((p) => ({ ...p, volume: massProps(p).volume }))); return; }
    this.want = 'stl'; this.ctx.worker.postMessage({ kind: 'bodies', id: 0 });
  }
  threemf() {
    const parts = this.ctx.assembly?.() ?? this.ctx.parts?.(); // un composant ouvert (incrustation) : le 3MF reste l'assemblage, en couleurs
    if (parts) { this.choose3mf(parts.map((p) => ({ ...p, volume: massProps(p).volume }))); return; }
    this.want = '3mf'; this.ctx.worker.postMessage({ kind: 'bodies', id: 0 });
  }
  // layout : 'place', 'groups' (pièces encastrées ensemble) ou 'flat'
  // more : down (direction du monde à poser), copies et gap (exemplaires en grille), pièces en place ; width (largeur des rangées)
  send3mf(layout, more = {}) { this.ctx.worker.postMessage({ kind: 'export3mf', id: 0, layout, ...prefs(), ...more, overrides: [] }); }
  // Réponse du worker : rend vrai si le message était pour l'export.
  onMessage(m) {
    if (m.kind === 'bodies') { if (this.want === '3mf') this.choose3mf(m.bodies); else this.choose(m.bodies); return true; }
    if (m.kind !== 'export3mf') return false;
    this.ctx.download(new Blob([m.data], { type: 'model/3mf' }), '3mf');
    return true;
  }
  whole() { this.ctx.download(stlBlob(this.ctx.mesh()), 'stl'); }
  one(b, i) { this.ctx.download(stlBlob(b), 'stl', `${this.ctx.name()}-${b.name ?? `corps${i + 1}`}`); }
  choose(bodies) {
    if (!this.ctx.mesh()) return;
    if (bodies.length < 2) { this.whole(); return; }
    const P = { files: 'each' };
    this.dialog('STL', bodies, row('Fichiers', Object.assign(choice({ each: 'Un par corps', one: 'Un seul pour tout' }, P.files, (v) => { P.files = v; }), { id: 'export-files' })),
      // Espacés : un navigateur ignore des téléchargements lancés au même instant.
      () => { if (P.files === 'one') this.whole(); else bodies.forEach((b, i) => setTimeout(() => this.one(b, i), 250 * i)); });
  }
  choose3mf(bodies) {
    if (bodies.length < 2) { this.send3mf('place'); return; }
    const P = prefs(), mech = bodies[0].name != null, w = mech ? 'pièce' : 'corps'; let layout = 'place';
    const layouts = { place: mech ? 'Un seul, pièces à leur place' : 'Un seul, corps à leur place', ...(mech && bodies.some((b) => b.fixed) ? { groups: 'Un par groupe encastré, côte à côte' } : {}), flat: `Un par ${w}, côte à côte` };
    const colors = [...new Map(bodies.map((b) => [hex(b.color), null])).keys()];
    const list = el('div', { id: 'export-filaments', className: 'filaments' });
    const show = () => list.replaceChildren(...(P.mono ? [] : colors).map((c, i) => el('span', { className: 'chip', title: bodies.filter((b) => hex(b.color) === c).map((b) => b.name).join(', ') }, Object.assign(el('i'), { style: `background:${c ?? '#8c9aa8'}` }), `${i + 1}`)));
    show();
    this.dialog('3MF', bodies, [
      row('Objets', Object.assign(choice(layouts, layout, (v) => { layout = v; }), { id: 'export-layout' })),
      ...(colors.length > 1 ? [row('Filaments', Object.assign(choice({ colors: `Un par couleur (${colors.length})`, mono: 'Un seul' }, P.mono ? 'mono' : 'colors', (v) => { P.mono = v === 'mono'; show(); }), { id: 'export-colors' })), list] : []),
      row('Trancheur', Object.assign(choice({ prusa: 'PrusaSlicer', orca: 'OrcaSlicer, Bambu Studio' }, P.slicer, (v) => { P.slicer = v; }), { id: 'export-slicer' }))],
    () => { keep(P); this.send3mf(layout); });
  }
  // Dialogue commun : les corps (survol : surlignés dans la vue ; bouton : ce corps seul, en STL), les réglages, Exporter.
  dialog(format, bodies, settings, ok) {
    const d = this.ctx.dialogs, vp = this.ctx.viewport;
    const list = el('ul', { id: 'export-bodies', className: 'picklist' }, ...bodies.map((b, i) => {
      const alone = el('button', { textContent: 'STL', title: `Exporter seulement ${b.name ? `« ${b.name} »` : `le corps ${i + 1}`}` });
      alone.onclick = () => this.one(b, i);
      const li = el('li', {}, el('span', { textContent: `${b.name ?? `Corps ${i + 1}`} : ${size(b)} mm, ${fmt(Math.round(b.volume / 10) / 100)} cm³ ` }), alone);
      li.onmouseenter = () => vp.setHighlight(b); li.onmouseleave = () => vp.setHighlight(null);
      return li;
    }));
    d.open(`EXPORT ${format}`, [el('div', { className: 'hint', textContent: bodies[0].name ? `L’assemblage compte ${bodies.length} pièces, ${format === 'STL' ? 'chacune à imprimer à part' : 'en plusieurs couleurs si le trancheur a plusieurs filaments'}.` : `La pièce compte ${bodies.length} corps séparés.` }), ...[settings].flat(), list], { key: `export${format.toLowerCase()}`, okLabel: 'Exporter', ok });
    d.ctx.onCloseExtra = () => { vp.setHighlight(null); this.ctx.highlight?.(); };
  }
}

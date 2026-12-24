// Export STL et 3MF. Une pièce faite de plusieurs corps séparés (une bouteille et son bouchon)
// s'exporte en un STL par corps ou en un seul fichier ; en 3MF, en un seul objet (corps à leur
// place : un trancheur repose chaque objet sur le plateau) ou un objet par corps, côte à côte.
import * as THREE from 'three';
import { el, fmt, stlBlob } from './timeline.js';
import { choice, row } from './dialogs.js';
import { massProps } from './inspect.js';

const size = (b) => { const s = new THREE.Box3().setFromArray(b.vertices).getSize(new THREE.Vector3()); return s.toArray().map((x) => fmt(Math.round(x * 10) / 10)).join(' × '); };

// ctx : worker, viewport, dialogs, download(blob, ext, nom), name(), mesh(), notify, highlight() (remet la sélection),
// parts() (pièces d'un assemblage affiché en entier, à leur place ; null sinon)
export class Exporter {
  constructor(ctx) { this.ctx = ctx; }
  stl() {
    const parts = this.ctx.parts?.();
    if (parts) { this.choose(parts.map((p) => ({ ...p, volume: massProps(p).volume }))); return; }
    this.want = 'stl'; this.ctx.worker.postMessage({ kind: 'bodies', id: 0 });
  }
  threemf() { this.want = '3mf'; this.ctx.worker.postMessage({ kind: 'bodies', id: 0 }); } // aucun corps pour un mécanisme
  send3mf(flat) { this.ctx.worker.postMessage({ kind: 'export3mf', id: 0, flat, overrides: [] }); }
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
    if (bodies.length < 2) { this.send3mf(false); return; }
    const P = { layout: 'place' };
    this.dialog('3MF', bodies, row('Objets', Object.assign(choice({ place: 'Un seul, corps à leur place', flat: 'Un par corps, côte à côte' }, P.layout, (v) => { P.layout = v; }), { id: 'export-layout' })),
      () => this.send3mf(P.layout === 'flat'));
  }
  // Dialogue commun : les corps (survol : surlignés dans la vue ; bouton : ce corps seul, en STL), un réglage, Exporter.
  dialog(format, bodies, setting, ok) {
    const d = this.ctx.dialogs, vp = this.ctx.viewport;
    const list = el('ul', { id: 'export-bodies', className: 'picklist' }, ...bodies.map((b, i) => {
      const alone = el('button', { textContent: 'STL', title: `Exporter seulement ${b.name ? `« ${b.name} »` : `le corps ${i + 1}`}` });
      alone.onclick = () => this.one(b, i);
      const li = el('li', {}, el('span', { textContent: `${b.name ?? `Corps ${i + 1}`} : ${size(b)} mm, ${fmt(Math.round(b.volume / 10) / 100)} cm³ ` }), alone);
      li.onmouseenter = () => vp.setHighlight(b); li.onmouseleave = () => vp.setHighlight(null);
      return li;
    }));
    d.open(`EXPORT ${format}`, [el('div', { className: 'hint', textContent: bodies[0].name ? `L’assemblage compte ${bodies.length} pièces, chacune à imprimer à part.` : `La pièce compte ${bodies.length} corps séparés.` }), setting, list], { key: `export${format.toLowerCase()}`, okLabel: 'Exporter', ok });
    d.ctx.onCloseExtra = () => { vp.setHighlight(null); this.ctx.highlight?.(); };
  }
}

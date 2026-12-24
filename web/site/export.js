// Export STL et 3MF. Une pièce faite de plusieurs corps séparés (une bouteille et son bouchon)
// s'exporte en un STL par corps, ou en un seul fichier ; en 3MF, chaque corps est un objet.
import * as THREE from 'three';
import { el, fmt, stlBlob } from './timeline.js';
import { choice, row } from './dialogs.js';

const size = (b) => { const s = new THREE.Box3().setFromArray(b.vertices).getSize(new THREE.Vector3()); return s.toArray().map((x) => fmt(Math.round(x * 10) / 10)).join(' × '); };

// ctx : worker, viewport, dialogs, download(blob, ext, nom), name(), mesh(), notify, highlight() (remet la sélection)
export class Exporter {
  constructor(ctx) { this.ctx = ctx; }
  stl() { this.ctx.worker.postMessage({ kind: 'bodies', id: 0 }); }
  threemf() { this.ctx.worker.postMessage({ kind: 'export3mf', id: 0 }); }
  // Réponse du worker : rend vrai si le message était pour l'export.
  onMessage(m) {
    if (m.kind === 'bodies') { this.choose(m.bodies); return true; }
    if (m.kind !== 'export3mf') return false;
    this.ctx.download(new Blob([m.data], { type: 'model/3mf' }), '3mf');
    if (m.objects > 1) this.ctx.notify(`3MF exporté : ${m.objects} objets séparés.`);
    return true;
  }
  whole() { this.ctx.download(stlBlob(this.ctx.mesh()), 'stl'); }
  one(b, i) { this.ctx.download(stlBlob(b), 'stl', `${this.ctx.name()}-corps${i + 1}`); }
  choose(bodies) {
    if (!this.ctx.mesh()) return;
    if (bodies.length < 2) { this.whole(); return; }
    const d = this.ctx.dialogs, vp = this.ctx.viewport, P = { files: 'each' };
    const list = el('ul', { id: 'export-bodies', className: 'picklist' }, ...bodies.map((b, i) => {
      const alone = el('button', { textContent: 'STL', title: `Exporter seulement le corps ${i + 1}` });
      alone.onclick = () => this.one(b, i);
      const li = el('li', {}, el('span', { textContent: `Corps ${i + 1} : ${size(b)} mm, ${fmt(Math.round(b.volume / 10) / 100)} cm³ ` }), alone);
      li.onmouseenter = () => vp.setHighlight(b); li.onmouseleave = () => vp.setHighlight(null);
      return li;
    }));
    d.open('EXPORT STL', [
      el('div', { className: 'hint', textContent: `La pièce compte ${bodies.length} corps séparés.` }),
      row('Fichiers', Object.assign(choice({ each: 'Un par corps', one: 'Un seul pour tout' }, P.files, (v) => { P.files = v; }), { id: 'export-files' })),
      list,
    ], {
      key: 'exportstl', okLabel: 'Exporter',
      // Espacés : un navigateur ignore des téléchargements lancés au même instant.
      ok: () => { if (P.files === 'one') this.whole(); else bodies.forEach((b, i) => setTimeout(() => this.one(b, i), 250 * i)); },
    });
    d.ctx.onCloseExtra = () => { vp.setHighlight(null); this.ctx.highlight?.(); };
  }
}

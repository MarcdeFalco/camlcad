// Impression 3D d'un assemblage, « pièces à plat » : le plateau affiché est celui de l'export 3MF ;
// un clic pose une pièce sur sa face, le choix s'écrit dans le code (Part.make ~bed).
import { el } from './timeline.js';
import { choice, row } from './dialogs.js';
import { planarFace } from './planes.js';
import { bestFace, groupMesh, layPlate, rigidGroups } from './print_plate.js';

export class PrintBeds {
  // À l'ouverture : les pièces, leur face actuelle ; le plateau d'emblée si une face est déjà choisie.
  startBeds() {
    this.loadBeds(); this.chosen = new Map(); // nom → code du repère, ou null (comme dessinée)
    this.layout = !this.parts?.some((p) => p.bed) ? 'place' : this.links.some((l) => l.kind === 'fixed') ? 'groups' : 'flat';
  }
  loadBeds() { const a = this.ctx.assembly?.() ?? null; this.parts = a?.parts ?? null; this.links = a?.links ?? []; this.downs = this.parts?.map((p) => p.bed) ?? []; }
  get plated() { return this.parts != null && this.layout !== 'place'; }
  groups() { return this.layout === 'groups' ? rigidGroups(this.parts.length, this.links) : this.parts.map((_, i) => [i]); }
  width() { return Math.min(200, this.bed()[1] - 10); }
  platedMesh() { const m = layPlate(this.parts, this.groups(), this.downs, { width: this.width() }); return { ...m, one: m }; }

  bedRows() {
    if (!this.parts) return [];
    const fixed = this.links.some((l) => l.kind === 'fixed');
    const button = (textContent, title, onclick) => Object.assign(el('button', { textContent, title }), { onclick });
    return [
      row('Disposition', Object.assign(choice({ place: 'Pièces en place', ...(fixed ? { groups: 'À plat, un objet par groupe encastré' } : {}), flat: 'À plat, un objet par pièce' }, this.layout, (v) => { this.layout = v; this.update(); }), { id: 'print-layout' })),
      el('div', { id: 'print-beds', className: 'row' },
        button('Proposer les faces', 'Pour chaque pièce : le plus d’appui, le moins de surplombs', () => this.proposeBeds()),
        button('Comme dessinées', 'Oublier les faces choisies', () => { this.parts.forEach((p, i) => { if (this.downs[i]) { this.downs[i] = null; this.chosen.set(p.name, null); } }); this.update(); })),
      el('div', { id: 'print-beds-info', className: 'hint' }),
    ];
  }
  showBeds() {
    const copies = document.getElementById('print-copies-row'); if (copies) copies.hidden = this.plated;
    const box = document.getElementById('print-beds'), info = document.getElementById('print-beds-info'); if (!info) return;
    box.hidden = info.hidden = !this.plated;
    const names = this.parts.filter((_, i) => this.downs[i]).map((p) => p.name);
    info.textContent = names.length ? `Posées sur une face choisie : ${names.join(', ')}. Les autres : comme dessinées.` : 'Toutes les pièces sont comme dessinées.';
  }

  // Pose la pièce i sur la face de son triangle t ; ses copies suivent, le reste de son groupe aussi.
  setBed(i, t, group) {
    const p = this.parts[i], f = planarFace(p, t), n = f.plane.n;
    for (const k of group) if (k !== i && this.downs[k]) { this.downs[k] = null; this.chosen.set(this.parts[k].name, null); }
    if (this.downs[i]?.distanceTo(n) < 1e-4) return;
    this.downs[i] = n.clone(); this.chosen.set(p.name, this.ctx.asm().bedCode(p.name, f));
    for (const name of this.ctx.asm().bedFollowers(p.name)) { const k = this.parts.findIndex((q) => q.name === name); if (k >= 0) { this.downs[k] = n.clone(); this.chosen.delete(name); } }
  }
  pickBed(k) {
    const [i, t] = this.lastO.tri(k);
    this.setBed(i, t, this.groups().find((g) => g.includes(i))); this.update(false);
  }
  proposeBeds() {
    for (const g of this.groups()) {
      const m = groupMesh(this.parts, g), t = m.triangles.length ? bestFace(m) : null;
      if (t != null) { const [i, u] = m.tri(t); this.setBed(i, u, g); }
      else for (const i of g) if (this.downs[i]) { this.downs[i] = null; this.chosen.set(this.parts[i].name, null); }
    }
    this.update();
  }
  // Écrit les choix dans le code ; vrai s'il y en avait.
  saveBeds() { const some = this.chosen?.size > 0; if (some) this.ctx.asm().saveBeds(this.chosen); this.chosen = new Map(); return some; }
  // Le 3MF part du modèle évalué : les choix y passent d'abord par le code.
  async exportPlate() {
    const layout = this.layout === 'groups' ? 'groups' : 'flat';
    if (this.saveBeds()) {
      if (!await this.ctx.settled()) return;
      if (this.active) { this.loadBeds(); this.update(); }
    }
    this.ctx.export3mf(layout, { width: this.width() });
  }
}

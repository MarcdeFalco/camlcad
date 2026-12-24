// Atelier de mise en plan (Black Book ch. 11, Drawing) : une feuille à la place de la vue 3D,
// comme l'espace « Dessin » de Fusion. Outils : vue de base (orientation, style, échelle,
// clic pour la poser), vue projetée (clic sur une vue puis à côté), coupe, repères de centre,
// cote (cercle : Ø ou R ; deux éléments : distance ; une arête : longueur ; clic pour poser),
// sélection (glisser une vue ou une cote, Suppr). Cartouche, format, export SVG et PDF.
import { el } from './timeline.js';
import { ORIENTS, SCALES, SIZES, scaleText, newSheet, baseView, projectedView, sectionView, render, geomOf, autoScale, autoSheet, removeView } from './drawing_sheet.js';
import { refOf, modeFor, measure } from './drawing_dims.js';
import { svgToPdf } from './drawing_pdf.js';
import { center, project } from './drawing_geom.js';

const TOOLS = [['sel', 'Sélection', '↖'], ['base', 'Vue de base', '▭'], ['proj', 'Vue projetée', '⊞'], ['cut', 'Coupe', '⊟'], ['marks', 'Repères de centre', '⊕'], ['dim', 'Cote', '↔'], ['bom', 'Nomenclature', '☰']];
const r2 = (x) => Math.round(x * 100) / 100;

const KEY = 'camlcad-plan:';
const stored = (name) => { try { return JSON.parse(localStorage.getItem(KEY + name) ?? 'null'); } catch { return null; } };
// Vrai si une mise en plan est gardée sous ce nom de document.
export const hasSheet = (name) => !!stored(name)?.views?.length;

export class DrawingWorkspace {
  // ctx : mesh(), name(), download(blob, ext, name), notify(msg, err)
  constructor(ctx) {
    window.camlcadDrawing = this; this.ctx = ctx; this.sheets = new Map(); this.tool = 'sel'; this.opts = { orient: 'face', style: 'hidden', scale: 'auto' };
    this.box = el('div', { id: 'drawing-ws', hidden: true });
    const bar = el('div', { className: 'dws-bar' }, ...TOOLS.map(([k, name, ic]) => (() => { const b = el('button', { className: 'dws-tool', title: name, onclick: () => this.setTool(k) }, el('i', { textContent: ic }), name); b.dataset.dtool = k; return b; })()),
      el('span', { className: 'spacer' }),
      Object.assign(el('button', { textContent: 'Plan automatique', title: 'Face, dessus, gauche et isométrique, à l’échelle qui tient' }), { onclick: () => this.auto() }),
      Object.assign(el('button', { textContent: 'SVG', title: 'Télécharger la feuille en SVG (mm, à l’échelle)' }), { onclick: () => this.export('svg') }),
      Object.assign(el('button', { textContent: 'PDF', title: 'Télécharger la feuille en PDF vectoriel, à l’échelle' }), { onclick: () => this.export('pdf') }),
      Object.assign(el('button', { className: 'primary', textContent: 'Fermer la mise en plan' }), { onclick: () => this.close() }));
    this.panel = el('aside', { className: 'dws-panel' });
    this.area = el('div', { className: 'dws-sheet' });
    this.box.append(bar, el('div', { className: 'dws-body' }, this.panel, this.area));
    document.body.append(this.box);
    this.area.addEventListener('pointermove', (e) => this.move(e));
    this.area.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointerup', () => { if (this.drag) { this.drag = null; this.save(); this.draw(); } });
    document.addEventListener('keydown', (e) => {
      if (this.box.hidden || e.target.closest('input,select,textarea')) return;
      if (e.key === 'Escape') { if (this.pick?.length || this.parent || this.cutAt) { this.pick = []; this.parent = this.cutAt = null; this.hover(''); this.setHint(); } else this.setTool('sel'); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel) { this.remove(); e.preventDefault(); }
    });
  }
  get active() { return !this.box.hidden; }
  get sheet() {
    const k = this.ctx.name();
    if (!this.sheets.has(k)) {
      this.sheets.set(k, stored(k) ?? newSheet(k));
    }
    return this.sheets.get(k);
  }
  // Document renommé : sa feuille le suit (elle est gardée sous le nom du document).
  renamed(from, to) {
    if (from === to) return;
    const s = this.sheets.get(from) ?? stored(from); if (!s?.views.length) return;
    if (s.title.name === from) s.title.name = to;
    this.sheets.delete(from); this.sheets.set(to, s);
    try { localStorage.removeItem(KEY + from); localStorage.setItem(KEY + to, JSON.stringify(s)); } catch { /* stockage plein */ }
  }
  save() { try { localStorage.setItem(KEY + this.ctx.name(), JSON.stringify(this.sheet)); } catch { /* stockage plein */ } }

  open() {
    const m = this.ctx.mesh();
    if (!m || !m.triangles.length) { this.ctx.notify('Pas de pièce.', true); return; }
    this.mesh = m; this.sel = null; this.pick = []; this.parent = null;
    this.box.style.top = `${document.getElementById('appbar').getBoundingClientRect().bottom}px`;
    this.box.hidden = false;
    if (!this.sheet.views.length) this.setTool('base'); else this.setTool('sel');
  }
  close() { this.box.hidden = true; this.save(); }

  setTool(t) {
    this.tool = t; this.pick = []; this.parent = this.cutAt = null;
    for (const b of this.box.querySelectorAll('.dws-tool')) b.classList.toggle('on', b.dataset.dtool === t);
    this.drawPanel(); this.draw();
  }
  hint() {
    return { sel: 'Cliquez une vue ou une cote pour la sélectionner ; glissez pour la déplacer ; Suppr l’efface.',
      base: 'Choisissez l’orientation, puis cliquez sur la feuille pour poser la vue.',
      proj: this.parent ? 'Cliquez à côté : à droite la vue de gauche, dessous la vue de dessus, en diagonale une isométrique. Échap pour finir.' : 'Cliquez la vue de départ.',
      cut: this.cutAt ? 'Cliquez dessous, dessus ou à côté pour poser la coupe.' : 'Cliquez dans une vue, là où passe le plan de coupe (trait horizontal ; Maj : vertical).',
      marks: 'Cliquez une vue : croix sur les centres des cercles, cercle primitif des réseaux de trous.',
      bom: 'Cliquez sur la feuille : coin haut gauche de la nomenclature ; les bulles se posent sur la vue la plus proche.',
      dim: this.pick.length ? 'Cliquez un second élément, ou la feuille pour poser la cote.' : 'Cliquez un cercle (Ø, R), une arête (longueur), ou deux éléments (distance).' }[this.tool];
  }
  drawPanel() {
    const S = this.sheet, rows = [el('div', { className: 'dws-hint', id: 'dws-hint', textContent: this.hint() })];
    const sel = (id, label, opts, val, on) => { const s = el('select', { id }, ...opts.map(([v, t]) => el('option', { value: v, textContent: t, selected: String(v) === String(val) }))); s.onchange = () => on(s.value); return el('label', { className: 'dws-row' }, el('span', { textContent: label }), s); };
    if (this.tool === 'base') {
      rows.push(sel('dws-orient', 'Orientation', Object.entries(ORIENTS).map(([k, o]) => [k, o.name]), this.opts.orient, (v) => { this.opts.orient = v; }),
        sel('dws-style', 'Style', [['hidden', 'Arêtes visibles et cachées'], ['visible', 'Arêtes visibles']], this.opts.style, (v) => { this.opts.style = v; }));
      if (!S.views.length) rows.push(sel('dws-scale', 'Échelle', [['auto', 'Automatique'], ...SCALES.map((k) => [k, scaleText(k)])], this.opts.scale, (v) => { this.opts.scale = v; }));
    }
    rows.push(el('h4', { textContent: 'Feuille' }),
      sel('dws-size', 'Format', Object.keys(SIZES).map((k) => [k, `${k} paysage`]), S.size, (v) => { S.size = v; this.save(); this.draw(); }));
    if (S.views.length) rows.push(sel('dws-sheet-scale', 'Échelle', SCALES.map((k) => [k, scaleText(k)]), S.scale, (v) => { S.scale = +v; this.save(); this.draw(); }));
    rows.push(el('h4', { textContent: 'Cartouche' }));
    for (const [k, label] of [['name', 'Titre'], ['material', 'Matière'], ['author', 'Auteur'], ['date', 'Date']]) {
      const i = el('input', { id: `dws-${k}`, value: S.title[k] ?? '' }); i.oninput = () => { S.title[k] = i.value; this.save(); this.draw(); };
      rows.push(el('label', { className: 'dws-row' }, el('span', { textContent: label }), i));
    }
    this.panel.replaceChildren(...rows);
  }
  setHint() { const h = this.panel.querySelector('#dws-hint'); if (h) h.textContent = this.hint(); }

  draw() {
    if (!this.active) return;
    const r = render(this.sheet, this.mesh, { sel: this.sel });
    this.R = r;
    this.area.innerHTML = r.svg.replace('<svg ', '<svg class="dws-main" ') + `<svg class="dws-over" viewBox="0 0 ${SIZES[this.sheet.size].join(' ')}"></svg>`;
    this.svg = this.area.querySelector('.dws-main'); this.over = this.area.querySelector('.dws-over');
  }
  hover(html) { if (this.over) this.over.innerHTML = html; }
  at(e) { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(this.svg.getScreenCTM().inverse()); return [p.x, p.y]; }
  viewAt([X, Y]) {
    for (const V of [...this.R.views.values()].reverse()) { const [a, b, c, d] = V.rect; if (X >= a - 4 && X <= c + 4 && Y >= b - 4 && Y <= d + 4) return V; }
    return null;
  }
  // Élément accrochable sous le curseur : sommet, cercle, arête (tolérances en mm de feuille).
  snapAt(V, [X, Y]) {
    const s = V.scale, [x, y] = V.fromSheet(X, Y), tol = 1.6 / s;
    let best = null, bd = Infinity;
    const P = (p) => project(V.g.cam, p);
    for (const p of V.S.pts) { const q = P(p), d = Math.hypot(q[0] - x, q[1] - y); if (d < tol && d < bd) { bd = d; best = { k: 'p', el: p }; } }
    if (best) return best;
    for (const c of V.S.circles) { const d = Math.abs(Math.hypot(c.c[0] - x, c.c[1] - y) - c.r); if (d < tol && d < bd) { bd = d; best = { k: 'c', el: c }; } }
    if (best) return best;
    for (const e of V.S.edges) {
      const a = [e[0], e[1]], b = [e[2], e[3]], ab = [b[0] - a[0], b[1] - a[1]], L = ab[0] ** 2 + ab[1] ** 2;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / L)), d = Math.hypot(a[0] + t * ab[0] - x, a[1] + t * ab[1] - y);
      if (d < tol * 0.8 && d < bd) { bd = d; best = { k: 'e', el: e }; }
    }
    return best;
  }
  snapSVG(V, sn) {
    if (!sn) return '';
    if (sn.k === 'p') { const [X, Y] = V.toSheet(...project(V.g.cam, sn.el)); return `<circle class="snap" cx="${r2(X)}" cy="${r2(Y)}" r="1" fill="#1f6feb"/>`; }
    if (sn.k === 'c') { const [X, Y] = V.toSheet(...sn.el.c); return `<circle class="snap" cx="${r2(X)}" cy="${r2(Y)}" r="${r2(sn.el.r * V.scale)}" fill="none" stroke="#1f6feb" stroke-width="0.6"/>`; }
    const [a, b] = V.toSheet(sn.el[0], sn.el[1]), [c, d] = V.toSheet(sn.el[2], sn.el[3]);
    return `<line class="snap" x1="${r2(a)}" y1="${r2(b)}" x2="${r2(c)}" y2="${r2(d)}" stroke="#1f6feb" stroke-width="0.7"/>`;
  }
  footprint(eye, up, style) { // boîte de la vue, en mm de feuille, centrée
    const g = geomOf(this.mesh, { eye, up, style, cut: null }), s = this.sheet.scale ?? (this.opts.scale === 'auto' ? autoScale(this.mesh, this.sheet.size) : +this.opts.scale);
    return [(g.box[2] - g.box[0]) * s, (g.box[3] - g.box[1]) * s];
  }
  rectSVG([X, Y], [w, h]) { return `<rect class="ghost" x="${r2(X - w / 2)}" y="${r2(Y - h / 2)}" width="${r2(w)}" height="${r2(h)}" fill="rgba(31,111,235,.08)" stroke="#1f6feb" stroke-width="0.3" stroke-dasharray="2 1"/>`; }

  move(e) {
    if (!this.svg) return;
    const q = this.at(e), S = this.sheet;
    if (this.drag) {
      const d = this.drag, dx = q[0] - d.q[0], dy = q[1] - d.q[1];
      if (d.view) { const v = S.views.find((w) => w.id === d.view); const kids = S.views.filter((w) => w.parent === v.id || w === v); for (const w of kids) { if (w === v || w.align !== 'h') w.y = d.orig.get(w.id)[1] + dy; if (w === v || w.align !== 'v') w.x = d.orig.get(w.id)[0] + dx; } }
      if (d.dim) { const m = S.dims.find((x) => x.id === d.dim); m.off = [d.off[0] + dx, d.off[1] + dy]; }
      this.draw(); return;
    }
    const V = this.viewAt(q);
    if (this.tool === 'base') { const o = ORIENTS[this.opts.orient]; this.hover(this.rectSVG(q, this.footprint(o.eye, o.up, this.opts.style))); return; }
    if (this.tool === 'proj' && this.parent) {
      const p = S.views.find((v) => v.id === this.parent), o = projOf(p, q);
      this.hover(this.rectSVG(o.at, this.footprint(o.eye, o.up, p.style))); return;
    }
    if (this.tool === 'cut' && this.cutAt) { const p = S.views.find((v) => v.id === this.cutAt.view), o = projOf(p, q); if (o.align) this.hover(this.rectSVG(o.at, this.footprint(o.eye, o.up, 'visible'))); return; }
    if (this.tool === 'dim') {
      const W = this.pick.length ? this.R.views.get(this.pick[0].view) : V;
      let h = W ? this.snapSVG(W, this.snapAt(W, q)) : '';
      if (this.pick.length && W) h += this.pick.map((p) => this.snapSVG(W, p.sn)).join('');
      this.hover(h); return;
    }
    if (['proj', 'cut', 'marks', 'sel'].includes(this.tool) && V) { const [a, b, c, d] = V.rect; this.hover(`<rect class="vhover" x="${r2(a - 3)}" y="${r2(b - 3)}" width="${r2(c - a + 6)}" height="${r2(d - b + 6)}" fill="none" stroke="#1f6feb" stroke-width="0.25"/>`); return; }
    this.hover('');
  }

  down(e) {
    if (!this.svg || e.button !== 0) return;
    const q = this.at(e), S = this.sheet, V = this.viewAt(q);
    if (this.tool === 'base') {
      if (!S.views.length) S.scale = this.opts.scale === 'auto' ? autoScale(this.mesh, S.size) : +this.opts.scale;
      const v = baseView(S, this.opts.orient, q[0], q[1], this.opts.style);
      this.sel = { view: v.id }; this.done(); this.setTool('sel'); return;
    }
    if (this.tool === 'proj') {
      if (!this.parent) { if (V) { this.parent = V.v.id; this.setHint(); } return; }
      const p = S.views.find((v) => v.id === this.parent);
      projectedView(S, p, q[0], q[1]); this.done(); return;
    }
    if (this.tool === 'cut') {
      if (!this.cutAt) { if (V) { const [x, y] = V.fromSheet(...q), c = V.g.cam, C = center(this.mesh).c, c0 = project(c, C); this.cutAt = { view: V.v.id, p3: C.map((k, i) => k + c.r[i] * (x - c0[0]) + c.u[i] * (y - c0[1])) }; this.setHint(); } return; }
      const p = S.views.find((v) => v.id === this.cutAt.view);
      if (sectionView(S, p, this.cutAt.p3, q[0], q[1])) { this.cutAt = null; this.done(); this.setTool('sel'); }
      return;
    }
    if (this.tool === 'marks') { if (V) { V.v.marks = !V.v.marks; this.done(); } return; }
    if (this.tool === 'bom') {
      if (!this.mesh.names) { this.ctx.notify('La nomenclature se pose sur la mise en plan d’un assemblage.', true); return; }
      const first = V ?? [...this.R.views.values()][0];
      if (!first) return;
      S.bom = { x: q[0], y: q[1], view: first.v.id }; this.done(); this.setTool('sel'); return;
    }
    if (this.tool === 'dim') return this.dimClick(q, V);
    // sélection
    const dimEl = e.target.closest?.('[data-dim]');
    if (dimEl) { const d = S.dims.find((x) => String(x.id) === dimEl.dataset.dim); this.sel = { dim: d.id }; this.drag = { dim: d.id, q, off: [...d.off] }; this.draw(); return; }
    if (V) { this.sel = { view: V.v.id }; this.drag = { view: V.v.id, q, orig: new Map(S.views.map((w) => [w.id, [w.x, w.y]])) }; this.draw(); return; }
    this.sel = null; this.draw();
  }
  dimClick(q, V) {
    const S = this.sheet, W = this.pick.length ? this.R.views.get(this.pick[0].view) : V;
    if (!W) return;
    const sn = this.snapAt(W, q), first = this.pick[0]?.sn.k;
    if (sn && (!this.pick.length || (this.pick.length === 1 && first !== 'c' && sn.k !== 'c'))) { this.pick.push({ view: W.v.id, sn }); this.setHint(); return; }
    if (!this.pick.length) return;
    // pose : la cote naît à l'endroit cliqué
    const refs = this.pick.map((p) => refOf(p.sn.k, p.sn.el)), dim = { id: S.next++, view: W.v.id, refs, off: [0, 0], mode: 'a' };
    const M0 = measure(dim, W.S, W.g);
    if (!M0) { this.pick = []; return; }
    if (M0.circle) { const [cx, cy] = W.toSheet(...M0.circle.c); dim.off = [q[0] - cx, q[1] - cy]; }
    else {
      if (refs.length === 2 && refs.every((r) => r.t === 'p')) { const L = W.fromSheet(...q); dim.mode = modeFor(M0.A, M0.B, L); }
      const M = measure(dim, W.S, W.g); if (!M) { this.pick = []; return; }
      const A = W.toSheet(...M.A), B = W.toSheet(...M.B);
      dim.off = [q[0] - (A[0] + B[0]) / 2, q[1] - (A[1] + B[1]) / 2];
    }
    S.dims.push(dim); this.pick = []; this.done();
  }
  done() { this.save(); this.draw(); this.drawPanel(); }
  remove() {
    const S = this.sheet;
    if (this.sel.view) removeView(S, this.sel.view);
    if (this.sel.dim) S.dims = S.dims.filter((d) => d.id !== this.sel.dim);
    this.sel = this.parent = this.cutAt = null; this.pick = []; this.done(); // le geste en cours partait peut-être de la vue effacée
  }
  auto() { const S = this.sheet; autoSheet(S, this.mesh); this.done(); this.setTool('sel'); }
  export(kind) {
    const { svg } = render(this.sheet, this.mesh), name = `${this.ctx.name()}-plan`;
    if (kind === 'svg') this.ctx.download(new Blob([svg], { type: 'image/svg+xml' }), 'svg', name);
    else this.ctx.download(svgToPdf(svg), 'pdf', name);
  }
}

// Orientation et position (alignée) d'une vue projetée visée au point q.
function projOf(p, q) {
  const w = projectedView({ views: [], next: 0 }, p, q[0], q[1]);
  return { eye: w.eye, up: w.up, align: w.align, at: [w.x, w.y] };
}

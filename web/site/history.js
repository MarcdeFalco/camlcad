// Historique : la pile verticale des étapes de construction, sous le navigateur. Une ligne par étape,
// dans l'ordre où la pièce se construit : esquisses, plans, solides. Clic : voir l'étape sur la pièce ;
// double-clic : la modifier ; glisser : la déplacer ; la barre bleue : revenir à un moment de la
// construction. L'étape où le code échoue est en rouge, celles qu'elle bloque sont grisées dessous.
import { reorder } from './frise_order.js';
import { detailOf, sketchDetail, bindingOf } from './history_detail.js';
import { bindings, lineOf } from './part_defs.js';
import { el, kindOf, iconOf } from './timeline.js';

const OP = { union: ['+', 'Joindre'], difference: ['−', 'Couper'], intersection: ['∩', 'Intersection'] };
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const withHistory = (Base) => class extends Base {
  // Combinaisons écrites par l'éditeur (« let%feat resultatN = Shape.(X - outil) ») : comme dans
  // un modeleur, l'outil et sa combinaison ne font qu'une étape. Rend outil.id → combinaison.
  merged() {
    const out = new Map(), fs = this.feats;
    for (const r of fs)
      if (/^resultat\d+$/.test(r.name) && OP[r.op] && r.id > 0 && r.deps.includes(r.id - 1)) out.set(r.id - 1, r);
    return out;
  }
  // Positions possibles de la barre : avant chaque étape visible, et la fin.
  boundaries() {
    const hidden = new Set([...this.merged().values()].map((r) => r.id));
    return [...this.feats.filter((f) => !hidden.has(f.id)).map((f) => f.id), this.count];
  }

  // ---------- Lignes ----------
  // Étape où se trouve l'erreur du code : { name, message }, ou null.
  failing(code) {
    const e = this.error; if (!e?.line) return null;
    const b = bindings(code).filter((x) => (x.ext === 'feat' || x.ext === 'sketch') && lineOf(code, x.start) <= e.line && e.line <= lineOf(code, x.to)).at(-1);
    return b ? { name: b.id, ext: b.ext, message: e.message } : null;
  }
  // [{ kind: 'feat' | 'sketch' | 'plane' | 'lost', line, … }] dans l'ordre de construction.
  rows(code, bad) {
    const comb = this.merged(), hidden = new Set([...comb.values()].map((r) => r.id)), late = !!this.error;
    // Code en erreur : le journal est celui d'avant (ou manque, document ouvert avec son erreur), les lignes ont pu bouger.
    const lineAt = (f) => { const b = late && bindingOf(code, f.name, f.loc?.line); return b ? lineOf(code, b.start) : f.loc?.line ?? 0; };
    const rows = this.feats.filter((f) => !hidden.has(f.id)).map((f) => ({ kind: 'feat', f, comb: comb.get(f.id), name: f.name, line: lineAt(f) }));
    const put = (r) => { const k = rows.findIndex((x) => x.line > r.line); rows.splice(k < 0 ? rows.length : k, 0, r); };
    if (!this.assembly) for (const p of this.planeLines ?? []) put({ kind: 'plane', name: p.name, line: p.line });
    for (const s of this.sketches) put({ kind: 'sketch', name: s.name, line: s.line, s: this.journal?.sketches?.find((x) => x.name === s.name) });
    if (late && !this.scoped) {
      const have = new Set((this.journal?.features ?? []).map((f) => f.name));
      for (const b of bindings(code)) if (b.ext === 'feat' && !have.has(b.id) && (b.id === bad?.name || !/^resultat\d+$/.test(b.id))) put({ kind: 'lost', name: b.id, line: lineOf(code, b.start), bad: b.id === bad?.name });
    }
    return rows;
  }

  // Ligne : poignée de l'étape (icône, nom, opération), cotes, menu.
  line(cls, { icon, name, op, detail, title }, menu) {
    const feat = el('div', { className: cls, title }, el('span', { className: 'icon', textContent: icon }), el('span', { className: 'name', textContent: name }));
    if (op) feat.append(el('span', { className: `op ${op}`, textContent: OP[op][0] }));
    const row = el('div', { className: `step ${cls.replace(/^feat/, 'solid')}`, title, tabIndex: 0 }, feat, el('span', { className: 'detail', textContent: detail ?? '' }));
    row.setAttribute('role', 'listitem');
    if (menu) {
      const more = el('button', { className: 'more', textContent: '⋯', title: 'Actions sur cette étape (ou clic droit)' });
      more.onclick = (e) => { e.stopPropagation(); const r = more.getBoundingClientRect(); menu(r.left, r.bottom); };
      more.ondblclick = (e) => e.stopPropagation();
      row.append(more);
    }
    return { row, feat };
  }
  featRow({ f, comb }, code, bad) {
    const future = this.marker != null && f.id >= this.marker, failed = bad?.name === f.name && bad.ext === 'feat', empty = !f.suppressed && this.empty.includes(f.name);
    const kind = kindOf(f), size = detailOf(code, f, this.journal.params), deps = f.deps.map((d) => this.journal.features[d].name);
    // « percage2 » dit déjà que c'est un perçage ; « semelle » non.
    const said = plain(f.name).startsWith(plain(kind).split(' ')[0]), of = OP[f.op] && deps.length > 1 ? deps.join(', ') : '';
    const detail = failed ? 'erreur' : f.suppressed ? 'désactivée' : empty ? 'vide' : size || of || (said ? '' : kind);
    const cls = `feat${f.suppressed ? ' off' : ''}${f.id === this.selected ? ' sel' : ''}${future ? ' future' : ''}${comb ? ' comb' : ''}${failed ? ' bad' : ''}${empty ? ' warn' : ''}`;
    const title = [`${f.name} · ${kind}${size ? ` · ${size}` : ''}`, comb && `Opération : ${OP[comb.op][1]} (${comb.name})`, deps.length && `Utilise : ${deps.join(', ')}`,
      failed && `Erreur : ${bad.message}`, empty && 'Ne donne aucune matière : la pièce est faite sans.', f.suppressed && 'Désactivée', 'Clic : voir sur la pièce · double-clic : modifier · glisser : déplacer'].filter(Boolean).join('\n');
    const menu = (x, y) => { this.ctx.select(f.id, true); this.showMenu(f, x, y); };
    const { row, feat } = this.line(cls, { icon: iconOf(f), name: f.name, op: comb?.op, detail, title }, menu);
    feat.dataset.id = row.dataset.id = f.id;
    this.bindFeature(row, f); row.onpointerdown = (ev) => this.dragStep(row, f, ev);
    return row;
  }
  sketchRow({ name, line, s }, bad, future) {
    const failed = bad?.name === name && bad.ext === 'sketch';
    const { row } = this.line(`sk${this.shownSketch === name ? ' sel' : ''}${future ? ' future' : ''}${failed ? ' bad' : ''}`,
      { icon: '✎', name, detail: failed ? 'erreur' : sketchDetail(s), title: `${name} · esquisse${failed ? `\nErreur : ${bad.message}` : ''}\nClic : voir sur la pièce · double-clic : modifier l’esquisse` }, (x, y) => this.sketchMenu({ name, line }, x, y));
    row.onclick = () => this.ctx.sketchClick({ name, line });
    row.ondblclick = () => this.ctx.editSketch(name);
    row.oncontextmenu = (e) => { e.preventDefault(); this.sketchMenu({ name, line }, e.clientX, e.clientY); };
    return row;
  }
  planeRow({ name }, future) {
    const menu = (x, y) => this.planeMenu(name, x, y);
    const { row } = this.line(`pl${future ? ' future' : ''}`, { icon: '▱', name, detail: 'plan', title: `${name} · plan de construction\nDouble-clic : esquisser dessus` }, menu);
    row.ondblclick = () => this.ctx.sketchOn(name);
    row.oncontextmenu = (e) => { e.preventDefault(); menu(e.clientX, e.clientY); };
    return row;
  }
  // Étape du code que l'évaluation n'a pas atteinte.
  lostRow({ name, line, bad: isBad }, bad) {
    const { row } = this.line(`lost${isBad ? ' bad' : ''}`, { icon: isBad ? '⚠' : '◇', name, detail: isBad ? 'erreur' : 'non calculée', title: isBad ? `Erreur : ${bad.message}\nClic : aller au code` : 'Pas encore calculée : une erreur du code l’en empêche.\nClic : aller au code' });
    row.onclick = () => this.ctx.gotoLine(line);
    return row;
  }
  // Assemblage : les étapes d'une même pièce sous son nom.
  groupRow(g, n, open) {
    const row = el('div', { className: 'group-head', title: 'Clic : replier ou déplier · double-clic : ouvrir le composant' },
      el('span', { className: 'twisty', textContent: open ? '▾' : '▸' }), el('span', { className: 'name', textContent: g.name }), el('span', { className: 'detail', textContent: `${n} étape${n > 1 ? 's' : ''}` }));
    row.onclick = () => { this.folded.has(g.id) ? this.folded.delete(g.id) : this.folded.add(g.id); this.renderBar(); };
    row.ondblclick = () => this.ctx.openPart(g.id);
    return row;
  }

  renderBar() {
    const top = this.bar.scrollTop, focused = this.bar.contains(document.activeElement);
    this.bar.replaceChildren();
    const count = document.getElementById('history-count'), code = this.ctx.code();
    if (!this.journal && !this.error) { count.textContent = ''; return; }
    const bad = this.failing(code), rows = this.rows(code, bad), n = this.count, m = this.marker ?? n;
    count.textContent = rows.length || '';
    const owner = rows.map((r) => (this.assembly ? this.ctx.owner(r.line) : null));
    let past = false;
    for (let i = 0; i < rows.length; ) {
      let j = i + 1; while (j < rows.length && owner[j]?.id === owner[i]?.id) j++;
      const run = rows.slice(i, j), g = owner[i], held = run.some((r) => r.kind === 'feat' && (r.f.id === m || r.f.id === this.selected)); // repliée, elle cacherait la barre ou l'étape choisie
      const open = !g || held || !this.folded.has(g.id);
      if (g) this.bar.append(this.groupRow(g, run.length, open));
      for (const r of run) {
        if (r.kind === 'feat' && r.f.id === m) { this.bar.append(this.markerEl()); past = true; }
        if (open) this.bar.append(r.kind === 'feat' ? this.featRow(r, code, bad) : r.kind === 'sketch' ? this.sketchRow(r, bad, past) : r.kind === 'plane' ? this.planeRow(r, past) : this.lostRow(r, bad));
      }
      i = j;
    }
    if (!past && rows.length) this.bar.append(this.markerEl());
    if (!rows.length) this.bar.append(el('p', { className: 'hint', textContent: 'Chaque étape s’ajoute ici : esquisse, extrusion, perçage… Vous pourrez y revenir pour la voir, la modifier ou la désactiver.' }));
    this.bar.scrollTop = top;
    // Ce qui vient de changer se voit : étape ajoutée, étape choisie, barre déplacée.
    const key = `${this.selected}|${this.marker}|${this.shownSketch}`, sel = this.bar.querySelector(this.marker != null && this.scrolled?.marker !== this.marker ? '.marker' : '.step.sel');
    if (rows.length > (this.scrolled?.rows ?? 0) && this.marker == null && !sel) this.bar.scrollTop = this.bar.scrollHeight;
    else if (key !== this.scrolled?.key) sel?.scrollIntoView({ block: 'nearest' });
    this.scrolled = { key, rows: rows.length, marker: this.marker };
    if (focused) this.bar.querySelector('.step.sel')?.focus({ preventScroll: true });
  }
  // Flèches : étape précédente ou suivante ; Entrée : la modifier.
  keys(e) {
    if (e.target.closest('button') || document.querySelector('[data-tab=sketch]:not([hidden])')) return;
    const f = this.journal?.features[this.selected];
    if (e.key === 'Enter' && f) { e.preventDefault(); e.stopPropagation(); this.ctx.openEdit(f.id); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const ids = this.boundaries().slice(0, -1), i = ids.indexOf(this.selected), to = ids[e.key === 'ArrowDown' ? i + 1 : i < 0 ? ids.length - 1 : i - 1];
    if (to != null) this.ctx.select(to, true);
  }

  // ---------- Glisser ----------
  // Suit la souris jusqu'au relâchement : cible = première étape dont le milieu est sous le pointeur.
  below(y, but) { return [...this.bar.querySelectorAll('.step.solid')].find((c) => { const r = c.getBoundingClientRect(); return c !== but && y < r.top + r.height / 2; }) ?? null; }
  track(move, up) {
    const end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); up?.(); };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  // Déplacer une étape : son bloc de code est déplacé (frise_order.js).
  dragStep(e, f, ev) {
    if (ev.button !== 0 || ev.target.closest('.more')) return;
    let on = false, target = null;
    const mark = () => { for (const c of this.bar.querySelectorAll('.step')) c.classList.toggle('drop-before', on && c === target); this.bar.classList.toggle('drop-end', on && !target); };
    this.track((m) => {
      if (!on && Math.abs(m.clientY - ev.clientY) < 8) return;
      on = true; e.classList.add('dragging'); target = this.below(m.clientY, e); mark();
    }, () => {
      if (!on) return;
      on = false; mark(); e.classList.remove('dragging');
      e.dataset.dragged = 1; setTimeout(() => delete e.dataset.dragged, 0);
      const code = this.ctx.code(), r = reorder(code, f.name, target ? this.journal.features[Number(target.dataset.id)].name : null);
      if (r.error) this.ctx.notify(r.error, true);
      else if (r.code !== code) { this.ctx.apply(r.code); this.ctx.notify(`« ${f.name} » déplacée dans l’historique (Ctrl+Z pour annuler).`); }
    });
  }
  // Barre de retour arrière : à glisser entre deux étapes.
  markerEl() {
    const back = this.marker != null, mk = el('div', { className: 'marker' + (back ? ' back' : ''), title: 'Glissez cette barre : la pièce se montre telle qu’elle était à ce moment' });
    if (back) {
      const all = el('button', { textContent: 'Tout afficher', title: 'Revenir à la pièce entière' });
      all.onpointerdown = (e) => e.stopPropagation(); all.onclick = () => this.setMarker(null);
      mk.append(el('span', { textContent: 'La pièce s’arrête ici' }), all);
    }
    mk.onpointerdown = (e) => {
      e.preventDefault();
      this.track((ev) => { const c = this.below(ev.clientY), k = c ? Number(c.dataset.id) : this.count; if (k !== (this.marker ?? this.count)) this.setMarker(k); });
    };
    return mk;
  }
  setMarker(k) {
    const n = this.count;
    this.marker = k == null || k >= n ? null : Math.max(0, k);
    this.renderBar();
    this.ctx.rollback(this.marker);
  }
  player(cmd) {
    const n = this.count, m = this.marker ?? n, b = this.boundaries();
    clearInterval(this.playing);
    if (cmd === 'first') this.setMarker(b[0]);
    else if (cmd === 'last') this.setMarker(null);
    else if (cmd === 'prev') this.setMarker([...b].reverse().find((k) => k < m) ?? b[0]);
    else if (cmd === 'next') this.setMarker(b.find((k) => k > m) ?? n);
    else if (cmd === 'play') {
      let i = 0; this.setMarker(b[0]);
      this.playing = setInterval(() => { i++; this.setMarker(b[i]); if (i >= b.length - 1) clearInterval(this.playing); }, 600);
    }
  }
};

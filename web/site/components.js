// Composants d'un assemblage (Black Book ch. 7) : créer, ouvrir pour modéliser dedans, copier,
// renommer, fixer, supprimer. Le composant ouvert est un état de l'éditeur ; tout le reste est
// écrit dans le code (« let corps = Part.make … », liste de « Assembly.assemble »).
import * as THREE from 'three';
import { el } from './timeline.js';
import { row, num as numField } from './dialogs.js';
import { partDefs, original, assemblyCall, regionOf, scopeOf, toAssembly, addParts, addJoints, applyChanges, nextColor, removePart, dropJoints, setArg, parseJoint, editJoint, num, relink, follow, seated, isAssembly, listParts, whereMade, takesSteps, lineOf } from './assembly_code.js';
import { inlayCode } from './inlay.js';

const KEYWORDS = /^(and|as|assert|begin|class|constraint|do|done|downto|else|end|exception|external|false|for|fun|function|functor|if|in|include|inherit|initializer|lazy|let|match|method|module|mutable|new|nonrec|object|of|open|or|private|rec|sig|struct|then|to|true|try|type|val|virtual|when|while|with|mod|land|lor|lxor|lsl|lsr|asr|model|not|ignore)$/;
// Identifiant OCaml libre tiré d'un nom de pièce.
export function identFor(code, name) {
  let s = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!/^[a-z]/.test(s)) s = `piece_${s}`; if (KEYWORDS.test(s)) s += '_p';
  const used = (x) => new RegExp(`(?<![\\w'"])${x}(?![\\w'"])`).test(code);
  let id = s; for (let n = 2; used(id); n++) id = `${s}_${n}`;
  return id;
}
// « ~at » d'une matrice de pose : translation seule, ou repère complet.
export function atCode(m) {
  const e = m.elements, v = (i) => `(Geom.V3.v ${num(e[i])} ${num(e[i + 1])} ${num(e[i + 2])})`;
  const rot = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1].some((x, i) => Math.abs(e[i] - x) > 1e-6);
  return rot ? `(Geom.Frame.make ~origin:${v(12)} ~x:${v(0)} ~z:${v(8)})` : `(Geom.Frame.at ${num(e[12])} ${num(e[13])} ${num(e[14])})`;
}

export class Components {
  // ctx : code(), write(nouveau code), mech, dialogs, notify, docName(), opened() (vue à refaire), editJoint(k)
  constructor(ctx) { this.ctx = ctx; this.active = null; }
  defs() { return partDefs(this.ctx.code()); }
  def() { return this.active == null ? null : this.defs().find((d) => d.id === this.active) ?? null; }
  // Où les commandes de modelage écrivent (voir code_edit.js).
  target() { return isAssembly(this.ctx.code()) ? this.def() ?? { error: 'Document de mécanisme : ouvrez d’abord un composant (double-clic dans le navigateur), ou créez-en un.' } : null; }
  // Code du composant ouvert (étapes et définition), ou tout le document.
  text() { const d = this.def(), c = this.ctx.code(); if (!d) return c; const r = scopeOf(c, d);
    return [...r.at.filter((b) => b.start < r.from && b.to <= r.from).map((b) => c.slice(b.start, b.group.to ?? b.to)), c.slice(r.from, d.end)].join('\n'); }
  region() { const d = this.def(); return d ? { ...scopeOf(this.ctx.code(), d), shared: this.shared(d) } : null; }
  // Étapes des pièces écrites avant d et posées au même endroit : leurs esquisses et leurs plans tombent juste
  // dans d aussi (un couvercle reprend le contour de sa boîte, un cadre celui de son logement).
  shared(d) {
    const code = this.ctx.code(), c = assemblyCall(code), root = c?.ground ? code.slice(c.ground.from, c.ground.to).trim() : c?.partIds?.[0]?.text;
    const place = (x) => (x.atArg ? code.slice(x.atArg.from, x.atArg.to) : x.id === root ? 'Geom.Frame.at 0. 0. 0.' : `? ${x.id}`).replace(/[()\s]/g, '');
    return this.defs().filter((x) => x.start < d.start && place(x) === place(d)).map((x) => regionOf(code, x));
  }
  // Journal réduit aux étapes du composant ouvert (les numéros restent ceux du journal).
  scope(journal) {
    const r = journal && this.region(); if (!r) return journal;
    return { ...journal, features: journal.features.filter((f) => f.loc && r.hasLine(f.loc.line)) };
  }
  // Pièce à qui appartient l'étape écrite à cette ligne : { id, name }, ou null.
  owner(line) {
    const code = this.ctx.code(), defs = this.defs(), d = defs.find((x) => original(defs, x) === x && scopeOf(code, x).hasLine(line));
    return d ? { id: d.id, name: d.name } : null;
  }

  open(id) {
    const defs = this.defs(), d = defs.find((x) => x.id === id), o = original(defs, d);
    if (!o?.value) { this.byHand(d?.name, 'sa forme se modifie dans le code'); return; }
    if (!takesSteps(this.ctx.code(), o)) { this.byHand(o.name, 'écrite hors de « model », dans une fonction sans étapes : sa forme se modifie dans le code'); return; }
    if (o !== d) this.ctx.notify(`« ${d.name} » est une copie : vous modifiez « ${o.name} », et toutes ses copies avec.`);
    this.active = o.id; this.ctx.mech.selected.clear(); this.ctx.opened();
  }
  // Ce qui ne se fait pas à la souris : où c'est écrit, et quoi changer.
  byHand(name, what) { this.ctx.notify(`« ${name} » est ${whereMade(this.ctx.code(), name)} : ${what}.`, true); }
  byName(name) { return this.defs().find((d) => d.name === name); }

  // Retour à l'assemblage. Une pièce encore libre qui en traverse une autre est posée à côté
  // (comme on l'écarte à la main avant de l'assembler) ; modélisée en place, elle y reste.
  async finish() {
    const d = this.def(), { mech } = this.ctx; this.active = null; this.ctx.opened();
    if (!d || d.atArg) return;
    if (!await this.ctx.settled()) return; // dernière étape encore en cours d'évaluation
    await mech.ask();
    const s = mech.state, i = mech.index(d.name); if (!s || i < 0 || this.active === d.id || mech.grounded(i)) return;
    if (!s.inter.some((t) => t.startsWith(`${d.name} / `) || t.includes(` / ${d.name} : `))) return;
    const box = (k) => new THREE.Box3().setFromBufferAttribute(s.meshes[k].geometry.attributes.position).applyMatrix4(s.base[k]);
    const others = s.meshes.reduce((b, _, k) => (k === i ? b : b.union(box(k))), new THREE.Box3()), dx = Math.ceil(others.max.x - box(i).min.x + 10);
    const now = this.defs().find((x) => x.id === d.id);
    if (now && !now.atArg) { this.ctx.write(applyChanges(this.ctx.code(), [setArg(now, null, 'at', `(Geom.Frame.at ${num(dx)} 0. 0.)`)])); if (!this.active) this.ctx.refit(); } // un autre composant a pu s'ouvrir entre-temps
  }

  create() {
    const { dialogs, notify, docName } = this.ctx, code = this.ctx.code(), asm = assemblyCall(code), n = this.defs().length;
    if (isAssembly(code)) { const r = listParts(code); if (r.error) { notify(r.error, true); return; } }
    const empty = !asm && !/let%(feat|sketch)/.test(code), input = (v, id) => el('input', { value: v, id, spellcheck: false });
    const cur = input(docName() === 'sans titre' ? 'composant 1' : docName(), 'comp-current'), name = input(`composant ${asm ? n + 1 : empty ? 1 : 2}`, 'comp-name');
    dialogs.open('NOUVEAU COMPOSANT', [...(asm || empty ? [] : [row('Pièce actuelle', cur)]), row('Nom', name),
      el('div', { className: 'hint', textContent: 'Le composant s’ouvre : esquissez et extrudez dedans, puis « Terminer le composant ».' })], {
      key: 'component',
      ok: () => {
        const nm = name.value.trim(), first = cur.value.trim(); let c = this.ctx.code();
        if (!nm || (!asm && !empty && (!first || first === nm)) || this.byName(nm)) { notify('Composant : un nom différent pour chaque pièce.', true); return false; }
        if (!asm) { const f = empty ? nm : first; const id = identFor(c, f); c = toAssembly(c, id, f); if (!c) { notify('Le code ne finit pas par « Doc.return … » : écrivez l’assemblage dans le code.', true); return false; } this.active = id; }
        else c = applyChanges(c, listParts(c).changes ?? []);
        if (!empty || asm) { const id = identFor(c, nm); c = applyChanges(c, addParts(c, [{ id, def: `Part.make ~color:${nextColor(c)} ${JSON.stringify(nm)} Shape.empty` }])); this.active = id; }
        this.ctx.mech.selected.clear(); this.ctx.write(c);
      },
    });
    name.select();
  }

  // Avant d'ajouter un corps : le document devient un assemblage s'il n'en est pas un. Rend son code,
  // ou null (la raison est dite). [steps] : code à venir, dont les noms sont pris.
  asAssembly(steps) {
    const { notify, docName } = this.ctx; let c = this.ctx.code();
    if (!isAssembly(c)) {
      const first = docName() === 'sans titre' ? 'corps 1' : docName();
      c = toAssembly(c, identFor(c + steps, first), first); if (!c) { notify('Le code ne finit pas par « Doc.return … » : écrivez l’assemblage dans le code.', true); return null; }
    }
    const r = listParts(c); if (r.error) { notify(r.error, true); return null; }
    return applyChanges(c, r.changes);
  }
  // « Nouveau corps » dans un dialogue : l'étape [feat], écrite par [steps], devient une pièce à part,
  // là où elle a été dessinée (un couvercle sur sa boîte), au lieu de se souder à la pièce ouverte.
  addBody(steps, { feat, inlay }) {
    if (inlay) { this.addInlay(steps, feat, inlay); return; }
    const { mech, notify } = this.ctx, d = this.def(), at = d && mech.state?.base[mech.index(d.name)], c = this.asAssembly(steps); if (!c) return;
    const names = new Set(partDefs(c).map((x) => x.name)); let n = names.size + 1; while (names.has(`corps ${n}`)) n++;
    const name = `corps ${n}`, id = identFor(c + steps, name);
    // « ~at » toujours écrit : la pièce reste où elle a été dessinée (voir finish).
    const [def, list] = addParts(c, [{ id, def: `Part.make ~at:${at ? atCode(at) : '(Geom.Frame.at 0. 0. 0.)'} ~color:${nextColor(c)} ${JSON.stringify(name)} ${feat}` }]);
    this.active = id; mech.selected.clear(); this.ctx.write(applyChanges(c, [{ ...def, insert: steps + def.insert }, list]));
    notify(`« ${name} » est une pièce à part, qui s’exporte seule. « Terminer le composant » montre l’ensemble.`);
  }
  addInlay(steps, feat, inlay) {
    const active = this.active, c = this.asAssembly(steps); if (!c) return;
    const r = inlayCode(c, { ...inlay, steps, feat, host: active ?? partDefs(c)[0].id });
    this.active = r.host.id; this.ctx.mech.selected.clear(); this.ctx.write(r.code);
    this.ctx.notify(`« ${r.name} » est incrusté dans « ${r.host.name} » : même objet à l’export 3MF, un filament par couleur.`);
  }

  // Copie des composants choisis, avec leurs liaisons mutuelles, à côté de l'assemblage.
  copy() {
    const { mech, dialogs, notify } = this.ctx, s = mech.state, src0 = this.ctx.code(), full = listParts(src0), code = applyChanges(src0, full.changes ?? []), call = assemblyCall(code);
    const names = s ? s.parts.map((p) => p.name).filter((x) => mech.selected.has(x)) : [];
    if (!names.length) { notify('Choisissez d’abord un ou plusieurs composants (Ctrl-clic pour plusieurs).', true); return; }
    const defs = partDefs(code), src = names.map((x) => defs.find((d) => d.name === x));
    if (full.error) { notify(full.error, true); return; }
    const lost = names.find((_, i) => !src[i]); if (lost) { this.byHand(lost, 'il se copie dans le code (Part.copy)'); return; }
    const P = { n: 1 };
    dialogs.open('COPIER', [row('Composants', el('span', { className: 'hint', textContent: names.join(', ') })), row('Exemplaires', numField(1, (v) => { P.n = Math.max(1, Math.min(20, Math.round(v))); }, { step: 1, min: 1 })),
      el('div', { className: 'hint', textContent: 'Les liaisons entre les composants copiés suivent ; la forme reste celle de l’original.' })], {
      key: 'copy',
      ok: () => {
        const box = new THREE.Box3(); mech.group.updateMatrixWorld(true); s.meshes.forEach((o) => box.expandByObject(o));
        const sel = new THREE.Box3(); names.forEach((x) => sel.expandByObject(s.meshes[mech.index(x)]));
        const inner = call.jointItems.map((it) => ({ ...parseJoint(it.text), text: it.text })).filter((j) => j.kind && j.name && src.some((d) => d.id === j.a) && src.some((d) => d.id === j.b));
        let c = code; const taken = new Set([...defs.map((d) => d.name)]), jn = new Set([...code.matchAll(/~name:"([^"]+)"/g)].map((m) => m[1])), made = [];
        const free = (set, x) => { const b = x.replace(/[ _]\d+$/, ''), sep = /\s|^[^_]*$/.test(x) ? ' ' : '_'; let k = 2; while (set.has(`${b}${sep}${k}`)) k++; set.add(`${b}${sep}${k}`); return `${b}${sep}${k}`; };
        const seats = seated(code), drawn = (d) => new THREE.Matrix4().fromArray(s.parts[mech.index(d.name)].at);
        for (let q = 0; q < P.n; q++) {
          let lead = null; // déplacement de la pièce menante du groupe, pour celles qu'une liaison « en place » tient à leur place dessinée
          const dx = Math.ceil(box.max.x - sel.min.x + 10 + q * (sel.max.x - sel.min.x + 10)), ids = new Map(), out = [], done = new Set();
          for (const d of src) {
            const nm = free(taken, d.name), id = identFor(`${c} ${[...ids.values()].join(' ')}`, nm); ids.set(d.id, id); made.push(nm);
            // La première pièce de chaque groupe relié mène les autres : elle seule a une place.
            let at = ''; if (!done.has(d.id)) { const g = new Set([d.id]); for (let z = -1; z !== g.size;) { z = g.size; for (const j of inner) if (g.has(j.a) || g.has(j.b)) { g.add(j.a); g.add(j.b); } } g.forEach((x) => done.add(x)); const m = s.base[mech.index(d.name)].clone().premultiply(new THREE.Matrix4().makeTranslation(dx, 0, 0)); lead ??= new Map(); g.forEach((x) => lead.set(x, m.clone().multiply(drawn(d).invert()))); at = ` ~at:${atCode(m)}`; }
            else if (seats.has(d.id)) at = ` ~at:${atCode(lead.get(d.id).clone().multiply(drawn(d)))}`;
            out.push({ id, def: `Part.copy${at} ${JSON.stringify(nm)} ${original(defs, d).id}` });
          }
          c = applyChanges(c, addParts(c, out));
          c = applyChanges(c, addJoints(c, inner.map(({ text, ...j }) => editJoint(text, { ...j, name: free(jn, j.name), a: ids.get(j.a), b: ids.get(j.b) }))));
        }
        mech.selected = new Set(made); this.ctx.write(c); this.ctx.refit();
      },
    });
  }

  rename(d) {
    const i = el('input', { value: d.name, spellcheck: false });
    this.ctx.dialogs.open('RENOMMER LE COMPOSANT', [row('Nom', i)], { key: 'comp-rename', ok: () => {
      const nm = i.value.trim(); if (!nm || (nm !== d.name && this.byName(nm))) { this.ctx.notify('Ce nom est vide ou déjà pris.', true); return false; }
      const now = this.byName(d.name); if (now) this.ctx.write(applyChanges(this.ctx.code(), [{ from: now.nameArg.from, to: now.nameArg.to, insert: JSON.stringify(nm) }]));
    } });
    i.select();
  }
  color(d) {
    const p = this.ctx.mech.state.parts[this.ctx.mech.index(d.name)]?.color ?? [140, 154, 168], i = el('input', { type: 'color', value: `#${p.map((x) => x.toString(16).padStart(2, '0')).join('')}` });
    this.ctx.dialogs.open('COULEUR DU COMPOSANT', [row('Couleur', i)], { key: 'comp-color', ok: () => {
      const h = parseInt(i.value.slice(1), 16), now = this.byName(d.name);
      if (now) this.ctx.write(applyChanges(this.ctx.code(), [setArg(now, now.colorArg, 'color', `(${h >> 16}, ${(h >> 8) & 255}, ${h & 255})`)]));
    } });
  }
  // Apparence choisie quand des composants sont choisis (ou l'un ouvert) : leur couleur, écrite dans le
  // code (~color), donc gardée à l'export 3MF, un filament par couleur. null : aucun composant visé.
  colorTarget() {
    const s = this.ctx.mech.state; if (!s) return null;
    const act = this.def(), ds = (act ? [act.name] : [...this.ctx.mech.selected]).map((n) => this.byName(n)).filter(Boolean);
    if (!ds.length) return null;
    const names = ds.map((d) => d.name), now = s.parts[this.ctx.mech.index(names[0])]?.color;
    return { names, color: now, set: (rgb) => {
      const changes = names.map((n) => this.byName(n)).filter(Boolean).map((d) => setArg(d, d.colorArg, 'color', `(${rgb.join(', ')})`));
      this.ctx.write(applyChanges(this.ctx.code(), changes));
    } };
  }
  ground(d) {
    const code = this.ctx.code(), c = assemblyCall(code);
    if (!c) { this.ctx.notify('La liste des pièces ou des liaisons est calculée : ajoutez « ~ground » dans le code.', true); return; }
    if (c) this.ctx.write(applyChanges(code, [c.ground ? { from: c.ground.from, to: c.ground.to, insert: c.ground.punned ? `ground:${d.id}` : d.id } : { from: c.head, to: c.head, insert: ` ~ground:${d.id}` }]));
  }
  remove(d) {
    const r = removePart(this.ctx.code(), d.id); if (r.error) { this.ctx.notify(r.error, true); return; }
    this.ctx.mech.selected.delete(d.name); this.ctx.write(applyChanges(this.ctx.code(), r.changes));
    this.ctx.notify(`« ${d.name} » supprimé${r.joints ? `, avec ${r.joints} liaison${r.joints > 1 ? 's' : ''}` : ''} (Ctrl+Z pour annuler).`);
  }
  removeJoint(k) { const code = this.ctx.code(), c = assemblyCall(code); const old = parseJoint(c.jointItems[k].text) ?? this.linkOf(c.jointItems[k]), links = old?.name ? relink(code, follow(old, null)) : [];
    this.ctx.write(applyChanges(code, [...dropJoints(code, c, [k]), ...links]));
    this.ctx.notify(`Liaison « ${old?.name ?? ''} » supprimée${links.length ? ', avec son lien de mouvement' : ''} (Ctrl+Z pour annuler).`);
  }

  // Liaison faite par une fonction (« charniere "pli" … ») : retrouvée dans le mécanisme évalué par son nom.
  linkOf(it) { return this.ctx.mech.state?.links.find((l) => it.text.includes(JSON.stringify(l.name))) ?? null; }

  select(name, multi) {
    const { mech } = this.ctx, sel = mech.selected, had = sel.has(name);
    if (!multi) sel.clear(); if (name != null) { if (had && multi) sel.delete(name); else sel.add(name); }
    mech.paint(); this.ctx.rerender();
  }

  // Dossiers « Composants » et « Liaisons » du navigateur (tl : Timeline).
  folders(tl) {
    const { mech } = this.ctx, s = mech.state; if (!s) return [];
    const defs = this.defs(), code = this.ctx.code(), c = assemblyCall(code), fixed = s.parts.findIndex((p) => p.root), act = this.def();
    const parts = s.parts.map((p, i) => {
      const d = defs.find((x) => x.name === p.name), li = tl.leaf(i === fixed ? '⏚' : '⬢', p.name, {
        cls: act && act.name === p.name ? 'open-comp' : mech.selected.has(p.name) ? 'sel' : '', sub: act && act.name === p.name ? 'ouvert' : i === fixed ? 'fixe' : mech.grounded(i) ? '' : 'libre',
        title: 'Clic : choisir (Ctrl : plusieurs) · double-clic : ouvrir pour modéliser dedans · clic droit : actions',
        onclick: (e) => this.select(p.name, e.ctrlKey || e.metaKey), ondblclick: () => (d ? this.open(d.id) : this.byHand(p.name, 'sa forme se modifie dans le code')) });
      if (!d) li.firstChild.oncontextmenu = (e) => { e.preventDefault(); this.byHand(p.name, 'son nom et sa couleur (~color:(r, g, b)) se modifient dans le code'); };
      else li.firstChild.oncontextmenu = (e) => { e.preventDefault(); if (!mech.selected.has(p.name)) this.select(p.name); tl.menuAt([['Ouvrir', () => this.open(d.id)], ['Copier…', () => this.copy()], ['Renommer…', () => this.rename(d)], ['Couleur…', () => this.color(d)], ...(i === fixed ? [] : [['Rendre fixe', () => this.ground(d)]]), ['Supprimer', () => this.remove(d)]], e.clientX, e.clientY); };
      return li;
    });
    // Liaisons du mécanisme évalué ; celles que le code ne donne pas en clair se suppriment, ou disent où elles sont écrites.
    const items = c?.jointItems ?? [], name = (id) => defs.find((x) => x.id === id)?.name, ends = (j) => s.links.find((l) => s.parts[l.a]?.name === name(j.a) && s.parts[l.b]?.name === name(j.b));
    const read = items.map((it) => { const j = parseJoint(it.text); return j?.name ? j : j ? ends(j) : this.linkOf(it); }), ICON = { fixed: '⚓', revolute: '↻', prismatic: '⇔', screw: '⌇', cylindrical: '⟳', pin_slot: '⊷', planar: '▱', ball: '◉' };
    const js = s.links.filter((l) => l.name).map((l) => {
      const k = read.findIndex((x) => x?.name === l.name), clear = k >= 0 && parseJoint(items[k].text);
      const edit = () => { if (clear) { this.ctx.editJoint(k); return; } const at = k >= 0 ? items[k].from : code.indexOf(JSON.stringify(l.name)); this.ctx.notify(`Liaison « ${l.name} » : faite par une fonction ou une répétition du code${at >= 0 ? ` (ligne ${lineOf(code, at)})` : ''}, elle se modifie dans le code.`, true); };
      const li = tl.leaf(ICON[l.kind] ?? '↻', l.name, { title: 'Double-clic : modifier · clic droit : actions', ondblclick: edit });
      li.firstChild.oncontextmenu = (e) => { e.preventDefault(); tl.menuAt([['Modifier…', edit], ...(k >= 0 ? [['Supprimer', () => this.removeJoint(k)]] : [])], e.clientX, e.clientY); };
      return li;
    });
    return [tl.folder('mech', `Composants (${parts.length})`, parts), ...(js.length ? [tl.folder('joints', `Liaisons (${js.length})`, js)] : [])];
  }
}

// Dialogue « Modifier » : un champ par cote d'une étape. Une cote écrite en nombre se change en
// nombre ; écrite en calcul (« 3. *. 2. », « largeur /. 2. »), elle se change en entier, par un
// nombre ou un autre calcul : sinon, taper 9 à la place du 3 donnerait 18.
import { el, digits } from './timeline.js';
import { num, row, litp } from './dialog_controls.js';
import { dimInput, codeValue } from './dim_input.js';
import { paramName } from './params.js';
import { coteLabels, alone, bare } from './cote_labels.js';

const HALF = /^(.*\S)\s*\/\.\s*2\.0*$/;
const atomic = (c) => /^[\w'.]+$/.test(c) || (/^\([^()]*\)$/.test(c));
const count = (c) => (c.match(/(?<![\w.'])\d[\w.]*/g) ?? []).length; // nombres d'un calcul

// lits : réponse de l'op « literals » ; ctx : run(msg, done), journal(), codeText(), notify().
// Rend [{ node, tech }], un par cote.
export function editFields(ctx, f, lits, op, { diameter = false } = {}) {
  for (const l of lits) { const v = !alone(l) && codeValue(l.slot.text); if (v && !v.int) l.formula = v.v; }
  const labels = coteLabels(lits, op, { diameter });
  // Rang actuel de chaque littéral : une cote récrite en a plus ou moins qu'avant.
  const at = lits.map((_, i) => i);
  let queue = Promise.resolve(); // une réécriture à la fois : la suivante part du code obtenu
  const send = (i, msg, done, removed = 0, added = 0) => (queue = queue.then(async () => {
    const r = await ctx.run({ fid: f.id, index: at[i], ...msg }, done);
    if (r) for (let j = i + 1; j < at.length; j++) at[j] += added - removed;
    return r;
  }));

  const formulaRow = (l, i, group, { name, radius }) => {
    let text = bare(l.slot.text), size = group.length, next = null;
    if (radius) { const h = HALF.exec(text); text = h && !/[-+]/.test(h[1].replace(/\([^()]*\)/g, '')) ? bare(h[1]) : `2. *. ${atomic(text) ? text : `(${text})`}`; }
    const input = dimInput(text, (v, expr) => { next = { v, expr }; });
    input.onchange = () => {
      if (!next || input.classList.contains('bad')) return;
      const { v, expr } = next; next = null;
      const code = !radius ? expr ?? litp(v) : expr ? `${atomic(expr) ? expr : `(${expr})`} /. 2.` : litp(v / 2), n = count(code), old = size;
      size = n; send(i, { op: 'set_argument', rank: l.slot.rank, text: code }, undefined, old, n).then((r) => { if (!r) size = old; });
    };
    const value = el('span', { className: 'unit', textContent: `= ${digits(radius ? 2 * l.formula : l.formula)}` });
    input.addEventListener('input', () => { value.textContent = next && !input.classList.contains('bad') ? `= ${digits(next.v)}` : ''; });
    return el('div', { className: 'lit' }, row(name, input, value), el('code', { className: 'ctx', title: l.slot.text }, l.slot.text));
  };

  const numberRow = (l, i, { name, radius }) => {
    const k = radius ? 2 : 1; let value = l.value * k;
    const input = num(value, () => {}, { step: l.int ? 1 : 'any' });
    input.oninput = null;
    input.onchange = () => { const v = Number(input.value); if (input.value !== '' && Number.isFinite(v) && v !== value) { value = v; send(i, { op: 'set_literal', value: v / k }); } };
    const ctxt = el('code', { className: 'ctx', title: l.before + l.text + l.after });
    ctxt.append('…' + l.before, el('b', { textContent: l.text }), l.after + '…');
    const promote = el('button', { textContent: 'ƒx', title: 'Remplacer cette cote par un paramètre (let%param)' });
    promote.onclick = () => {
      // Nom d'un paramètre existant (proposé) : la cote s'y lie ; sinon, nouveau paramètre.
      const params = (ctx.journal()?.params ?? []).map((p) => p.name), list = el('datalist', { id: `params-${i}` }, ...params.map((n) => new Option(n)));
      const pn = el('input', { value: `${f.name}_${radius ? 'diametre' : (l.label ?? '').replace(/[~?]/g, '') || 'cote' + (i + 1)}`, spellcheck: false, className: 'noenter', title: 'Nom d’un paramètre existant, ou d’un nouveau' });
      pn.setAttribute('list', list.id);
      const link = async (msg, done) => {
        // Le nombre a quitté le code : son champ ne doit plus rien récrire (un rayon laisse « /. 2. »).
        if (await send(i, { ...msg, half: radius }, done, 1, radius ? 1 : 0)) { input.disabled = true; box.replaceWith(el('span', { className: 'unit', textContent: `= ${msg.name}` })); }
      };
      const go = () => {
        const known = pn.value.trim();
        if (params.includes(known)) { link({ op: 'use_param', name: known }, `cote liée à « ${known} »`); return; }
        const r = paramName(pn.value, ctx.codeText());
        if (r.error) { ctx.notify(r.error, true); return; }
        link({ op: 'promote', name: r.name }, `paramètre « ${r.name} » créé`);
      };
      pn.onkeydown = (e) => { if (e.key === 'Enter') go(); };
      const ok = el('button', { textContent: 'créer' }); ok.onclick = go;
      const box = el('span', { className: 'promote' }, pn, list, ok);
      promote.replaceWith(box); pn.select();
    };
    return el('div', { className: labels[i].tech ? 'lit tech' : 'lit' }, row(name, input, promote), ctxt);
  };

  const out = [];
  lits.forEach((l, i) => {
    if (l.formula == null) { out.push({ node: numberRow(l, i, labels[i]), tech: labels[i].tech }); return; }
    const group = lits.map((_, j) => j).filter((j) => lits[j].slot?.rank === l.slot.rank);
    if (group[0] !== i) return; // un seul champ pour tout le calcul
    const tech = group.some((j) => labels[j].tech), node = formulaRow(l, i, group, labels[i]);
    node.classList.toggle('tech', tech); out.push({ node, tech });
  });
  return out;
}

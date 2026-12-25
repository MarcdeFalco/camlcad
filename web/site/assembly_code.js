// Lecture et réécriture du code d'un assemblage (le code reste la seule source de vérité) :
// pièces « let x = Part.make … "nom" solide » et « Part.copy … "nom" x », appel
// « Assembly.assemble [ pièces ] [ liaisons ] » (ou « Assembly.make ~ground:x [ liaisons ] »).
// Fonctions pures : (code, …) → positions, ou liste de changements { from, to, insert }.

import { modelTail, words } from './code_tail.js';
import { readArgs, listItems, unquote, skipBlank, skipGroup } from './code_args.js';
import { bindings, partDefs, original, visibleAt } from './part_defs.js';
import { scopeOf } from './part_scope.js';
import { parseJoint, jointCode, editJoint, num, coordNames, follow } from './joint_code.js';
export { partDefs, original, whereMade, takesSteps, lineOf } from './part_defs.js';
export { regionOf, scopeOf, stepsOf, nameable } from './part_scope.js';
export { parseJoint, jointCode, editJoint, num, coordNames, follow };

// Pièces à ports pour le dialogue de liaison (ports d'une copie : ceux de l'original). state : pièces évaluées, qui
// connaissent aussi les ports calculés ; les autres noms du code qui ressemblent à une pièce sont écartés.
export function partsInCode(code, state = []) {
  const defs = partDefs(code), real = (d) => state.find((p) => p.name === d.name);
  return defs.filter((d) => d.kind !== 'call' || real(d)).map((d) => ({ id: d.id, name: d.name, ports: [...new Set([...(original(defs, d)?.ports ?? []).map((p) => p.name), ...(real(d)?.ports ?? []).map((p) => p.name)])] }));
}

// ---------- Appel d'assemblage ----------
const callAt = (code) => { const w = words(code), k = w.findIndex((x, i) => x.t === 'Assembly' && w[i + 1]?.t === '.' && /^(assemble|make)$/.test(w[i + 2]?.t ?? '')); return k < 0 ? null : { w, k, kind: w[k + 2].t, head: w[k + 2].e }; };
export const isAssembly = (code) => !!callAt(code); // même si ses listes sont calculées
// { kind, parts, joints, loops (listes, ou null), partIds, jointItems (liaisons, puis celles de ~loops), nJoints… } ;
// null si la liste des liaisons ou des pièces n'est pas écrite en toutes lettres. Un élément de jointItems : from, to, text,
// la place de la liaison (dans son let si elle en a un), et slot, sa place dans la liste.
// Une liste peut aussi porter un nom (« let liaisons = [ … ] in ») ou réunir plusieurs morceaux (« pieces @ [ x ] ») :
// [segs], ses crochets dans l'ordre, chacun avec ses éléments ; inline : écrit dans l'appel lui-même.
export function readList(code, a, depth = 0) {
  if (!a || depth > 5) return null;
  let { from, to } = a;
  while (code[from] === '(' && skipGroup(code, from) === to) { from = skipBlank(code, from + 1); to--; while (/\s/.test(code[to - 1])) to--; }
  const w = words(code.slice(0, to), from), parts = [[]]; let d = 0;
  for (const x of w) { if ('([{'.includes(x.t)) d++; else if (')]}'.includes(x.t)) d--; if (x.t === '@' && !d) parts.push([]); else parts.at(-1).push(x); }
  const segs = [];
  for (const p of parts) {
    if (!p.length) return null;
    const at = p.find((x) => x.t === '['), head = at && code.slice(p[0].i, at.i), end = p.at(-1).e;
    if (at && /^(?:[A-Z]\w*\.)*$/.test(head) && skipGroup(code, at.i) === end) { segs.push({ from: at.i, to: end, inline: !depth, items: listItems(code, at.i, end) }); continue; }
    const b = p.length === 1 && /^[a-z_]/.test(p[0].t) && visibleAt(code, p[0].i).get(p[0].t);
    const l = b && !b.fn && !b.ext && !b.star && readList(code, b, depth + 1); if (!l) return null;
    segs.push(...l.segs);
  }
  return { ...a, segs, items: segs.flatMap((x) => x.items) };
}
// Ajoute des éléments à la fin de l'argument [l] (readList) : dans son dernier crochet, ou « (nom @ [ … ]) » pour une
// liste nommée, qui a pu être écrite avant les pièces dont ils parlent.
function append(code, l, texts, sep) {
  const s = l.segs.at(-1), join = texts.join(sep);
  if (s.inline) { const last = s.items.at(-1); if (last?.note) return { from: last.note, to: last.note, insert: sep.replace(/^;/, '') + join }; return last ? { from: last.tail, to: last.tail, insert: texts.map((t) => sep + t).join('') } : { from: s.from + 1, to: s.to - 1, insert: ` ${join} ` }; }
  const add = ` @ [ ${join} ]`, closed = code[l.from] === '(' && skipGroup(code, l.from) === l.to;
  return closed ? { from: l.to - 1, to: l.to - 1, insert: add } : { from: l.from, to: l.to, insert: `(${code.slice(l.from, l.to)}${add})` };
}
// Retire les éléments de ces rangs, chacun dans son crochet.
const cutList = (code, l, gone) => { let n = 0; return (l?.segs ?? []).flatMap((s) => { const mine = gone.map((k) => k - n).filter((k) => k >= 0 && k < s.items.length); n += s.items.length; return mine.length ? removeItems(code, s.items, mine) : []; }); };
export function assemblyCall(code) {
  const m = callAt(code); if (!m) return null;
  const { args, end } = readArgs(code, m.head), lab = (l) => args.find((a) => a.label === l) ?? null;
  const list = (a) => readList(code, a);
  const lists = args.filter((a) => !a.label).map(list), parts = m.kind === 'assemble' ? lists[0] : null, joints = m.kind === 'assemble' ? lists[1] : lists[0], loops = list(lab('loops'));
  if (!joints || (m.kind === 'assemble' && !parts)) return null;
  const items = (l) => (l ? l.items.map((it) => {
    const b = /^[a-z_][\w']*$/.test(it.text) && bindings(code).filter((x) => x.id === it.text && !x.fn && !x.ext && x.from < it.from).at(-1);
    return b ? { from: b.from, to: b.to, text: code.slice(b.from, b.to), slot: it, binding: b } : { ...it, slot: it };
  }) : []);
  const jointItems = items(joints), nJoints = jointItems.length;
  return { kind: m.kind, name: { from: m.w[m.k + 2].i, to: m.head }, head: m.head, end, parts, joints, loops, ground: lab('ground'), couplings: lab('couplings'), laws: lab('laws'), stages: lab('stages'), ...before(code, m),
    partIds: parts ? parts.items : null, jointItems: [...jointItems, ...items(loops)], nJoints };
}
// Où écrire une liaison (let) devant l'assemblage : au début de l'expression qui le contient.
function before(code, { w, k }) {
  let d = 0, low = 0, j = k - 1;
  for (; j >= 0; j--) { const { t } = w[j]; if (/^[)\]}]$|^end$/.test(t)) d++; else if (/^[([{]$|^begin$/.test(t)) { d--; low = Math.min(low, d); } else if (d === low && /^(in|=|then|else|->|;)$/.test(t === '>' && w[j - 1]?.t === '-' ? '->' : t)) break; }
  const at = w[j + 1].i, line = code.lastIndexOf('\n', at - 1) + 1, own = !code.slice(line, at).trim();
  return { line: own ? line : at, indent: own ? code.slice(line, at) : null };
}

// ---------- Réécritures ----------
const COLORS = ['(140, 154, 168)', '(220, 120, 40)', '(60, 130, 210)', '(80, 170, 90)', '(200, 70, 70)', '(150, 100, 190)', '(210, 170, 50)', '(70, 170, 170)'];
export const nextColor = (code) => COLORS[partDefs(code).length % COLORS.length];

// Applique des changements (positions dans le même texte) ; pour les fonctions qui enchaînent.
export const applyChanges = (code, changes) => [...changes].sort((a, b) => b.from - a.from || b.to - a.to).reduce((s, c) => s.slice(0, c.from) + (c.insert ?? '') + s.slice(c.to ?? c.from), code);

// Document à un solide → assemblage dont la première pièce est ce solide. null si le code n'a
// ne finit pas par « Doc.return X » (voir code_tail.js).
export function toAssembly(code, id, name) {
  const last = modelTail(code);
  if (!last?.ret || isAssembly(code)) return null;
  const x = code.slice(last.value.from, last.value.to), solid = /^[\w'.]+$/.test(x) || /^(Shape\.)?\(.*\)$/.test(x) ? x : `(${x})`, i = last.indent;
  let s = code.slice(0, last.from - (last.own ? i.length : 0)) + (last.own ? '' : '\n') + `${i}let ${id} = Part.make ~color:${COLORS[0]} ${JSON.stringify(name)} ${solid} in\n${i}Doc.return\n${i}  (Assembly.assemble\n${i}     [ ${id} ]\n${i}     [])` + code.slice(last.to);
  s = s.replace(/^(let model\s*:\s*)(?:Cad\.)?Shape\.t(\s+(?:Cad\.)?Doc\.t)/m, '$1Cad_mech.Assembly.t$2').replace(/^\(\* Commencez par [^\n]*\*\)\n/m, '');
  return /^open Cad_mech\b/m.test(s) ? s : /^open Cad\b[^\n]*$/m.test(s) ? s.replace(/^open Cad\b[^\n]*$/m, (l) => `${l}\nopen Cad_mech`) : `open Cad_mech\n${s}`;
}
// Ajoute des pièces (« let id = def in ») devant l'assemblage, et leurs noms à sa liste.
export function addParts(code, defs) {
  const c = assemblyCall(code); if (!c?.parts) return null;
  const own = c.indent != null;
  return [{ from: c.line, to: c.line, insert: own ? defs.map((d) => `${c.indent}let ${d.id} = ${d.def} in\n`).join('') : `${defs.map((d) => `let ${d.id} = ${d.def} in`).join(' ')} ` },
    append(code, c.parts, defs.map((d) => d.id), '; ')];
}
// « Assembly.make », dont les pièces ne se lisent que dans les liaisons → « Assembly.assemble », qui en a la liste, pour
// en ajouter une. { changes } ou { error }.
export function listParts(code) {
  const c = assemblyCall(code); if (!c) return { error: 'La liste des pièces ou des liaisons est calculée : ajoutez la pièce dans le code.' };
  if (c.parts) return { changes: [] };
  if (c.loops) return { error: 'Assemblage écrit avec Assembly.make et ~loops : ajoutez la pièce dans le code.' };
  const js = c.jointItems.map((it) => parseJoint(it.text)), g = c.ground && code.slice(c.ground.from, c.ground.to);
  if (js.includes(null) || !/^[a-z_][\w']*$/.test(g ?? '')) return { error: 'Assemblage écrit avec Assembly.make, dont une liaison est calculée : ajoutez la pièce dans le code.' };
  return { changes: [{ from: c.name.from, to: c.name.to, insert: 'assemble' }, { from: c.joints.start, to: c.joints.start, insert: `[ ${[...new Set([g, ...js.flatMap((j) => [j.a, j.b])])].join('; ')} ] ` }] };
}
// Ajoute des liaisons à la fin de la liste, une par ligne.
export function addJoints(code, js) {
  const c = assemblyCall(code); if (!c || !js.length) return [];
  const s = c.joints.segs.at(-1), at = s.inline ? s.from : c.joints.from, col = at + 2 - (code.lastIndexOf('\n', at) + 1);
  return [append(code, c.joints, js, `;\n${' '.repeat(col)}`)];
}
// Retire des éléments d'une liste (gone : rangs), avec leur « ; » ; les autres ne bougent pas.
export function removeItems(code, items, gone) {
  const kept = items.map((_, k) => k).filter((k) => !gone.includes(k)), end = (k) => items[k].note ?? items[k].tail;
  if (!kept.length) { if (!items.length) return []; const e = end(items.length - 1), semi = skipBlank(code, e); return [{ from: items[0].from, to: code[semi] === ';' ? semi + 1 : e, insert: '' }]; }
  // Les derniers partent d'un bloc ; le « ; » qui les finit aussi, si celui du dernier gardé est déjà écrit avant son commentaire.
  const last = kept.at(-1), z = items.length - 1, semi = skipBlank(code, items[z].tail);
  const out = last < z ? [{ from: end(last), to: items[last].note && !items[z].note && code[semi] === ';' ? semi + 1 : end(z), insert: '' }] : [];
  return [...gone.filter((k) => k < last).map((k) => ({ from: items[k].from, to: skipSpace(code, items[k].note ?? code.indexOf(';', skipBlank(code, items[k].to)) + 1), insert: '' })), ...out]; // un commentaire qui suit, à la ligne, parle du prochain
}
// Retire les liaisons de ces rangs (jointItems) : de leur liste, et le let qui les nommait s'il ne sert plus.
export function dropJoints(code, c, gone) {
  const lists = [...cutList(code, c.joints, gone.filter((k) => k < c.nJoints)), ...cutList(code, c.loops, gone.filter((k) => k >= c.nJoints).map((k) => k - c.nJoints))];
  const named = gone.map((k) => c.jointItems[k].binding).filter((b) => b && uses(code, b.id, [b, ...gone.map((k) => c.jointItems[k].slot)]) === 0);
  return [...lists, ...named.map((b) => dropBinding(code, b))];
}
// Emplois d'un nom hors de ces étendues (chaînes et commentaires sautés).
function uses(code, id, out) { const w = words(code); return w.filter((x, i) => x.t === id && x.i !== out[0].nameAt && !['~', '?'].includes(w[i - 1]?.t) && w[i - 1]?.t !== '.' && !out.some((r) => x.i >= r.from && x.i < r.to)).length; }
// Ôte une liaison « let x = … in », ou sa part d'un « let … and … » ; la ligne entière si elle y est seule.
export function dropBinding(code, b) {
  const { items, to } = b.group, k = items.indexOf(b);
  const back = (i) => { while (/\s/.test(code[i - 1])) i--; return i; };
  if (items.length > 1) return k ? { from: back(b.start), to: b.to, insert: '' } : { from: b.nameAt, to: items[1].nameAt, insert: '' };
  const line = code.lastIndexOf('\n', b.start - 1) + 1, own = !code.slice(line, b.start).trim(), nl = /^[ \t]*\n/.exec(code.slice(to));
  return { from: own && nl ? line : b.start, to: own && nl ? to + nl[0].length : skipSpace(code, to), insert: '' };
}
const skipSpace = (code, i) => { while (/\s/.test(code[i] ?? '')) i++; return i; };
// Pièces d'une liaison « en place » : leur position dessinée (~at) fait partie de la liaison.
export const seated = (code) => new Set((assemblyCall(code)?.jointItems ?? []).map((it) => parseJoint(it.text)).filter((j) => j?.here).flatMap((j) => [j.a, j.b]));
// Argument ~stages de l'assemblage, quelle que soit l'écriture des pièces et des liaisons (« Part.[ … ] »).
function stagesArg(code) {
  const m = /\bAssembly\.(assemble|make)\b/.exec(code); if (!m) return null; const head = m.index + m[0].length;
  return { head, stages: readArgs(code, head).args.find((a) => a.label === 'stages') ?? null };
}
// Étapes d'un pliage, écrites « ~stages:[ [ ("pli", 90.); … ]; … ] » ; null si elles sont écrites autrement.
export function readStages(code) {
  const g = stagesArg(code)?.stages; if (!g) return []; if (code[g.from] !== '[') return null;
  const out = listItems(code, g.from, g.to).map((l) => (l.text[0] === '[' ? listItems(code, l.from, l.to).map((x) => { const m = /^\(\s*("(?:[^"\\]|\\.)*")\s*,\s*\(?\s*(-?[\d.]+)\s*\)?\s*\)$/.exec(x.text); return m && [unquote(m[1]), Number(m[2])]; }) : [null]));
  return out.flat().includes(null) ? null : out;
}
// Écrit les étapes (aucune : l'argument s'en va) → changements ; null sans assemblage.
export function setStages(code, stages) {
  const c = stagesArg(code); if (!c) return null; const g = c.stages, kept = stages.filter((l) => l.length);
  if (JSON.stringify(readStages(code)) === JSON.stringify(kept)) return [];
  const text = `[ ${kept.map((l) => `[ ${l.map(([n, q]) => `(${JSON.stringify(n)}, ${num(q)})`).join('; ')} ]`).join('; ')} ]`;
  if (!g) return kept.length ? [{ from: c.head, to: c.head, insert: ` ~stages:${text}` }] : [];
  const from = code.lastIndexOf('~stages', g.from);
  return kept.length ? [{ from: g.from, to: g.to, insert: text }] : [{ from: from - (code[from - 1] === ' ' ? 1 : 0), to: g.to, insert: '' }];
}
// Liens de mouvement et étapes après un changement de liaisons : to(coordonnée) donne son nouveau nom, ou
// null si elle n'existe plus ; un lien qui perd une de ses coordonnées s'en va avec elle.
export function relink(code, to) {
  const st = readStages(code), moved = st?.map((l) => l.map(([n, q]) => [to(n), q]).filter(([n]) => n != null));
  return [...relinkCouplings(code, to), ...(st?.length ? setStages(code, moved) : [])];
}
// Liens « driver, driven » (~couplings) et lois « input, output » (~laws).
function relinkCouplings(code, to) {
  const c = assemblyCall(code); if (!c) return [];
  return ['couplings', 'laws'].flatMap((label) => {
    const g = c[label], l = readList(code, g); if (!l) return [];
    const renames = [], gone = [];
    l.items.forEach((it, k) => {
      const names = [...it.text.matchAll(/\b(driver|driven|input|output)\s*=\s*("(?:[^"\\]|\\.)*")/g)].map((m) => ({ at: it.from + m.index + m[0].length - m[2].length, old: m[2], now: to(unquote(m[2])) }));
      if (names.some((n) => n.now == null)) gone.push(k); else for (const n of names) if (JSON.stringify(n.now) !== n.old) renames.push({ from: n.at, to: n.at + n.old.length, insert: JSON.stringify(n.now) });
    });
    if (gone.length && gone.length === l.items.length && l.segs.every((x) => x.inline)) return [{ from: g.start - (code[g.start - 1] === ' ' ? 1 : 0), to: g.to, insert: '' }];
    return [...renames, ...cutList(code, l, gone)];
  });
}
// Argument étiqueté d'une définition : remplacé, ou ajouté juste après Part.make / Part.copy. Pièce rendue par une
// fonction (« mur "est" 40. ») : « Part.copy ~color:… "est" (mur "est" 40.) », même solide et mêmes ports.
export const setArg = (d, arg, label, text) => (arg ? { from: arg.from, to: arg.to, insert: arg.punned ? `${label}:${text}` : text }
  : d.kind === 'call' ? { from: d.from, to: d.end, insert: `Part.copy ~${label}:${text} ${JSON.stringify(d.name)} (${d.text})` } : { from: d.head, to: d.head, insert: ` ~${label}:${text}` });
// Face d'impression de chaque pièce (Part.make ~bed) : beds, nom → code du repère, ou null pour la
// retirer ; les définitions de part (« let x = Part.make ») absentes sont rendues dans lost.
export function bedChanges(code, beds) {
  const defs = partDefs(code), changes = [], lost = [];
  for (const [name, bed] of beds) {
    const d = defs.find((x) => x.name === name), a = d?.bedArg, own = d && original(defs, d), freed = own && beds.has(own.name) && !beds.get(own.name);
    if (!d) lost.push(name);
    else if (bed) changes.push(setArg(d, a, 'bed', `(${bed})`));
    else if (a) changes.push({ from: a.start, to: skipBlank(code, a.to), insert: '' });
    else if (d.kind === 'copy' && own?.bedArg && !freed) changes.push(setArg(d, null, 'bed', DRAWN)); // la copie ne suit plus son original
  }
  return { changes, lost };
}
// Copies qui n'ont pas leur propre face : elles suivent celle de l'original.
export function bedFollowers(code, name) { const defs = partDefs(code), d = defs.find((x) => x.name === name); return d ? defs.filter((x) => x.kind === 'copy' && !x.bedArg && original(defs, x) === d).map((x) => x.name) : []; }
const DRAWN = '(Geom.Frame.flip Geom.Frame.world)'; // z vers le bas : comme dessinée
// Port d'expression [expr] sur la pièce [id] : un port identique est repris, sinon il est ajouté
// à l'original (les ports d'une copie sont les siens). → { name, change }
export function portFor(code, id, expr, wanted) {
  const defs = partDefs(code), d = original(defs, defs.find((x) => x.id === id)); if (d?.kind !== 'make') return null; // ports faits par une fonction
  const same = d.ports.find((p) => p.expr.replace(/\s+/g, ' ') === expr.replace(/\s+/g, ' ')); if (same) return { name: same.name, change: null };
  let name = wanted, n = 2; while (d.ports.some((p) => p.name === name)) name = `${wanted}_${n++}`;
  const item = `(${JSON.stringify(name)}, ${expr})`, list = d.portsArg && !d.portsArg.punned && code[d.portsArg.from] === '[', last = list && listItems(code, d.portsArg.from, d.portsArg.to).at(-1);
  if (d.portsArg?.punned) return { name, change: { from: d.portsArg.to, to: d.portsArg.to, insert: `:(${item} :: ports)` } };
  if (last) return { name, change: { from: last.tail, to: last.tail, insert: `;\n${d.indent}      ${item}` } };
  if (list) return { name, change: { from: d.portsArg.from, to: d.portsArg.to, insert: `[ ${item} ]` } };
  if (d.portsArg) return { name, change: { from: d.portsArg.from, to: d.portsArg.to, insert: `(${item} :: ${code.slice(d.portsArg.from, d.portsArg.to)})` } }; // liste calculée
  return d.value?.to > d.head && d.valueText[0] === '(' && d.value.to === d.end && code[d.value.from] !== '(' ? { name, change: { from: d.head, to: d.head, insert: ` ~ports:[ ${item} ]` } } : { name, change: { from: d.end, to: d.end, insert: `\n${d.indent}    ~ports:[ ${item} ]` } };
}
// Retire une pièce : sa définition, ses étapes qui ne servent qu'à elle (les paramètres restent), son nom dans la
// liste, ses liaisons. Refus si une autre pièce en est la copie, ou si le code s'en sert autrement.
export function removePart(code, id) {
  const defs = partDefs(code), d = defs.find((x) => x.id === id), c = assemblyCall(code); if (!d) return { error: 'Pièce introuvable dans le code.' };
  if (!c) return { error: 'La liste des pièces ou des liaisons est calculée : supprimez la pièce dans le code.' };
  if ((c.partIds ?? defs).length === 1) return { error: 'C’est la seule pièce du document.' };
  const cp = defs.find((x) => x.kind === 'copy' && x.valueText === id); if (cp) return { error: `« ${cp.name} » est une copie de « ${d.name} » : supprimez d’abord la copie.` };
  if (c.ground && code.slice(c.ground.from, c.ground.to) === id) { if (!c.parts) return { error: `« ${d.name} » est la pièce fixe : rendez-en d’abord une autre fixe.` }; }
  const joints = c.jointItems.map((it) => parseJoint(it.text)), gone = joints.map((j, k) => (j && (j.a === id || j.b === id) ? k : -1)).filter((k) => k >= 0);
  const k = c.partIds?.findIndex((x) => x.text === id) ?? -1, slot = k >= 0 ? [c.partIds[k]] : [], ground = c.ground && code.slice(c.ground.from, c.ground.to) === id ? [c.ground] : [];
  // Étapes de la pièce dont plus rien ne se sert, de proche en proche. Une fonction écrite ailleurs par la personne reste.
  const r = scopeOf(code, d), mine = [...new Set(r.at.filter((b) => (b.ext || b.start >= r.from) && b.group.to != null && b.group.to <= d.from && b.ext !== 'param').map((b) => b.group))].filter((g, _, all) => !all.some((h) => h !== g && h.from < g.from && h.to >= g.to));
  const cutJoints = gone.map((q) => c.jointItems[q].binding ?? c.jointItems[q].slot), out = [{ nameAt: d.binding.nameAt, from: d.from, to: d.end }, ...slot, ...ground, ...gone.map((q) => c.jointItems[q].slot), ...cutJoints];
  const left = uses(code, id, out); if (left) return { error: `« ${d.name} » sert encore ailleurs dans le code (${id}) : supprimez-la dans le code.` };
  let steps = mine; for (;;) { const spans = [...out, ...steps.map((g) => ({ from: g.from, to: g.to }))], keep = steps.filter((g) => g.items.every((b) => uses(code, b.id, [{ ...b }, ...spans]) === 0)); if (keep.length === steps.length) break; steps = keep; }
  const lost = gone.filter((q) => joints[q].name).flatMap((q) => coordNames(joints[q]));
  return { changes: [...steps.map((g) => dropBinding(code, g.items.length > 1 ? { ...g.items[0], group: { ...g, items: [g.items[0]] } } : g.items[0])), dropBinding(code, d.binding), ...(k >= 0 ? cutList(code, c.parts, [k]) : []),
    ...ground.map((g) => ({ from: g.start - (code[g.start - 1] === ' ' ? 1 : 0), to: g.to, insert: '' })), ...dropJoints(code, c, gone), ...relink(code, (n) => (lost.includes(n) ? null : n))], joints: gone.length };
}

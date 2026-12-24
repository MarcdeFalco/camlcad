// Lecture et réécriture du code d'un assemblage (le code reste la seule source de vérité) :
// pièces « let x = Part.make … "nom" solide » et « Part.copy … "nom" x », appel
// « Assembly.assemble [ pièces ] [ liaisons ] » (ou « Assembly.make ~ground:x [ liaisons ] »).
// Fonctions pures : (code, …) → positions, ou liste de changements { from, to, insert }.

import { modelTail } from './code_tail.js';

// ---------- Petit lecteur d'arguments OCaml ----------
// Fin d'un groupe ouvert en i (parenthèse, crochet, accolade), chaînes et commentaires sautés.
export function skipGroup(code, i) {
  let depth = 0;
  for (; i < code.length; i++) {
    const c = code[i];
    if (c === '"') { i = skipString(code, i) - 1; continue; }
    if (c === '(' && code[i + 1] === '*') { i = skipComment(code, i) - 1; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c) && --depth === 0) return i + 1;
  }
  return code.length;
}
const skipString = (code, i) => { for (i++; i < code.length && code[i] !== '"'; i++) if (code[i] === '\\') i++; return i + 1; };
const skipComment = (code, i) => { const e = code.indexOf('*)', i + 2); return e < 0 ? code.length : e + 2; };
const skipBlank = (code, i) => { for (;;) { if (/\s/.test(code[i] ?? '')) i++; else if (code.startsWith('(*', i)) i = skipComment(code, i); else return i; } };
// Un argument simple en i : chaîne, groupe, nombre ou chemin (« Shape.(…) », « x », « p.name »).
function skipAtom(code, i) {
  if (code[i] === '"') return skipString(code, i);
  if ('([{'.includes(code[i])) return skipGroup(code, i);
  const m = /^[\w'.]+/.exec(code.slice(i, i + 200)); if (!m) return i;
  i += m[0].length;
  return m[0].endsWith('.') && '([{'.includes(code[i]) ? skipGroup(code, i) : i;
}
// Arguments d'une application à partir de i : [{ label, from, to }] et la fin.
export function readArgs(code, i) {
  const args = [];
  for (;;) {
    const j = skipBlank(code, i); let label = null, k = j;
    const l = /^~([a-z_][\w']*):?/.exec(code.slice(j, j + 80));
    if (l && !l[0].endsWith(':')) { args.push({ label: l[1], start: j, from: j + 1, to: i = j + l[0].length, punned: true }); continue; } // « ~ports » seul : la valeur du même nom
    if (l) { label = l[1]; k = skipBlank(code, j + l[0].length); }
    else if (/^(in|and|then|else|done|with)\b/.test(code.slice(j, j + 5))) return { args, end: i };
    const e = skipAtom(code, k);
    if (e === k) return { args, end: i };
    args.push({ label, start: j, from: k, to: e }); i = e;
  }
}
// Éléments d'une liste « [ a; b ] » dont le crochet ouvrant est en from.
export function listItems(code, from, to) {
  const out = []; let i = from + 1, s = i;
  const push = (e) => { const a = skipBlank(code, s); let b = e; while (b > a && /\s/.test(code[b - 1])) b--; if (b > a) out.push({ from: a, to: b, text: code.slice(a, b) }); };
  while (i < to - 1) {
    const c = code[i];
    if (c === '"') i = skipString(code, i); else if (c === '(' && code[i + 1] === '*') i = skipComment(code, i); else if ('([{'.includes(c)) i = skipGroup(code, i);
    else { if (c === ';') { push(i); s = i + 1; } i++; }
  }
  push(to - 1); return out;
}
const unquote = (t) => { try { return JSON.parse(t); } catch { return t.slice(1, -1); } };

// ---------- Pièces ----------
export function partDefs(code) {
  const out = [];
  for (const m of code.matchAll(/^([ \t]*)let\s+([a-z_][\w']*)\s*=\s*(?:Cad_mech\.)?Part\.(make|copy)\b/gm)) {
    const { args, end } = readArgs(code, m.index + m[0].length), pos = args.filter((a) => !a.label);
    const str = pos.find((a) => code[a.from] === '"'), val = pos.find((a) => a !== str), at = (l) => args.find((a) => a.label === l) ?? null, ports = at('ports');
    if (!str) continue;
    const list = ports && code[ports.from] === '[' ? listItems(code, ports.from, ports.to).map((x) => { const p = /^\(\s*"([^"]+)"\s*,\s*([\s\S]*)\)$/.exec(x.text); return p && { name: p[1], expr: p[2].trim() }; }).filter(Boolean) : [];
    out.push({ id: m[2], kind: m[3], indent: m[1], name: unquote(code.slice(str.from, str.to)), nameArg: str, value: val ?? null, valueText: val ? code.slice(val.from, val.to) : '', portsArg: ports, ports: list, atArg: at('at'), colorArg: at('color'), bedArg: at('bed'), start: m.index, head: m.index + m[0].length, end });
  }
  return out;
}
// Définition qui porte le solide et les ports : une copie renvoie à son original.
export function original(defs, d) { for (let n = 0; d?.kind === 'copy' && n < 50; n++) d = defs.find((x) => x.id === d.valueText); return d; }

// Pièces à ports pour le dialogue de liaison (ports d'une copie : ceux de l'original).
export const partsInCode = (code) => { const defs = partDefs(code); return defs.map((d) => ({ id: d.id, name: d.name, ports: (original(defs, d)?.ports ?? []).map((p) => p.name) })); };

// ---------- Appel d'assemblage ----------
export function assemblyCall(code) {
  const m = /\bAssembly\.(assemble|make)\b/.exec(code); if (!m) return null;
  const { args, end } = readArgs(code, m.index + m[0].length), lists = args.filter((a) => !a.label && code[a.from] === '['), lab = (l) => args.find((a) => a.label === l) ?? null;
  const parts = m[1] === 'assemble' ? lists[0] : null, joints = m[1] === 'assemble' ? lists[1] : lists[0];
  if (!joints || (m[1] === 'assemble' && !parts)) return null;
  const line = code.lastIndexOf('\n', code.lastIndexOf('Doc.return', m.index)) + 1;
  return { kind: m[1], head: m.index + m[0].length, end, parts, joints, ground: lab('ground'), couplings: lab('couplings'), stages: lab('stages'), line,
    partIds: parts ? listItems(code, parts.from, parts.to) : null, jointItems: listItems(code, joints.from, joints.to) };
}

// Liaison écrite « Joint.genre ~name:… Part.(a @: "p") Part.(b @: "q") » → champs ; null si autrement.
// Pièces gardées en place : la seconde est « (Part.in_place b Part.(a @: "p")) », et here est vrai.
export function parseJoint(text) {
  const m = /^Joint\.(fixed|revolute|prismatic|screw|cylindrical|pin_slot|planar|ball)\b/.exec(text); if (!m) return null;
  const { args } = readArgs(text, m[0].length), t = (a) => text.slice(a.from, a.to), lab = (l) => { const a = args.find((x) => x.label === l); return a ? t(a) : null; };
  const end = (x) => /^Part\.\(\s*([a-z_][\w']*)\s*@:\s*"([^"]+)"\s*\)$/.exec(x), ends = args.filter((a) => !a.label).map((a) => end(t(a)));
  const seat = args.filter((a) => !a.label)[1], w = seat && /^\(\s*Part\.in_place\s+([a-z_][\w']*)\s+(Part\.\([^)]*\))\s*\)$/.exec(t(seat)), from = w && end(w[2]), here = !!(from && ends[0] && from[1] === ends[0][1] && from[2] === ends[0][2]);
  if (here) ends[1] = [null, w[1], null];
  if (ends.length !== 2 || ends.some((e) => !e)) return null;
  const n = (s) => (s == null ? null : Number(s.replace(/[()\s]/g, ''))), range = (l) => lab(l)?.replace(/^\(|\)$/g, '').split(',').map(n) ?? null;
  return { kind: m[1], name: lab('name') ? unquote(lab('name')) : null, limits: range('limits'), travel: range('travel'), tilt: n(lab('tilt')), init: n(lab('init')), pitch: n(lab('pitch')), a: ends[0][1], pa: ends[0][2], b: ends[1][1], pb: ends[1][2], here };
}

const flo = (x) => { const s = String(Number(Number(x).toFixed(4))); return /[.e]/.test(s) ? s : s + '.'; };
export const num = (x) => (Number(x) < 0 ? `(${flo(x)})` : flo(x));
export const jointCode = (j) => `Joint.${j.kind} ~name:${JSON.stringify(j.name)}${j.pitch != null ? ` ~pitch:${num(j.pitch)}` : ''}${j.limits ? ` ~limits:(${j.limits.map(num).join(', ')})` : ''}${j.travel ? ` ~travel:(${j.travel.map(num).join(', ')})` : ''}${j.tilt != null ? ` ~tilt:${num(j.tilt)}` : ''}${j.init != null ? ` ~init:${num(j.init)}` : ''} Part.(${j.a} @: ${JSON.stringify(j.pa)}) ${j.here ? `(Part.in_place ${j.b} Part.(${j.a} @: ${JSON.stringify(j.pa)}))` : `Part.(${j.b} @: ${JSON.stringify(j.pb)})`}`;

// ---------- Réécritures ----------
const COLORS = ['(140, 154, 168)', '(220, 120, 40)', '(60, 130, 210)', '(80, 170, 90)', '(200, 70, 70)', '(150, 100, 190)', '(210, 170, 50)', '(70, 170, 170)'];
export const nextColor = (code) => COLORS[partDefs(code).length % COLORS.length];

// Applique des changements (positions dans le même texte) ; pour les fonctions qui enchaînent.
export const applyChanges = (code, changes) => [...changes].sort((a, b) => b.from - a.from || b.to - a.to).reduce((s, c) => s.slice(0, c.from) + (c.insert ?? '') + s.slice(c.to ?? c.from), code);

// Document à un solide → assemblage dont la première pièce est ce solide. null si le code n'a
// ne finit pas par « Doc.return X » (voir code_tail.js).
export function toAssembly(code, id, name) {
  const last = modelTail(code);
  if (!last?.ret || assemblyCall(code)) return null;
  const x = code.slice(last.value.from, last.value.to), solid = /^[\w'.]+$/.test(x) || /^(Shape\.)?\(.*\)$/.test(x) ? x : `(${x})`, i = last.indent;
  let s = code.slice(0, last.from - (last.own ? i.length : 0)) + (last.own ? '' : '\n') + `${i}let ${id} = Part.make ~color:${COLORS[0]} ${JSON.stringify(name)} ${solid} in\n${i}Doc.return\n${i}  (Assembly.assemble\n${i}     [ ${id} ]\n${i}     [])` + code.slice(last.to);
  s = s.replace(/^(let model\s*:\s*)(?:Cad\.)?Shape\.t(\s+(?:Cad\.)?Doc\.t)/m, '$1Cad_mech.Assembly.t$2').replace(/^\(\* Commencez par [^\n]*\*\)\n/m, '');
  return /^open Cad_mech\b/m.test(s) ? s : /^open Cad\b[^\n]*$/m.test(s) ? s.replace(/^open Cad\b[^\n]*$/m, (l) => `${l}\nopen Cad_mech`) : `open Cad_mech\n${s}`;
}
// Ajoute des pièces (« let id = def in ») devant l'assemblage, et leurs noms à sa liste.
export function addParts(code, defs) {
  const c = assemblyCall(code); if (!c?.parts) return null;
  const empty = !c.partIds.length;
  return [{ from: c.line, to: c.line, insert: defs.map((d) => `  let ${d.id} = ${d.def} in\n`).join('') },
    { from: empty ? c.parts.from + 1 : c.partIds.at(-1).to, to: empty ? c.parts.to - 1 : c.partIds.at(-1).to, insert: empty ? ` ${defs.map((d) => d.id).join('; ')} ` : defs.map((d) => `; ${d.id}`).join('') }];
}
// Ajoute des liaisons à la fin de la liste, une par ligne.
export function addJoints(code, js) {
  const c = assemblyCall(code); if (!c || !js.length) return [];
  const last = c.jointItems.at(-1), col = c.joints.from + 2 - (code.lastIndexOf('\n', c.joints.from) + 1), sep = `;\n${' '.repeat(col)}`;
  return last ? [{ from: last.to, to: last.to, insert: js.map((j) => sep + j).join('') }] : [{ from: c.joints.from + 1, to: c.joints.to - 1, insert: ` ${js.join(sep)} ` }];
}
export function removeItem(code, items, k) { // élément k d'une liste, avec son « ; »
  const it = items[k];
  return items.length === 1 ? { from: it.from, to: it.to, insert: '' } : k + 1 < items.length ? { from: it.from, to: items[k + 1].from, insert: '' } : { from: items[k - 1].to, to: it.to, insert: '' };
}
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
function relinkCouplings(code, to) {
  const c = assemblyCall(code), g = c?.couplings; if (!g || code[g.from] !== '[') return [];
  const items = listItems(code, g.from, g.to), out = [], gone = [];
  items.forEach((it, k) => {
    const names = [...it.text.matchAll(/\b(driver|driven)\s*=\s*("(?:[^"\\]|\\.)*")/g)].map((m) => ({ at: it.from + m.index + m[0].length - m[2].length, old: m[2], now: to(unquote(m[2])) }));
    if (names.some((n) => n.now == null)) gone.push(k); else for (const n of names) if (JSON.stringify(n.now) !== n.old) out.push({ from: n.at, to: n.at + n.old.length, insert: JSON.stringify(n.now) });
  });
  if (!gone.length) return out;
  const from = code.lastIndexOf('~couplings', g.from), s = from - (code[from - 1] === ' ' ? 1 : 0);
  if (gone.length === items.length) return [{ from: s, to: g.to, insert: '' }];
  return [{ from: g.from, to: g.to, insert: `[ ${items.filter((_, k) => !gone.includes(k)).map((it) => applyChanges(it.text, out.filter((x) => x.from >= it.from && x.to <= it.to).map((x) => ({ ...x, from: x.from - it.from, to: x.to - it.from })))).join('; ')} ]` }];
}
// Coordonnées d'une liaison : son nom suivi de ces suffixes (comme Cad_mech.Joint).
const SUFFIXES = { fixed: [], cylindrical: ['', '.z'], pin_slot: ['', '.x'], planar: ['', '.x', '.y'], ball: ['', '.x', '.y'] };
export const coordNames = (j) => (SUFFIXES[j.kind] ?? ['']).map((s) => j.name + s);
// Suivi des coordonnées quand la liaison [old] devient [now] (null : supprimée).
export const follow = (old, now) => (n) => { const k = coordNames(old).indexOf(n); if (k < 0) return n; const x = now && now.name + n.slice(old.name.length); return x != null && coordNames(now).includes(x) ? x : null; };
// Argument étiqueté d'une définition : remplacé, ou ajouté juste après Part.make / Part.copy.
export const setArg = (d, arg, label, text) => (arg ? { from: arg.from, to: arg.to, insert: arg.punned ? `${label}:${text}` : text } : { from: d.head, to: d.head, insert: ` ~${label}:${text}` });
// Étapes (parmi names) dont dépend le solide de la pièce d, où qu'elles soient écrites avant elle.
export function stepsOf(code, d, names) {
  const own = original(partDefs(code), d), before = code.slice(0, own.start), seen = new Set(), todo = [own.valueText];
  while (todo.length) for (const w of todo.pop().match(/[a-z_][\w']*/g) ?? []) if (names.includes(w) && !seen.has(w)) {
    seen.add(w); const at = before.lastIndexOf(`let%feat ${w} =`); if (at < 0) continue;
    const text = before.slice(at + 9 + w.length), end = text.search(/\n[ \t]*let\b/); todo.push(end < 0 ? text : text.slice(0, end));
  }
  return seen;
}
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
  const defs = partDefs(code), d = original(defs, defs.find((x) => x.id === id)); if (!d) return null;
  const same = d.ports.find((p) => p.expr.replace(/\s+/g, ' ') === expr.replace(/\s+/g, ' ')); if (same) return { name: same.name, change: null };
  let name = wanted, n = 2; while (d.ports.some((p) => p.name === name)) name = `${wanted}_${n++}`;
  const item = `(${JSON.stringify(name)}, ${expr})`, last = d.portsArg && listItems(code, d.portsArg.from, d.portsArg.to).at(-1);
  if (d.portsArg?.punned) return { name, change: { from: d.portsArg.to, to: d.portsArg.to, insert: `:(${item} :: ports)` } };
  if (last) return { name, change: { from: last.to, to: last.to, insert: `;\n${d.indent}      ${item}` } };
  if (d.portsArg) return { name, change: { from: d.portsArg.from, to: d.portsArg.to, insert: `[ ${item} ]` } };
  return { name, change: { from: d.end, to: d.end, insert: `\n${d.indent}    ~ports:[ ${item} ]` } };
}
// Étendue des étapes d'une pièce : les lignes entre la définition de pièce précédente (ou le
// début de model) et la sienne.
export function regionOf(code, d) {
  const defs = partDefs(code), prev = defs.filter((x) => x.start < d.start).at(-1), m = /^let model\b[^\n]*=\s*\n/m.exec(code);
  return { from: prev ? code.indexOf('\n', prev.end) + 1 : m ? m.index + m[0].length : 0, to: d.start };
}
// Retire une pièce : sa définition, ses étapes (les paramètres restent), son nom dans la liste,
// ses liaisons. Refus si une autre pièce en est la copie ou si une autre utilise ses étapes.
export function removePart(code, id) {
  const defs = partDefs(code), d = defs.find((x) => x.id === id), c = assemblyCall(code); if (!d || !c?.parts) return { error: 'Pièce introuvable dans le code.' };
  if (c.partIds.length === 1) return { error: 'C’est la seule pièce du document.' };
  const cp = defs.find((x) => x.kind === 'copy' && x.valueText === id); if (cp) return { error: `« ${cp.name} » est une copie de « ${d.name} » : supprimez d’abord la copie.` };
  const r = regionOf(code, d), text = code.slice(r.from, r.to), keepParams = text.split('\n').filter((l) => /^\s*let%param\b/.test(l)).map((l) => l + '\n').join('');
  const names = [...text.matchAll(/\blet(?:%feat|%sketch)?\s+([a-z_][\w']*)\s*=/g)].map((m) => m[1]).filter((n) => /\d$/.test(n)), rest = code.slice(d.end);
  const used = names.find((n) => new RegExp(`(?<![\\w'.~"])${n}(?![\\w'"])`).test(rest)); if (used) return { error: `« ${used} », étape de « ${d.name} », sert à une autre pièce.` };
  const joints = c.jointItems.map((it) => ({ it, j: parseJoint(it.text) })), keep = joints.filter(({ j }) => !j || (j.a !== id && j.b !== id)).map(({ it }) => it.text);
  const lost = joints.filter(({ j }) => j?.name && (j.a === id || j.b === id)).flatMap(({ j }) => coordNames(j));
  const col = ' '.repeat(c.joints.from + 2 - (code.lastIndexOf('\n', c.joints.from) + 1)), k = c.partIds.findIndex((x) => x.text === id);
  return { changes: [{ from: r.from, to: code.indexOf('\n', d.end) + 1, insert: keepParams }, ...(k >= 0 ? [removeItem(code, c.partIds, k)] : []), { from: c.joints.from, to: c.joints.to, insert: keep.length ? `[ ${keep.join(`;\n${col}`)} ]` : '[]' }, ...relink(code, (n) => (lost.includes(n) ? null : n))], joints: joints.length - keep.length };
}

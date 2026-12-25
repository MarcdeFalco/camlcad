// Pièces et liaisons lues dans le code, quelle que soit la façon de les écrire : « let x = Part.make … »,
// « solide |> Part.make … », « let … and … », pièce rendue par une fonction de la personne
// (« let est = mur "est" … »), liaison nommée par un let. Lecture lexicale, voir code_tail.js.
import { words } from './code_tail.js';
import { readArgs, listItems, unquote } from './code_args.js';

const OPEN = new Set(['(', '[', '{', 'begin']), CLOSE = new Set([')', ']', '}', 'end']), TOP = /^(let|open|module|type|exception|include|external)$/;
const memo = (f) => { let last = null, r; return (code) => { if (code !== last) { r = f(code); last = code; } return r; }; }; // relu à chaque clic, sur le même texte
const lineStart = (code, i) => code.lastIndexOf('\n', i - 1) + 1;
export const lineOf = (code, i) => code.slice(0, i).split('\n').length;

// Liaisons du code : { id, fn (fonction), ext (« feat », « param »…), from, to (l'expression), start (son mot-clé),
// nameAt, group: { from, to (après « in » ; null au niveau du fichier), items } }.
export const bindings = memo((code) => {
  const w = words(code), out = [], top = (k) => TOP.test(w[k].t) && (w[k].i === 0 || code[w[k].i - 1] === '\n');
  for (let k = 0; k < w.length; k++) {
    if (!/^let[*+]?$/.test(w[k].t) || ['open', 'module', 'exception'].includes(w[k + 1]?.t)) continue;
    const group = { from: w[k].i, to: null, items: [] };
    for (let q = k; q != null; ) {
      let j = q + 1, ext = null, d = 0, lets = 0;
      if (w[j]?.t === '%') { ext = w[j + 1]?.t; j += 2; }
      if (w[j]?.t === 'rec') j++;
      const name = w[j], named = name && /^[a-z_]/.test(name.t), colon = w[j + 1]?.t === ':';
      const fn = !named || !(colon || w[j + 1]?.t === '=');
      while (j < w.length && !(w[j].t === '=' && d === 0)) { if (OPEN.has(w[j].t)) d++; else if (CLOSE.has(w[j].t)) d--; j++; }
      let e = j + 1; d = 0;
      for (; e < w.length; e++) {
        const { t } = w[e];
        if (OPEN.has(t)) d++; else if (CLOSE.has(t)) { if (--d < 0) break; }
        else if (d) continue;
        else if (top(e) || t === ';;') break;
        else if (/^let[*+]?$/.test(t)) lets++;
        else if (t === 'in') { if (!lets) break; lets--; } else if (/^and[*+]?$/.test(t) && !lets) break;
      }
      if (e > j + 1 && named) { const b = { id: name.t, fn, ext, star: w[k].t !== 'let', from: w[j + 1].i, to: w[e - 1].e, words: w.slice(j + 1, e), start: w[q].i, nameAt: name.i, group }; group.items.push(b); out.push(b); }
      if (w[e]?.t === 'in') group.to = w[e].e;
      q = /^and[*+]?$/.test(w[e]?.t ?? '') ? e : null;
    }
  }
  return out;
});
// Liaisons dont le nom se lit à la position at : définies avant, hors des autres définitions ; la dernière si un nom est repris.
export function visibleAt(code, at) {
  const all = bindings(code), out = new Map();
  for (const b of all) if ((b.group.to ?? b.to) <= at && !all.some((y) => y !== b && y.from <= b.start && b.start < y.to && !(y.from <= at && at <= y.to))) out.set(b.id, b);
  return out;
}
// Dernière expression d'une liaison : après ses propres « let … in ».
export function spine(w) {
  let k = 0;
  while (/^let[*+]?$/.test(w[k]?.t ?? '')) {
    let lets = 0, d = 0, j = k;
    for (; j < w.length; j++) { const { t } = w[j]; if (OPEN.has(t)) d++; else if (CLOSE.has(t)) d--; else if (d) continue; else if (/^let[*+]?$/.test(t)) lets++; else if (t === 'in' && --lets === 0) break; }
    k = j + 1;
  }
  return w.slice(k);
}
// Noms des pièces qu'une liaison ou l'assemblage désigne : « x @: », élément de liste, ~ground.
const used = (code, id) => new RegExp(`(?<![\\w'.])${id}\\s*@:|~ground:\\s*${id}(?![\\w'])|[[;]\\s*${id}\\s*[;\\]]|in_place\\s+${id}(?![\\w'])`).test(code);

// Pièces : { id, kind: 'make' | 'copy' | 'call' (rendue par une fonction, callee), name, nameArg, value (solide), ports, …Arg,
// start (devant sa liaison : où écrire une étape), head (après Part.make), end, from (début de l'expression), text }.
export const partDefs = memo((code) => {
  const out = [];
  for (const b of bindings(code)) {
    if (b.fn || b.ext || b.star) continue;
    const w = spine(b.words); if (!w.length) continue;
    let d = 0, pipe = -1; w.forEach((x, i) => { if (OPEN.has(x.t)) d++; else if (CLOSE.has(x.t)) d--; else if (!d && x.t === '|>') pipe = i; });
    const from = w[0].i, end = b.to, q = pipe < 0 ? from : w[pipe + 1]?.i, m = q == null ? null : /^(?:Cad_mech\.)?Part\.(make|copy)\b/.exec(code.slice(q, q + 40));
    const own = lineStart(code, b.group.from), alone = !code.slice(own, b.group.from).trim(), at = { id: b.id, binding: b, from, end, text: code.slice(from, end), start: alone ? own : b.group.from, indent: /^[ \t]*/.exec(code.slice(own))[0] };
    if (m) {
      const head = q + m[0].length, { args, end: stop } = readArgs(code, head), pos = args.filter((a) => !a.label), arg = (l) => args.find((a) => a.label === l) ?? null, ports = arg('ports');
      const str = pos.find((a) => code[a.from] === '"'), rest = code.slice(stop, end).match(/^\s*@@\s*/);
      if (!str) continue;
      const val = pos.find((a) => a !== str) ?? (pipe > 0 ? { from, to: w[pipe - 1].e } : rest ? { from: stop + rest[0].length, to: end } : null), raw = val ? code.slice(val.from, val.to) : '';
      const list = ports && code[ports.from] === '[' ? listItems(code, ports.from, ports.to).map((x) => { const p = /^\(\s*"([^"]+)"\s*,\s*([\s\S]*)\)$/.exec(x.text); return p && { name: p[1], expr: p[2].trim() }; }).filter(Boolean) : [];
      out.push({ ...at, kind: m[1], name: unquote(code.slice(str.from, str.to)), nameArg: str, value: val, valueText: rest || pipe > 0 ? (/^[\w'.]+$/.test(raw) ? raw : `(${raw})`) : raw, portsArg: ports, ports: list, atArg: arg('at'), colorArg: arg('color'), bedArg: arg('bed'), head });
    } else if (pipe < 0 && /^[a-z_][\w']*$/.test(w[0].t) && used(code, b.id)) {
      const { args, end: stop } = readArgs(code, w[0].e), str = args.filter((a) => code[a.from] === '"');
      if (str.length !== 1 || stop !== end) continue; // un seul texte : le nom de la pièce
      out.push({ ...at, kind: 'call', callee: w[0].t, name: unquote(code.slice(str[0].from, str[0].to)), nameArg: str[0], value: null, valueText: '', portsArg: null, ports: [], atArg: null, colorArg: null, bedArg: null, head: null });
    }
  }
  return out;
});
// Définition qui porte le solide et les ports : une copie renvoie à son original.
export function original(defs, d) { for (let n = 0; d?.kind === 'copy' && n < 50; n++) { const o = defs.find((x) => x.id === d.valueText); if (!o) return d; d = o; } return d; }

// D'où vient une pièce que l'éditeur ne peut pas modifier : l'appel et sa ligne, ou la fonction.
export function whereMade(code, name) {
  const defs = partDefs(code), d = original(defs, defs.find((x) => x.name === name)), short = (s) => { const t = s.replace(/\s+/g, ' '); return t.length > 40 ? `${t.slice(0, 39)}…` : t; };
  const fn = d?.kind === 'call' && bindings(code).filter((b) => b.fn && b.id === d.callee && b.start < d.from).at(-1);
  if (fn) return `faite par la fonction « ${d.callee} » (ligne ${lineOf(code, fn.start)})`;
  if (d) return `écrite « ${short(d.text)} » (ligne ${lineOf(code, d.from)})`;
  const k = words(code).find((x) => x.t === JSON.stringify(name));
  return k ? `écrite à la main (ligne ${lineOf(code, k.i)})` : 'écrite à la main, dans une fonction ou une répétition du code';
}
// Vrai si des étapes (let%feat) peuvent s'écrire devant la pièce : dans model, ou dans une fonction qui en contient.
export function takesSteps(code, d) {
  const heads = [...code.matchAll(/^let\s+(?:rec\s+)?([a-z_][\w']*)/gm)], h = heads.filter((m) => m.index < d.start).at(-1);
  return !h || h[1] === 'model' || /\blet%(feat|sketch|param)\b|\bDoc\.return\b/.test(code.slice(h.index, heads.find((m) => m.index > d.start)?.index ?? code.length));
}

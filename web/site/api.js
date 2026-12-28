// L'API vue depuis l'éditeur de code : complétion, type et documentation au survol, et une phrase
// d'aide sous les erreurs OCaml les plus fréquentes. L'index (api.json) est tiré des .mli par
// web/gen_api ; sans lui, l'éditeur marche comme avant.
import { EditorState } from '@codemirror/state';
import { hoverTooltip } from '@codemirror/view';

let API = {}, short = new Map(); // short : « V3 », « Shape »… → chemin complet
export const loaded = fetch('api.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((a) => {
  API = a; short = new Map(Object.keys(a).map((p) => [p.split('.').at(-1), p]));
});

// Module écrit « V3 », « Geom.V3 », « Cad.Shape » → ses valeurs.
const members = (path) => API[path.replace(/^Cad\./, '')] ?? API[short.get(path)] ?? null;

// Module ouvert localement autour de `pos` : « Shape.( … | … ) », « Sketch.[ … ».
export function localOpen(text) {
  let depth = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    const c = text[i];
    if (c === ')' || c === ']') depth++;
    else if (c === '(' || c === '[') {
      if (depth) { depth--; continue; }
      const m = /([A-Z][\w']*(?:\.[A-Z][\w']*)*)\.$/.exec(text.slice(Math.max(0, i - 60), i));
      if (m && members(m[1])) return m[1];
    }
    if (depth === 0 && /\n(?=let )/.test(text.slice(i, i + 5))) return null; // définition précédente
  }
  return null;
}

const option = (v, boost = 0) => ({ label: v.n, detail: v.t, info: v.d || undefined, type: v.t.includes('->') ? 'function' : 'constant', boost });
const KEYWORDS = [
  ['let%feat', 'let%feat nom = Shape.(…) in', 'Une étape de la pièce : elle apparaît dans l’historique.'],
  ['let%param', 'let%param nom = 10. [@range 1., 50.] [@unit "mm"] in', 'Une cote réglable, montrée dans Paramètres.'],
  ['let%sketch', 'let%sketch nom = … in', 'Une esquisse contrainte.'],
].map(([label, detail, info]) => ({ label, detail, info, type: 'keyword' }));

export function complete(context) {
  const w = context.matchBefore(/[A-Za-z_][\w'.%]*/), text = context.state.doc.sliceString(0, context.pos);
  if (!w || (w.from === w.to && !context.explicit)) return null;
  const dot = w.text.lastIndexOf('.');
  if (dot > 0) {
    const path = w.text.slice(0, dot), vals = members(path);
    if (vals) return { from: w.from + dot + 1, options: vals.map((v) => option(v)), validFor: /^[\w']*$/ };
    const sub = Object.keys(API).filter((p) => p.startsWith(`${path}.`)).map((p) => ({ label: p.slice(path.length + 1), type: 'namespace' }));
    return sub.length ? { from: w.from + dot + 1, options: sub, validFor: /^[\w']*$/ } : null;
  }
  if (/\(\*(?:(?!\*\)).)*$/s.test(text)) return null; // commentaire
  const inner = localOpen(text.slice(0, w.from)), names = new Set();
  for (const m of text.slice(0, w.from).matchAll(/\b(?:let|and)(?:%\w+|[*+])?\s+([a-z_][\w']*)/g)) if (m[1].length > 1 && m[1] !== 'open' && m[1] !== 'rec') names.add(m[1]);
  const modules = [...short.keys()].map((n) => ({ label: /\bopen Geom\b/.test(text) || !short.get(n).startsWith('Geom.') ? (short.get(n).startsWith('Cad_') ? short.get(n) : n) : short.get(n), type: 'namespace' }));
  return {
    from: w.from, validFor: /^[\w'%]*$/,
    options: [...(inner ? members(inner).map((v) => option(v, 2)) : []), ...[...names].map((label) => ({ label, type: 'variable', boost: 1 })), ...modules, ...KEYWORDS],
  };
}

// Valeur nommée sous le curseur : « Shape.cube », ou « cube » dans « Shape.( … ) ».
function valueAt(doc, pos) {
  const line = doc.lineAt(pos);
  for (const m of line.text.matchAll(/(?:[A-Z][\w']*\.)*[a-z_][\w']*/g)) {
    const from = line.from + m.index, to = from + m[0].length;
    if (pos < from || pos > to) continue;
    const dot = m[0].lastIndexOf('.'), path = dot > 0 ? m[0].slice(0, dot) : localOpen(doc.sliceString(0, from));
    const v = path && members(path)?.find((x) => x.n === m[0].slice(dot + 1));
    return v ? { from, to, path, v } : null;
  }
  return null;
}
const card = ({ path, v }) => {
  const d = Object.assign(document.createElement('div'), { className: 'api-tip' });
  d.append(Object.assign(document.createElement('code'), { textContent: `${path}.${v.n} : ${v.t}` }));
  if (v.d) d.append(Object.assign(document.createElement('div'), { textContent: v.d }));
  return d;
};
export const apiHelp = [
  EditorState.languageData.of(() => [{ autocomplete: complete }]),
  hoverTooltip((view, pos) => { const a = valueAt(view.state.doc, pos); return a && { pos: a.from, end: a.to, above: true, create: () => ({ dom: card(a) }) }; }),
];

// ---------- Aide sous les erreurs ----------
// Noms qu'on essaie en venant d'ailleurs (Fusion, OpenSCAD, CadQuery).
const ALIAS = { box: 'cube', block: 'cube', cuboid: 'cube', ball: 'sphere', move: 'translate', difference: 'a - b', subtract: 'a - b', cut: 'a - b', intersection: 'a * b', fuse: 'union', add: 'union', lathe: 'revolve', square: 'rect', rectangle: 'rect', disc: 'circle', disk: 'circle' };
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function nearest(name, vals) {
  const alias = ALIAS[name];
  if (alias && (alias.includes(' ') || vals.some((v) => v.n === alias))) return alias;
  const near = vals.map((v) => [v.n.startsWith(name) || name.startsWith(v.n) ? 1 : distance(name, v.n), v.n]).sort((a, b) => a[0] - b[0])[0];
  return near && near[0] <= Math.max(1, name.length / 3) ? near[1] : null;
}

// Fonction appliquée autour de l'erreur : la dernière valeur connue avant elle, sur sa ligne.
function calledBefore(doc, pos) {
  const line = doc.lineAt(Math.min(pos, doc.length));
  let found = null;
  for (const m of line.text.matchAll(/(?:[A-Z][\w']*\.)*[a-z_][\w']*/g)) { if (line.from + m.index > pos) break; const v = valueAt(doc, line.from + m.index); if (v && v.v.t.includes('->')) found = v; }
  return found;
}

// Phrase à ajouter au message d'OCaml, ou null. error : { message, line, col } ; doc : texte de l'éditeur.
export function explain(error, doc) {
  const msg = error.message, own = msg.includes('"(camlcad)"');
  if (own && /Unbound value model/.test(msg)) return 'Le fichier doit définir « model », la pièce affichée : let model : Shape.t Doc.t = …';
  if (own && /has type\s+Cad\.Shape\.t\s+but an expression was expected of type\s+Cad\.Shape\.t Cad\.Doc\.t/.test(msg)) return '« model » est une forme seule : écrivez let model = Doc.return (votre forme).';
  const un = /Unbound value ((?:[A-Z][\w']*\.)*)([a-z_][\w']*)/.exec(msg);
  if (un) {
    const at = error.line > 0 ? doc.line(Math.min(error.line, doc.lines)).from + error.col : 0;
    const path = un[1].slice(0, -1) || localOpen(doc.sliceString(0, at)), vals = path && members(path), n = vals && nearest(un[2], vals);
    if (n) return n.includes(' ') ? `Avec ${path}, cela s’écrit ${path}.(${n}).` : `Vouliez-vous dire ${path}.${n} ?`;
    if (vals) return null;
    const home = Object.keys(API).filter((p) => API[p].some((v) => v.n === un[2]));
    return home.length && home.length < 4 ? `« ${un[2]} » existe dans ${home.join(', ')}.` : null;
  }
  const mod = /Unbound module ([A-Z][\w']*)/.exec(msg)?.[1], full = mod && short.get(mod);
  if (full?.includes('.')) return `« ${mod} » est dans ${full.split('.')[0]} : ajoutez « open ${full.split('.')[0]} » en tête du fichier.`;
  if (/has type\s+int but an expression was expected of type\s+float/.test(msg)) {
    const n = error.line > 0 && /^\d+(?![\d.])/.exec(doc.line(Math.min(error.line, doc.lines)).text.slice(error.col))?.[0];
    return `Les longueurs sont des nombres décimaux : ${n || 12}. au lieu de ${n || 12} (et +. -. *. /. pour calculer).`;
  }
  if (/cannot be applied (without|with) label|applied to too many arguments|is not a function|expression was expected of type/.test(msg) && error.line > 0) {
    const f = calledBefore(doc, doc.line(Math.min(error.line, doc.lines)).from + error.col);
    if (f) return `${f.path}.${f.v.n} : ${f.v.t}`;
  }
  return null;
}

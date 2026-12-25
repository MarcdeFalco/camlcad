// Insertions dans le code (le code reste la seule source de vérité) : feature combinée au
// résultat, plan de construction, noms libres, esquisses et plans présents dans le code.
import { evalExpr } from './expr.js'; import { namedValues } from './ocaml_value.js';
import { basePlanes, frameFromNumbers, facePlanes } from './planes.js';
import { isolateHistory } from '@codemirror/commands';
import { findSketch } from './sketch_parse.js';
import { modelTail, letEnd } from './code_tail.js'; import { unmask } from './open_names.js';

// Chaque commande de l'éditeur est une étape d'annulation à part (même rapprochée de la précédente).
export const step = isolateHistory.of('full');

// ctx : view (CodeMirror), notify(texte, erreur?), changed() (réévaluer tout de suite),
// beforeInsert() (fin de commande : sélection effacée), component() (définition du composant actif d'un
// assemblage, voir assembly_code.js ; { error } si aucun n'est actif ; null hors d'un assemblage),
// newBody(code, { feat, inlay }) (nouveau corps : une pièce de plus dans l'assemblage ; voir components.js),
// region() (ses étapes dans le code (scopeOf), et de celles des pièces posées au même endroit (shared) : les plans et
// esquisses des autres sont ignorés).
export function codeEdits({ view, notify, changed, beforeInsert, journal = () => null, component = () => null, region = () => null, newBody = null }) {
  // Où insérer : avant la fin du modèle, « Doc.return X » (X est le résultat ; voir code_tail.js), ou, dans un assemblage, avant
  // « let pièce = Part.make … X in » du composant actif. { index, prev : X, from, to : place de X }
  const lastReturn = () => {
    const doc = view.state.doc.toString(), part = component();
    if (part) return part.error ? null : { index: part.start, prev: part.valueText, from: part.value.from, to: part.value.to, indent: part.indent };
    const e = modelTail(doc); if (!e) return null;
    const at = { index: e.own ? doc.lastIndexOf('\n', e.from - 1) + 1 : e.from, own: e.own, from: e.from, to: e.to, indent: e.indent, ret: true };
    if (e.ret) { const x = doc.slice(e.value.from, e.value.to); return { ...at, prev: e.loose && !/^[\w'.]+$/.test(x) ? `(${x})` : x }; }
    // Une autre action rend la forme (« Doc.feature … », « if … then Doc.return a else … ») : nommée, puis combinée.
    const open = /\bopen (?:Cad\.)?Doc\.Syntax\b/.test(doc) ? '' : 'let open Doc.Syntax in\n' + e.indent, name = `forme${nextIndex()}`;
    return { ...at, prev: name, lead: `${open}let* ${name} = ${doc.slice(e.from, e.to)} in\n` };
  };
  const noTarget = (what) => notify(component()?.error ?? `Je ne trouve pas la fin de « let model = … » ${what}.`, true);
  // Noms de la personne que « Shape.( … ) » masquerait (étape nommée « cube ») : voir open_names.js.
  const clear = (t, code) => { const r = unmask(view.state.doc.toString(), t.index, code); return r.lets.map((l) => `${t.indent || '  '}${l}\n`).join('') + r.text; };
  // Écrit [code] devant et remplace le résultat par [res], en une étape d'annulation.
  const write = (t, code, res) => {
    const ins = clear(t, code);
    const text = t.own === false ? `\n${ins}${t.indent}` : ins; // fin de modèle sur la même ligne que ce qui précède
    beforeInsert();
    view.dispatch({ changes: res && t.lead ? [{ from: t.from, to: t.to, insert: `${t.lead}${ins}${t.indent}Doc.return ${res}` }]
      : [{ from: t.index, to: t.index, insert: text }, ...(res ? [{ from: t.from, to: t.to, insert: (t.ret ? 'Doc.return ' : '') + res }] : [])], annotations: step });
    changed();
  };
  // Insère une feature avant le résultat X et la combine : X + f, X - f ou X * f.
  // op « inlay » : la feature est creusée dans le résultat et devient une pièce encastrée d'une autre
  // couleur ; [inlay] : { name, color: '(r, v, b)' }.
  function insertFeature(code, feat, op, n, inlay) {
    const t = lastReturn();
    if (!t) { noTarget('où insérer la feature'); return; }
    let ins = code, res = feat;
    if (!/^(Shape\.)?empty$/.test(t.prev)) {
      if (op === 'new') { beforeInsert(); newBody(clear(t, code), { feat }); return; }
      if (op === 'inlay') { beforeInsert(); inlaid(t, code, feat, { ...inlay, rest: `resultat${n}` }); return; }
      res = `resultat${n}`;
      ins += `  let%feat ${res} = Shape.(${t.prev} ${{ join: '+', cut: '-', intersect: '*' }[op]} ${feat}) in\n`;
    }
    write(t, ins, res);
  }
  // La pièce creusée est citée dans deux « Shape.( … ) » écrits par inlay.js : sous son nom de rechange, le cas échéant.
  function inlaid(t, code, feat, inlay) {
    const u = unmask(view.state.doc.toString(), t.index, `${code}Shape.(${t.prev} - ${feat})`), lets = u.lets.map((l) => `${t.indent || '  '}${l}\n`).join('');
    newBody(lets + u.text.slice(0, u.text.lastIndexOf('Shape.(')), { feat, inlay: { ...inlay, prev: u.as(t.prev) } });
  }
  // Liaisons insérées telles quelles avant le résultat (esquisse gardée seule).
  function insertLets(code) { const t = lastReturn(); if (t) write(t, code, null); else noTarget('où insérer'); }
  // Remplace le résultat X par une feature « name = expr(X) » (déplacer…).
  function insertResult(name, expr) {
    const t = lastReturn();
    if (t) write(t, `  let%feat ${name} = ${expr(t.prev)} in\n`, name); else noTarget('à transformer');
  }
  // Paramètre utilisateur : « let%param nom = v [@unit …] in » au début du corps de model, après
  // les paramètres déjà là (ils restent dans l'ordre où on les a créés, comme dans Fusion).
  function insertParam(name, v, unit) {
    const doc = view.state.doc.toString(), m = /^let model\b[^\n]*=\s*\n/m.exec(doc);
    if (!m) { notify('Pas de « let model … = » où ajouter le paramètre.', true); return; }
    const next = /[ \t]*let%param\b[^\n]*\n/y; let at = m.index + m[0].length;
    for (next.lastIndex = at; next.exec(doc); ) at = next.lastIndex;
    // Nombre entier (dents, copies…) : écrit sans point, let%param en fait un int.
    const int = unit === 'int'; if (int) v = Math.round(v);
    let lit = String(Number(v.toPrecision(10))); if (!int && !/[.e]/.test(lit)) lit += '.';
    const u = unit === 'mm' ? ' [@unit "mm"]' : unit === 'deg' ? ' [@unit "°"]' : '';
    const lo = int && v > 0 ? 1 : v > 0 ? v / 4 : v - 10, hi = v > 0 ? v * 4 : v + 10, f = (x) => { if (int) return String(Math.round(x)); let s = String(Number(x.toPrecision(6))); return /[.e]/.test(s) ? s : s + '.'; };
    view.dispatch({ changes: { from: at, insert: `  let%param ${name} = ${lit} [@range ${f(lo)}, ${f(hi)}]${u} in\n` } , annotations: step });
    changed();
    notify(`Paramètre « ${name} » créé.`);
  }
  const inside = (m) => { const r = region(); return !r || r.has(m.index) || (r.shared ?? []).some((x) => m.index >= x.from && m.index < x.to); };
  // Plan de construction : aussi ceux d'un composant écrit avant celui qui est ouvert (déjà définis,
  // comme dans Fusion où le plan milieu d'une fente sert à esquisser le crochet de l'autre pièce).
  const inScope = (m) => { const r = region(); return inside(m) || (r && m.index < r.from); };
  // Plans de construction : « let planN = Geom.Plane.offset d Geom.Plane.xy » (plan décalé).
  function constructionPlanes() {
    const out = {};
    const doc = view.state.doc.toString(), faces = facePlanes(doc, journal());
    // Référence : plan d'origine, plan déjà nommé (décalé, de face), ou « (Face.on feature "nom") ».
    for (const m of doc.matchAll(/let\s+([a-z_][\w']*)\s*=\s*Geom\.Plane\.offset\s+([^\n]+?)\s+(?:Geom\.Plane\.(xy|xz|yz)\b|([a-z_][\w']*) in\b|\((Face\.(?:frame [a-z_][\w']* \d+|on [a-z_][\w']* "[^"]*"))\))/g)) {
      if (!inScope(m)) continue;
      const base = m[3] ? basePlanes[m[3].toUpperCase()].frame : m[4] ? (out[m[4]] ?? faces[m[4]] ?? alias(doc, m[4], out))?.frame : facePlanes(`let f = ${m[5]} in`, journal()).f?.frame, d = evalExpr(m[2], namedValues(doc, m.index, journal()?.params ?? [])); // distance : nombre ou expression
      if (!base || !Number.isFinite(d)) continue;
      out[m[1]] = { frame: { ...base, origin: base.origin.clone().addScaledVector(base.z, d) }, code: m[1], label: m[1], line: view.state.doc.lineAt(m.index).number };
    }
    // Plan milieu, plan à un angle : repère littéral marqué « (* construction *) ».
    const n = '\\(?\\s*(-?[\\d.e-]+)\\s*\\)?', v = `\\(Geom\\.V3\\.v ${n} ${n} ${n}\\)`;
    const lit = new RegExp(`let\\s+([a-z_][\\w']*)\\s*=\\s*\\(\\* construction \\*\\)\\s*Geom\\.Frame\\.make ~origin:${v} ~x:${v} ~z:${v}`, 'g');
    for (const m of view.state.doc.toString().matchAll(lit)) if (inScope(m))
      out[m[1]] = { frame: frameFromNumbers(m.slice(2, 11).map(Number)), code: m[1], label: m[1], line: view.state.doc.lineAt(m.index).number };
    return out;
  }
  // « let plan3 = plan2 in » ou « let plan1 = Geom.Plane.xy in » (plan d'une esquisse gardée).
  const alias = (doc, name, out) => { const e = new RegExp(`let ${name} = ([\\w.']+) in\\b`).exec(doc)?.[1], b = /^Geom\.Plane\.(xy|xz|yz)$/.exec(e ?? ''); return b ? basePlanes[b[1].toUpperCase()] : out[e]; };
  // Insère « let planN = … in » avant le dernier Doc.return (plan de construction, pas de matière).
  function insertPlane(code) {
    const t = lastReturn();
    if (!t) { noTarget('où insérer le plan'); return; }
    const name = `plan${nextIndex()}`;
    write(t, `${t.indent}let ${name} = ${code} in\n`, null);
    notify(`Plan de construction « ${name} » : Esquisse (S) s’y pose.`);
    return name;
  }
  // Esquisse écrite à la main : de « let%sketch nom » à son « in », lignes entières.
  const handSketch = (doc, name) => {
    const at = new RegExp(`let%sketch\\s+${name}(?![\\w'])`).exec(doc)?.index, end = at == null ? null : letEnd(doc, at); if (end == null) return null;
    const line = doc.lastIndexOf('\n', at - 1) + 1, own = !doc.slice(line, at).trim(), nl = /^[ \t]*\n/.exec(doc.slice(end));
    return { header: own ? line : at, end: end + (own && nl ? nl[0].length : 0) };
  };
  // Supprimer une esquisse (menu du navigateur) : son bloc « let%sketch … in », et le plan
  // « let planN = … in » juste au-dessus s'il ne sert qu'à elle. Refusé tant qu'une étape l'utilise.
  function deleteSketch(name) {
    const doc = view.state.doc.toString(), b = findSketch(doc, name) ?? handSketch(doc, name), word = (n) => new RegExp(`(?<![\\w'])${n}(?![\\w'])`);
    if (!b) { notify(`« ${name} » : je ne trouve pas où elle finit, supprimez-la dans le code.`, true); return; }
    let from = b.header, to = b.end ?? b.to + '  in\n'.length;
    const user = doc.slice(to).split('\n').findIndex((l) => word(name).test(l));
    if (user >= 0) { notify(`« ${name} » sert encore (ligne ${view.state.doc.lineAt(to).number + user}) : supprimez d'abord l'étape qui l'utilise.`, true); return; }
    const top = doc.lastIndexOf('\n', from - 2) + 1, pl = /^ *let ([a-z_][\w']*) = [^\n]* in\n$/.exec(doc.slice(top, from));
    if (pl && !word(pl[1]).test(doc.slice(0, top) + doc.slice(from))) from = top; // plan de cette esquisse seulement
    beforeInsert();
    view.dispatch({ changes: { from, to }, annotations: step });
    changed();
    notify(`Esquisse « ${name} » supprimée (Ctrl+Z pour annuler).`);
  }
  // Supprimer un plan de construction (menu du navigateur) : sa ligne « let planN = … in », si rien ne l'utilise.
  function deletePlane(name) {
    const doc = view.state.doc.toString(), m = new RegExp(`^[ \\t]*let ${name} = [^\\n]* in\\n`, 'm').exec(doc), word = new RegExp(`(?<![\\w'])${name}(?![\\w'])`);
    if (!m) { notify(`« ${name} » s'écrit sur plusieurs lignes : supprimez-le dans le code.`, true); return; }
    const rest = doc.slice(0, m.index) + doc.slice(m.index + m[0].length), use = word.exec(rest);
    if (use) { notify(`« ${name} » sert encore (ligne ${view.state.doc.lineAt(use.index < m.index ? use.index : use.index + m[0].length).number}) : supprimez d'abord ce qui est posé dessus.`, true); return; }
    beforeInsert();
    view.dispatch({ changes: { from: m.index, to: m.index + m[0].length }, annotations: step });
    changed();
    notify(`Plan « ${name} » supprimé (Ctrl+Z pour annuler).`);
  }
  // Numéro libre : un de plus que le plus grand suffixe des noms liés par let / let%feat / let%sketch
  // (tous les noms générés : esquisse3, echelle4…), quel que soit leur préfixe.
  const nextIndex = () => 1 + Math.max(0, ...[...view.state.doc.toString().matchAll(/\blet(?:%\w+)?\s+[a-z_]+?(\d+)\s*=/g)].map((m) => Number(m[1])));
  const sketchesInCode = () => [...view.state.doc.toString().matchAll(/let%sketch\s+([a-z_][\w']*)/g)].filter(inside).map((m) => ({ name: m[1], line: view.state.doc.lineAt(m.index).number }));
  const allPlanes = () => ({ ...basePlanes, ...constructionPlanes(), ...facePlanes(view.state.doc.toString(), journal()) }); // plans de face : pas dans « Construction »
  const resultExpr = () => lastReturn()?.prev ?? 'Shape.empty';
  return { resultExpr, deleteSketch, deletePlane, insertFeature, insertLets, insertResult, insertParam, insertPlane, constructionPlanes, allPlanes, nextIndex, sketchesInCode };
}

// Positions au format __POS__ : colonnes en octets depuis le début de la ligne.
export function locRangeIn(view, loc) {
  const line = view.state.doc.line(loc.line);
  const enc = new TextEncoder(), text = view.state.doc.sliceString(line.from, view.state.doc.length);
  const toChars = (bytes) => { let b = 0, i = 0; while (b < bytes && i < text.length) { b += enc.encode(text[i]).length; i++; } return i; };
  return { from: line.from + toChars(loc.start_col), to: line.from + toChars(loc.end_col) };
}

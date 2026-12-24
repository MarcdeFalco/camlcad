// Fin d'un modèle OCaml, lue sans se fier à la mise en page : l'expression rendue par « model »,
// quelle que soit son écriture (« Doc.return x », sur plusieurs lignes, « … |> Doc.return »,
// « Doc.feature … »), et la fin d'une liaison « let … in ». Lecture lexicale (chaînes et commentaires
// sautés) : aucune évaluation, null si le code n'a pas cette forme.

// Mots et signes du code : { t, i, e }. Chaînes, commentaires et caractères sautés entiers.
export function words(code, from = 0) {
  const out = [], re = /\(\*|"(?:[^"\\]|\\[\s\S])*"|\{([a-z_]*)\|[\s\S]*?\|\1\}|'(?:[^'\\\n]|\\[^\n]{1,3}?)'|let[*+]|and[*+]|[A-Za-z_][\w']*|[\d][\w.]*|\|>|@@|\|\||;;|[-+*/=<>@^|&!:.%~?;,()[\]{}]/g;
  re.lastIndex = from;
  for (let m; (m = re.exec(code)); ) {
    if (m[0] === '(*') { // commentaires emboîtés
      let d = 1; const c = /\(\*|\*\)/g; c.lastIndex = re.lastIndex;
      for (let k; d && (k = c.exec(code)); ) { d += k[0] === '(*' ? 1 : -1; re.lastIndex = c.lastIndex; }
      if (d) return out;
      continue;
    }
    out.push({ t: m[0], i: m.index, e: re.lastIndex });
  }
  return out;
}
const OPEN = new Set(['(', '[', '{', 'begin']), CLOSE = new Set([')', ']', '}', 'end']), isLet = (t) => /^let[*+]?$/.test(t);
// « let open M in », « let%feat », « let* » : rang du « in » qui ferme le let en k.
function closing(w, k) {
  let lets = 0, d = 0;
  for (let j = k; j < w.length; j++) {
    const { t } = w[j];
    if (OPEN.has(t)) d++; else if (CLOSE.has(t)) { if (--d < 0) return -1; }
    else if (!d && isLet(t)) lets++; else if (!d && t === 'in' && --lets === 0) return j;
  }
  return -1;
}
// Fin (après « in ») de la liaison qui commence en from.
export function letEnd(code, from) { const w = words(code, from), k = w.length && isLet(w[0].t) ? closing(w, 0) : -1; return k < 0 ? null : w[k].e; }

// Expression finale de « let model … = … » : { from, to, indent, ret, value: { from, to } }. ret : elle s'écrit
// « Doc.return value » ou « value |> Doc.return » ; sinon c'est une autre action (Doc.feature…) et value est null.
export function modelTail(code) {
  const head = [...code.matchAll(/^let\s+model\b/gm)].at(-1); if (!head) return null;
  let w = words(code, head.index);
  const next = w.findIndex((x, k) => k > 0 && (x.t === ';;' || ((x.i === 0 || code[x.i - 1] === '\n') && /^(let|open|module|type|exception|include|external)$/.test(x.t)))); // déclaration suivante
  if (next > 0) w = w.slice(0, next);
  let d = 0, k = w.findIndex(({ t }) => { if (OPEN.has(t)) d++; else if (CLOSE.has(t)) d--; return !d && t === '='; });
  if (k < 0) return null;
  w = w.slice(k + 1);
  for (;;) {
    if (!w.length) return null;
    if (isLet(w[0].t)) { const j = closing(w, 0); if (j < 0) return null; w = w.slice(j + 1); continue; }
    // Tout entre parenthèses, « Doc.Syntax.( … ) » : dedans.
    const p = w.findIndex((x) => x.t === '('), path = p >= 0 && w.slice(0, p).every((x, i) => (i % 2 ? x.t === '.' : /^[A-Z]/.test(x.t))) && p % 2 === 0;
    if (path && match(w, p) === w.length - 1) { w = w.slice(p + 1, -1); continue; }
    break;
  }
  const from = w[0].i, to = w.at(-1).e, line = code.lastIndexOf('\n', from - 1) + 1, indent = /^[ \t]*/.exec(code.slice(line))[0], n = w.length;
  const is = (i, ...ts) => ts.every((t, j) => w[i + j]?.t === t), top = (f) => { let q = 0; return w.some((x) => { if (OPEN.has(x.t)) q++; else if (CLOSE.has(x.t)) q--; return !q && f(x.t); }); };
  const branches = /^(if|match|try|fun|function)$/.test(w[0].t) || top((t) => t === ';');
  const base = { from, to, indent, own: code.slice(line, from).trim() === '' };
  if (!branches && is(0, 'Doc', '.', 'return') && n > 3) {
    const at = is(3, '@@') ? 4 : 3;
    if (!w.slice(at).some((x, i, l) => ['|>', '@@'].includes(x.t) && l.slice(0, i).reduce((q, y) => q + OPEN.has(y.t) - CLOSE.has(y.t), 0) === 0)) return { ...base, ret: true, value: { from: w[at].i, to }, loose: at === 4 };
  }
  if (!branches && n > 4 && is(n - 4, '|>', 'Doc', '.', 'return')) return { ...base, ret: true, value: { from, to: w[n - 5].e }, loose: true };
  return { ...base, ret: false, value: null };
}
function match(w, p) { let d = 0; for (let j = p; j < w.length; j++) { if (OPEN.has(w[j].t)) d++; else if (CLOSE.has(w[j].t) && --d === 0) return j; } return -1; }

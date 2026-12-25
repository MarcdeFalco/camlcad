// Arguments, groupes et listes OCaml lus dans le code, commentaires et chaînes sautés (voir assembly_code.js).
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
export const skipBlank = (code, i) => { for (;;) { if (/\s/.test(code[i] ?? '')) i++; else if (code.startsWith('(*', i)) i = skipComment(code, i); else return i; } };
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
// Éléments d'une liste « [ a; b ] » dont le crochet ouvrant est en from. tail : après les commentaires qui suivent
// l'élément, là où s'écrit le suivant.
export function listItems(code, from, to) {
  const out = []; let i = from + 1, s = i, end = i; // end : fin du dernier mot, un commentaire qui suit l'élément n'en fait pas partie
  const push = () => { const a = skipBlank(code, s); let tail = i; while (/\s/.test(code[tail - 1])) tail--; if (end > a) out.push({ from: a, to: end, tail, text: code.slice(a, end) }); };
  while (i < to - 1) {
    const c = code[i];
    if (/\s/.test(c)) i++; else if (c === '(' && code[i + 1] === '*') i = skipComment(code, i);
    else if (c === ';') { push(); s = ++i; if (out.length) out.at(-1).note = lineNote(code, i); }
    else end = i = c === '"' ? skipString(code, i) : '([{'.includes(c) ? skipGroup(code, i) : i + 1;
  }
  push(); return out;
}
// Fin du commentaire qui finit la ligne juste après un « ; » : il parle de l'élément qui précède. null sinon.
function lineNote(code, i) {
  while (/[ \t]/.test(code[i])) i++;
  if (!code.startsWith('(*', i)) return null;
  const e = skipComment(code, i); return /^[ \t]*(\n|$)/.test(code.slice(e)) ? e : null;
}
export const unquote = (t) => { try { return JSON.parse(t); } catch { return t.slice(1, -1); } };

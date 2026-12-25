// Noms de la personne repris par un module ouvert : dans « Shape.(cube - trou) », « cube » est la fonction
// Shape.cube, pas l'étape « let%feat cube = … ». Une étape ou un paramètre qui porte un tel nom est donc
// cité sous un autre (« let cube_ = cube in »), écrit devant l'étape que l'éditeur ajoute.
import { words } from './code_tail.js';
import { skipGroup } from './code_args.js';
import { visibleAt } from './part_defs.js';

// Valeurs de Shape (vérifiées contre shape.mli par test_ui/code_souris_noms.spec.js).
export const SHAPE = 'empty cube cylinder sphere extrude revolve union place on translate rotate mirror scale takeoff loft sweep cavity shell rib of_mesh suppressed original id equal subterms view'.split(' ');
const ENDS = /^[\w'")\]}]/, STARTS = /^[\w'"([{~]/, KEYWORDS = new Set(['in', 'and', 'then', 'else', 'let', 'fun', 'if', 'do', 'done', 'when', 'of', 'to']);
// Le mot k est-il une fonction de l'éditeur ? Elle est appliquée (« cube ~center… ») ou suit « |> » ;
// un nom de la personne est une valeur : seul, opérande ou argument.
function applied(w, k) {
  const prev = w[k - 1]?.t ?? '', next = w[k + 1]?.t ?? '';
  if (['|>', '@@'].includes(prev)) return true;
  const argument = (ENDS.test(prev) && !KEYWORDS.has(prev)) || (prev === ':' && w[k - 3]?.t === '~');
  return !argument && STARTS.test(next) && !KEYWORDS.has(next);
}

// [text] : code à insérer à la position at du document. Rend { text, lets, as } : le même, où les noms masqués sont
// remplacés, les liaisons à écrire devant, et as(nom), le nom à citer.
export function unmask(doc, at, text) {
  const seen = visibleAt(doc, at), names = SHAPE.filter((n) => seen.has(n)); if (!names.length) return { text, lets: [], as: (n) => n };
  const w = words(text), as = new Map(), lets = [], out = [];
  const other = (n) => {
    if (!as.has(n)) {
      let x = `${n}_`; const same = () => { const b = seen.get(x); return b && doc.slice(b.from, b.to) === n && b.start > seen.get(n).start; };
      while (seen.has(x) && !same()) x += '_';
      if (!seen.has(x)) lets.push(`let ${x} = ${n} in`);
      as.set(n, x);
    }
    return as.get(n);
  };
  w.forEach((x, k) => {
    if (x.t !== 'Shape' || w[k + 1]?.t !== '.' || !['(', '['].includes(w[k + 2]?.t)) return;
    const end = skipGroup(text, w[k + 2].i);
    for (let j = k + 3; j < w.length && w[j].i < end; j++) if (names.includes(w[j].t) && !['.', '~', '?'].includes(w[j - 1].t) && !applied(w, j) && !out.some((o) => o.i === w[j].i)) out.push({ ...w[j], insert: other(w[j].t) });
  });
  return { text: out.reverse().reduce((s, o) => s.slice(0, o.i) + o.insert + s.slice(o.e), text), lets, as: (n) => as.get(n) ?? n };
}

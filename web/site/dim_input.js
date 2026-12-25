// Champ de cote d'un dialogue : un nombre (« 12,5 », « 127/2 ») ou une expression des paramètres
// (« 0.3*d ») ; onchange(valeur, code OCaml de l'expression ou null). Une saisie illisible est
// marquée et ne change rien ; le dialogue refuse alors OK (d.open cherche .bad).
import { parseDim } from './expr.js';
import { litp as lit } from './code_text.js';
import { ocamlValue } from './ocaml_value.js';

let params = () => [];
export const useParams = (f) => { params = f; }; // paramètres du document, donnés par main.js
export const readDim = (text) => parseDim(text, params());
export const codeValue = (code) => ocamlValue(code, params()); // code d'une cote → { v, int }, ou null s'il dépend d'autre chose

export function dimInput(value, onchange, { min } = {}) {
  const i = Object.assign(document.createElement('input'), { type: 'text', inputMode: 'decimal', className: 'dimfield', value: String(value), spellcheck: false, autocomplete: 'off', title: 'Un nombre, un calcul (127/2) ou une expression de paramètres (0.3*d)' });
  // data-low : lisible mais sous le minimum (le dialogue le dit, pas « illisible »).
  const read = () => { const d = readDim(i.value), ok = d && (min == null || d.value >= min); i.classList.toggle('bad', !ok); if (d && !ok) i.dataset.low = String(min); else delete i.dataset.low; if (ok) onchange(d.value, d.expr ?? null, i.value); };
  i.oninput = read;
  // Flèches haut et bas, comme un champ numérique, tant que la saisie est un nombre.
  i.addEventListener('keydown', (e) => {
    const s = { ArrowUp: 1, ArrowDown: -1 }[e.key], v = Number(i.value);
    if (!s || i.value.trim() === '' || !Number.isFinite(v)) return;
    e.preventDefault(); i.value = String(Math.round((v + s) * 1e6) / 1e6); read();
  });
  return i;
}

// Cotes d'un dialogue : P leurs valeurs, `after` appelé après chaque saisie. Chaque cote garde son
// expression de paramètres (X) et s'écrit telle quelle dans le code : la pièce suit le paramètre.
//   input(k)      champ de la cote k
//   code(k)       son code : « (0.3 *. d) », ou un nombre
//   of(k, f, g)   cote déduite de k : f(valeur), et g(code de k) si k est une expression
//   count(k)      code d'un nombre entier (paramètre entier repris tel quel)
//   set(k, v)     valeur imposée par le dialogue : l'expression est oubliée
export function dims(P, after = () => {}) {
  const X = {}, code = (k) => (X[k] ? (/^[a-z_][\w']*$/.test(X[k]) ? X[k] : `(${X[k]})`) : lit(P[k]));
  return {
    X, code,
    input: (k, { read = (v) => v, ...o } = {}) => dimInput(P[k], (v, x) => { P[k] = read(v); X[k] = x; after(k); }, o),
    of: (k, f, g) => (X[k] ? `(${g(code(k))})` : lit(f(P[k]))),
    count: (k) => (!X[k] ? String(P[k]) : /^float [a-z_][\w']*$/.test(X[k]) ? X[k].slice(6) : `(max 1 (int_of_float (Float.round (${X[k]}))))`),
    set: (k, v) => { P[k] = v; X[k] = null; },
    any: (...ks) => ks.some((k) => X[k]),
  };
}

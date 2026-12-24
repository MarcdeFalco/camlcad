// Champ de cote d'un dialogue : un nombre (« 12,5 », « 127/2 ») ou une expression des paramètres
// (« 0.3*d ») ; onchange(valeur, code OCaml de l'expression ou null). Une saisie illisible est
// marquée et ne change rien ; le dialogue refuse alors OK (d.open cherche .bad).
import { parseDim } from './expr.js';

let params = () => [];
export const useParams = (f) => { params = f; }; // paramètres du document, donnés par main.js
export const readDim = (text) => parseDim(text, params());

export function dimInput(value, onchange, { min } = {}) {
  const i = Object.assign(document.createElement('input'), { type: 'text', inputMode: 'decimal', className: 'dimfield', value: String(value), spellcheck: false, autocomplete: 'off', title: 'Un nombre, un calcul (127/2) ou une expression de paramètres (0.3*d)' });
  const read = () => { const d = readDim(i.value), ok = d && (min == null || d.value >= min); i.classList.toggle('bad', !ok); if (ok) onchange(d.value, d.expr ?? null, i.value); };
  i.oninput = read;
  // Flèches haut et bas, comme un champ numérique, tant que la saisie est un nombre.
  i.addEventListener('keydown', (e) => {
    const s = { ArrowUp: 1, ArrowDown: -1 }[e.key], v = Number(i.value);
    if (!s || i.value.trim() === '' || !Number.isFinite(v)) return;
    e.preventDefault(); i.value = String(Math.round((v + s) * 1e6) / 1e6); read();
  });
  return i;
}

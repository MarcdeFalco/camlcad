// Champs et bouts de code communs aux dialogues de commande : nombre, choix, ligne, opérations.
import { el, digits } from './timeline.js';

export const lit = (x) => { const s = Number(Number(x).toPrecision(12)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
export const dimCode = (x, v) => (x ? `(${x})` : lit(v)); // cote : expression de paramètres, sinon nombre
export const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
export const v3 = (x, y, z) => `(Geom.V3.v ${litp(x)} ${litp(y)} ${litp(z)})`;

// Plan d'une esquisse : un plan déjà nommé dans le code (plan de construction) est repris tel quel.
export const named = (code) => /^[a-z_][\w']*$/.test(code);
export const planDecl = (plan, code) => (named(code) ? '' : `  let ${plan} = ${code} in\n`);

export const OPS = { join: 'Joindre', cut: 'Couper', intersect: 'Intersection' };
export const BODY_OPS = { ...OPS, new: 'Nouveau corps' }; // new : pièce à part (couvercle…), voir components.js
// « esquisse (2 contours, 1 cercle) » ; les ellipses seulement s'il y en a.
export const contents = (sk) => { const n = (k, w) => `${k} ${w}${k > 1 ? 's' : ''}`, e = sk.ellipses?.length; return `esquisse (${n(sk.loops.length, 'contour')}, ${n(sk.circles.length, 'cercle')}${e ? `, ${n(e, 'ellipse')}` : ''})`; };
export const OP_COLOR = { join: 0x2ecc71, cut: 0xe74c3c, intersect: 0x3d8bff, new: 0xe67e22 };

// ---------- Contrôles ----------
export function num(value, onchange, { step = 'any', min } = {}) {
  const i = el('input', { type: 'number', value: digits(value), step });
  if (min != null) i.min = min;
  if (i.value !== '') i.classList.add('numfield'); // vidé ou illisible : OK refusé (il écrirait l'ancienne valeur)
  i.oninput = () => { const v = Number(i.value); if (i.value !== '' && Number.isFinite(v)) onchange(v); };
  return i;
}
export function choice(options, value, onchange) {
  const s = el('select');
  for (const [k, label] of Object.entries(options)) s.append(new Option(label, k));
  s.value = value; s.onchange = () => onchange(s.value);
  return s;
}
export const row = (label, ...ctrl) => el('div', { className: 'drow' }, el('label', { textContent: label }), el('div', { className: 'dctrl' }, ...ctrl));
// Position : trois cotes ; C = dims(position, aperçu).
export const xyz = (C) => el('span', { className: 'xyz' }, ...['x', 'y', 'z'].map((k) => C.input(k)));

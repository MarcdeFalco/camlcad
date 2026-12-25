// Cotes en expression (Black Book ch. 6, Parameters) : « largeur/2 + 1 » saisi dans une cote
// devient le code OCaml « largeur /. 2. +. 1. », évalué ici avec les valeurs des paramètres.
import { ocamlValue } from './ocaml_value.js';

const TOKEN = /\s*(\d+(?:\.\d*)?(?:e[-+]?\d+)?|[A-Za-z_][\w']*|[-+*/()])/gy;

function tokens(text) {
  const out = []; TOKEN.lastIndex = 0; let m;
  while (TOKEN.lastIndex < text.length && (m = TOKEN.exec(text))) out.push(m[1]);
  return TOKEN.lastIndex >= text.trimEnd().length ? out : null;
}

// Saisie → { value, expr } (expr : code OCaml, absent pour un simple nombre) ou null.
// params : [{ name, value, integer }] (paramètres et valeurs nommées, voir ocaml_value.js) ; un paramètre entier devient « float dents ».
export function parseDim(text, params) {
  const t = String(text).trim().replace(/(\d),(\d)/g, '$1.$2'); // virgule décimale
  if (t === '') return null;
  if (/^-?\d+(\.\d*)?(e[-+]?\d+)?$/i.test(t)) return { value: Number(t) };
  // Déjà de l'OCaml (« ep +. 1. », « float trous *. 2. ») : gardé tel que tapé.
  const own = ocamlValue(t, params); if (own && !own.int && /[a-z_]/.test(t.replace(/\de[-+]?\d/gi, ''))) return { value: own.v, expr: t };
  const toks = tokens(t.replace(/([-+*/])\.(?!\d)/g, '$1')), vals = new Map(params.map((p) => [p.name, p.value])), ints = new Set(params.filter((p) => p.integer).map((p) => p.name));
  if (!toks) return null;
  toks.forEach((k, i) => { const l = k[0].toLowerCase() + k.slice(1); if (!vals.has(k) && vals.has(l)) toks[i] = l; }); // « D » : le paramètre d
  let js = '', ml = [], prev = null;
  for (const k of toks) {
    if (prev != null && /^[\w)]/.test(prev) && /^[\w(]/.test(k)) return null; // « 15 15 » : deux nombres côte à côte, pas 1515
    if (/^\d/.test(k)) { js += k; ml.push(/[.e]/.test(k) ? k : k + '.'); }
    else if (/^[a-z_]/.test(k)) { if (!vals.has(k)) return null; js += `(${vals.get(k)})`; ml.push(ints.has(k) ? `float ${k}` : k); }
    else if (k === '-' && (prev == null || /^[-+*/(]$/.test(prev))) { js += '-'; ml.push('-.'); }
    else if ('+-*/'.includes(k)) { js += k; ml.push(k + '.'); }
    else { js += k; ml.push(k); }
    prev = k;
  }
  let value;
  try { value = Function(`"use strict"; return (${js});`)(); } catch { return null; }
  if (!Number.isFinite(value)) return null;
  if (!toks.some((k) => vals.has(k))) return { value }; // calcul de nombres : « 127/2 »
  return { value, expr: ml.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')') };
}

// Expression OCaml → valeur, avec les paramètres ; NaN si illisible.
export const evalExpr = (expr, params) => ocamlValue(expr, params)?.v ?? NaN;
// Valeur acceptable pour une cote d'esquisse : longueur, distance et rayon strictement positifs
// (0 écraserait le tracé, un signe moins n'a pas de sens pour eux) ; nombre fini pour les autres.
export const dimOk = (kind, v) => Number.isFinite(v) && (!['length', 'distance', 'radius', 'arc_radius'].includes(kind) || v > 0);

// Nombres écrits dans le code OCaml du modèle.
// Flottant OCaml, tel que tapé : 12 → « 12. ».
export const lit = (x) => { const s = Number(Number(x).toPrecision(12)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
// En argument : un négatif prend des parenthèses.
export const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));

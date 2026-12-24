// Contraintes posées d'office par une accroche (alignement d'un quadrant de cercle, d'un axe du
// repère : { auto: true }). Quand une contrainte choisie ensuite rend l'esquisse incompatible ou
// redondante (la ligne accrochée au quadrant, rendue tangente au cercle), les accroches qui
// touchent les mêmes points cèdent : elles sont retirées.

// Points que la contrainte déplace (lignes : leurs bouts ; points ; pas les centres des cercles et arcs).
function points(ed, c) {
  const sorts = { l: (i) => ed.lines[i] ?? [], c: () => [], a: (i) => { const a = ed.arcs[i]; return a ? [a.a, a.b] : []; }, p: (i) => [i] };
  const kinds = ed.constructor.REFS?.[c.kind] ?? '';
  return new Set(c.refs.flatMap((r, k) => (sorts[kinds[k]] ?? sorts.p)(r)).filter((x) => x != null));
}

// Retire les accroches qui touchent les points de c ; rend vrai s'il y en avait.
export function dropAuto(ed, c) {
  const ps = points(ed, c), gone = ed.cons.filter((x) => x.auto && x !== c && x.refs.some((r) => ps.has(r)));
  if (!gone.length) return false;
  ed.cons = ed.cons.filter((x) => !gone.includes(x));
  return true;
}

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

// Le premier point d'une esquisse est tenu où on l'a cliqué, faute de mieux (auto). Une cote qui
// part d'un point fixe (l'origine) et le concerne, lui ou une ligne qui y aboutit, le libère : c'est
// elle qui le place. Posé sur un axe du repère, il y reste. De même pour le centre d'un rectangle,
// tenu au milieu d'une diagonale, quand la cote place un côté.
export function releaseAuto(ed, kind, refs) {
  const ps = [...points(ed, { kind, refs })].map((i) => ({ i, p: ed.pts[i] })), o = ps.find(({ p }) => p?.fixed && !p.auto);
  if (!o) return;
  const near = new Set(ps.map(({ i }) => i));
  for (const c of ed.cons) if (c.kind === 'midpoint' && ed.pts[c.refs[0]]?.auto && ed.lines[c.refs[1]]?.some((i) => near.has(i))) { const p = ed.pts[c.refs[0]]; p.fixed = false; delete p.auto; }
  for (const { i, p } of ps) if (p?.auto) {
    p.fixed = false; delete p.auto;
    if (p.x === 0 && p.y === 0) continue;
    if (p.y === o.p.y) ed.cons.push({ kind: 'vdistance', refs: [o.i, i], value: 0, auto: true });
    else if (p.x === o.p.x) ed.cons.push({ kind: 'hdistance', refs: [o.i, i], value: 0, auto: true });
  }
}

// Retire les accroches qui touchent les points de c ; rend vrai s'il y en avait.
export function dropAuto(ed, c) {
  const ps = points(ed, c), gone = ed.cons.filter((x) => x.auto && x !== c && x.refs.some((r) => ps.has(r)));
  if (!gone.length) return false;
  ed.cons = ed.cons.filter((x) => !gone.includes(x));
  return true;
}

// Contraintes entre courbes, comme dans un modeleur (Black Book ch. 5, Practical 4) : deux cercles
// ou arcs alignés à l'horizontale ou à la verticale (leurs centres), un arc concentrique à un
// cercle ou à un autre arc (centres confondus), cercles et arcs tangents entre eux. Deux points
// choisis s'alignent de même.

// Centre (indice de point) d'un élément choisi : cercle, arc ou point.
const centre = (ed, x) => (x.kind === 'c' ? ed.circles[x.i].c : x.kind === 'a' ? ed.arcs[x.i].c : x.kind === 'p' ? x.i : null);

// Contraintes proposées pour la sélection, en plus de celles de l'éditeur.
export function curveCandidates(ed) {
  const s = ed.sel;
  if (s.length !== 2 || s.some((x) => !'cap'.includes(x.kind))) return [];
  const [a, b] = s, kinds = a.kind + b.kind, ca = centre(ed, a), cb = centre(ed, b), out = [];
  if (ca === cb) return out;
  const A = ed.pts[ca], B = ed.pts[cb];
  // Alignés : la direction la plus proche d'abord.
  const h = ['align_h', 'Horizontaux', [ca, cb]], v = ['align_v', 'Verticaux', [ca, cb]];
  out.push(...(Math.abs(B.y - A.y) <= Math.abs(B.x - A.x) ? [h, v] : [v, h]));
  if (kinds === 'ca' || kinds === 'ac' || kinds === 'aa') out.push(['concentric_pts', 'Concentriques', [ca, cb]]);
  const tan = { ca: ['tangent_circle_arc', [a.i, b.i]], ac: ['tangent_circle_arc', [b.i, a.i]], aa: ['tangent_arcs', [a.i, b.i]], cc: ['tangent_circles', [a.i, b.i]] }[kinds];
  if (tan && !s.some((x) => x.kind === 'a' && ed.arcs[x.i].e != null)) out.push([tan[0], 'Tangents', tan[1]]);
  return out;
}

// Pose d'une de ces contraintes ; rend false si le genre n'est pas d'ici.
export function addCurveConstraint(ed, kind, refs) {
  const [p, q] = refs;
  if (kind === 'align_h') ed.cons.push({ kind: 'vdistance', refs: [p, q], value: 0 });
  else if (kind === 'align_v') ed.cons.push({ kind: 'hdistance', refs: [p, q], value: 0 });
  else if (kind === 'concentric_pts') ed.cons.push({ kind: 'coincident', refs: [p, q] });
  else if (kind === 'tangent_circle_arc' || kind === 'tangent_arcs' || kind === 'tangent_circles') ed.cons.push({ kind, refs });
  else return false;
  ed.userCons = ed.cons.at(-1);
  return true;
}

// Un cercle ajusté devient l'arc k (sketch_trim.js) : ses tangences et sa concentricité passent
// à l'arc, au lieu de disparaître avec le cercle.
export function carryToArc(ed, ci, k) {
  const c = ed.circles[ci].c;
  for (const x of ed.cons.slice()) {
    const [r0, r1] = x.refs;
    if (x.kind === 'tangent' && r1 === ci) ed.cons.push({ kind: 'tangent_arc', refs: [r0, k] });
    else if (x.kind === 'tangent_circle_arc' && r0 === ci) ed.cons.push({ kind: 'tangent_arcs', refs: [k, r1] });
    else if (x.kind === 'tangent_circles' && (r0 === ci || r1 === ci)) ed.cons.push({ kind: 'tangent_circle_arc', refs: [r0 === ci ? r1 : r0, k] });
    else if (x.kind === 'concentric' && (r0 === ci || r1 === ci)) ed.cons.push({ kind: 'coincident', refs: [c, ed.circles[r0 === ci ? r1 : r0].c] });
  }
}

// La ligne j vient d'être coupée (j garde le côté de A, j2 l'autre, au-delà du point N) : un
// point posé sur la ligne, ou le point de contact d'un arc tangent, passe au morceau où il se trouve.
export function reassignSplit(ed, j, j2, A, N) {
  const dx = N.x - A.x, dy = N.y - A.y, L2 = dx * dx + dy * dy || 1;
  const beyond = (P) => ((P.x - A.x) * dx + (P.y - A.y) * dy) / L2 > 1 + 1e-9;
  for (const x of ed.cons) {
    if ((x.kind === 'on_line' || x.kind === 'midpoint') && x.refs[1] === j && beyond(ed.pts[x.refs[0]])) x.refs = [x.refs[0], j2];
    else if (x.kind === 'tangent_arc' && x.refs[0] === j && ed.arcs[x.refs[1]] && beyond(ed.pts[ed.arcs[x.refs[1]].c])) x.refs = [j2, x.refs[1]];
  }
}

// Extrémités d'arcs posées sur la ligne [P, Q] (un congé qui part de la ligne) : des sommets où
// l'ajustement s'arrête, comme les intersections. Rend [{ t, pt }].
export function arcEndsOn(ed, P, Q) {
  const dx = Q.x - P.x, dy = Q.y - P.y, L2 = dx * dx + dy * dy || 1, out = [];
  for (const k of new Set(ed.arcs.flatMap((a) => [a.a, a.b]))) {
    const E = ed.pts[k], t = ((E.x - P.x) * dx + (E.y - P.y) * dy) / L2, d = Math.abs((E.x - P.x) * dy - (E.y - P.y) * dx) / Math.sqrt(L2);
    if (d < 1e-6 && t > 1e-6 && t < 1 - 1e-6) out.push({ t, pt: k });
  }
  return out;
}

// Un point « sur la ligne » devenu extrémité de cette ligne : la contrainte n'a plus d'objet.
export const dropEndOnLine = (ed) => { ed.cons = ed.cons.filter((c) => !(c.kind === 'on_line' && ed.lines[c.refs[1]]?.includes(c.refs[0]))); };

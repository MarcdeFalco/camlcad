// Cote d'angle entre deux lignes qui se touchent : l'angle entre les deux demi-droites issues
// du sommet commun (l'angle dessiné), comme dans un modeleur. Sketch.angle, lui, mesure l'angle
// entre les directions des lignes (de a vers b) : quand une seule des deux arrive au sommet, c'est
// le supplément. La contrainte garde l'angle dessiné ({ ray: true }) ; le solveur et le code
// reçoivent 180 − v.

// Sommet commun des deux lignes (indices [a, b]), ou null.
const shared = (l1, l2) => l1.find((p) => l2.includes(p)) ?? null;

// Vrai si l'angle des directions est le supplément de l'angle dessiné (une seule ligne finit au sommet).
export function rayFlip(lines, [i, j]) {
  const l1 = lines[i], l2 = lines[j], s = l1 && l2 && shared(l1, l2);
  return s != null && (l1[1] === s) !== (l2[1] === s);
}

// Angle dessiné (0 à 180) entre deux lignes qui se touchent ; sinon l'angle de leurs directions.
export function drawnAngle(ed, [i, j]) {
  const l1 = ed.lines[i], l2 = ed.lines[j], s = shared(l1, l2);
  const ray = (l) => { const [a, b] = s == null ? l : l[0] === s ? l : [l[1], l[0]], A = ed.pts[a], B = ed.pts[b]; return Math.atan2(B.y - A.y, B.x - A.x); };
  const d = Math.abs((((ray(l2) - ray(l1)) * 180) / Math.PI % 360 + 540) % 360 - 180);
  return Math.round(d * 100) / 100;
}

// Contrainte telle que le solveur et le code l'attendent.
export function solverCons(c) {
  if (c.value == null) return { kind: c.kind, refs: c.refs };
  if (c.kind !== 'angle' || !c.ray) return c;
  const { ray, ...rest } = c;
  const m = c.expr && /^180\. -\. \((.*)\)$/.exec(c.expr); // relue d'un code où elle valait c.expr sans le supplément
  return { ...rest, value: 180 - c.value, ...(c.expr ? { expr: m ? m[1] : `180. -. (${c.expr})` } : {}) };
}

// Contrainte relue du code : angle dessiné quand les directions en donnent le supplément.
export function fromSolver(c, lines) {
  if (c.kind !== 'angle' || c.value == null || !rayFlip(lines, c.refs)) return c;
  const m = c.expr && /^180\. -\. \((.*)\)$/.exec(c.expr);
  return { ...c, ray: true, value: 180 - c.value, ...(c.expr ? { expr: m ? m[1] : `180. -. (${c.expr})` } : {}) };
}

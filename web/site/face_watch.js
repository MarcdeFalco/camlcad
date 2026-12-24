// Faces désignées par leur numéro (« Face.frame feature k », « Face.distance plan feature k ») :
// quand la structure d'une étape change (une encoche ajoutée au profil…), ses faces sont
// renumérotées et ce qui était posé sur la face k saute sur une autre. On garde la normale de
// chaque face référencée d'une évaluation à l'autre, et on prévient si elle a tourné.
const seen = new Map();

export function faceJumps(code, journal, doc) {
  if (!journal) return null;
  const refs = [...code.matchAll(/Face\.frame\s+([a-z_][\w']*)\s+(\d+)/g), ...code.matchAll(/Face\.distance\s+[a-z_][\w']*\s+([a-z_][\w']*)\s+(\d+)/g)];
  const jumped = [];
  for (const [, feat, k] of refs) {
    const a = journal.features.find((f) => f.name === feat)?.faces?.[Number(k)];
    if (!a) continue;
    const key = `${doc}|${feat}#${k}`, prev = seen.get(key);
    if (prev && prev[0] * a[0] + prev[1] * a[1] + prev[2] * a[2] < 0.99 && !jumped.includes(`${feat} ${k}`)) jumped.push(`${feat} ${k}`);
    seen.set(key, a.slice(0, 3));
  }
  return jumped.length ? `Attention : la face ${jumped.join(', ')} n'est plus la même (ses faces ont été renumérotées) ; ce qui y est posé a changé de face. Ctrl+Z, ou reposez-le.` : null;
}

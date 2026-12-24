// Réordonner la frise par glisser (comme l'historique d'un modeleur). L'éditeur écrit chaque
// étape combinée au résultat d'un seul tenant : son plan, son esquisse, l'outil, puis
//   let%feat resultatN = Shape.(précédent OP outil) in
// (OP : + Joindre, - Couper, * Intersection). Déplacer un outil dans la frise déplace ce bloc
// entier et rechaîne les résultats dans le nouvel ordre (Doc.return suit le dernier). Refusé, avec
// un message, quand la chaîne n'est pas celle de l'éditeur, quand un résultat intermédiaire sert
// ailleurs, ou quand le bloc dépend d'un bloc qu'il saute (ou l'inverse).

const LINE = /^([ \t]*)let%feat (resultat\d+) = Shape\.\(([a-z_][\w']*) ([+\-*]) ([a-z_][\w']*)\) in\n/gm;
const word = (n) => new RegExp(`(?<![\\w'%.])${n}(?![\\w'])`);
const defined = (s) => [...s.matchAll(/\blet(?:%\w+)?\s+([a-z_][\w']*)/g)].map((m) => m[1]);
const usesAny = (s, names) => names.find((n) => word(n).test(s.replace(/\blet(?:%\w+)?\s+[a-z_][\w']*/g, '')));

// Fin (index après le « in » et sa fin de ligne) de la liaison « let%feat name = … in ».
function bindingEnd(code, name) {
  const m = new RegExp(`^[ \\t]*let%feat ${name} =`, 'm').exec(code);
  if (!m) return -1;
  const eol = code.indexOf('\n', m.index);
  if (/ in$/.test(code.slice(m.index, eol))) return eol + 1;
  const e = /^[ \t]*in$/m.exec(code.slice(eol));
  return e ? eol + e.index + e[0].length + 1 : -1;
}

// Chaîne du code : { base, steps: [{ name, op, tool, prev, from, to }], ret } ou { error }.
export function chainOf(code) {
  const lines = [...code.matchAll(LINE)].map((m) => ({ name: m[2], prev: m[3], op: m[4], tool: m[5], line: m.index, to: m.index + m[0].length }));
  const ret = /^([ \t]*)Doc\.return ([a-z_][\w']*)\s*$/m.exec(code);
  if (!ret) return { error: 'Pas de « Doc.return résultat » : réordonnez dans le code.' };
  const byName = new Map(lines.map((l) => [l.name, l])), steps = [];
  let cur = ret[2];
  while (byName.has(cur)) { const l = byName.get(cur); steps.unshift(l); cur = l.prev; }
  if (steps.length < 2) return { error: 'Il faut au moins deux étapes combinées au résultat pour les réordonner.' };
  // Blocs : de la fin de la base (ou du résultat précédent) à la fin de la ligne du résultat.
  let from = bindingEnd(code, cur);
  for (const s of steps) { if (from < 0 || from > s.line) return { error: 'Étapes entremêlées dans le code : réordonnez dans le code.' }; s.from = from; from = s.to; }
  return { base: cur, steps, ret: { index: ret.index, len: ret[0].length, indent: ret[1] } };
}

// Déplace l'outil `tool` juste avant l'outil `before` (null : à la fin). Rend { code } ou { error }.
export function reorder(code, tool, before) {
  const c = chainOf(code);
  if (c.error) return c;
  const i = c.steps.findIndex((s) => s.tool === tool);
  if (i < 0) return { error: tool === c.base ? `« ${tool} » est la base de la pièce : déplacez plutôt les étapes qui la suivent.` : `« ${tool} » n'est pas une étape combinée au résultat : réordonnez dans le code.` };
  if (before != null && !c.steps.some((s) => s.tool === before)) return { error: `On ne peut pas placer « ${tool} » avant « ${before} ».` };
  const last = c.steps[c.steps.length - 1], outside = code.slice(0, c.steps[0].from) + code.slice(last.to);
  for (const s of c.steps.slice(0, -1)) if (word(s.name).test(outside)) return { error: `« ${s.name} » sert ailleurs dans le code : réordonnez dans le code.` };
  const order = c.steps.filter((s) => s !== c.steps[i]);
  order.splice(before == null ? order.length : order.findIndex((s) => s.tool === before), 0, c.steps[i]);
  const j = order.indexOf(c.steps[i]);
  if (j === i) return { code };
  // Dépendances : le bloc déplacé et les blocs qu'il saute ne doivent pas s'utiliser l'un l'autre.
  const text = (s) => code.slice(s.from, s.line), moved = text(c.steps[i]);
  for (const s of j < i ? c.steps.slice(j, i) : c.steps.slice(i + 1, j + 1)) {
    const hit = j < i ? usesAny(moved, defined(text(s))) : usesAny(text(s), defined(moved));
    if (hit) return { error: `« ${j < i ? tool : s.tool} » utilise « ${hit} » : impossible de placer « ${tool} » ${j < i ? 'avant' : 'après'} « ${s.tool} ».` };
  }
  let prev = c.base;
  const blocks = order.map((s) => { const b = `${text(s)}${code.slice(s.line, s.to).replace(/= Shape\.\(([a-z_][\w']*) /, `= Shape.(${prev} `)}`; prev = s.name; return b; }).join('');
  const tail = code.slice(last.to).replace(/^([ \t]*)Doc\.return ([a-z_][\w']*)(\s*)$/m, `$1Doc.return ${prev}$3`);
  return { code: code.slice(0, c.steps[0].from) + blocks + tail };
}

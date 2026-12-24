// Annuler / rétablir dans l'esquisse (comme dans un modeleur : Ctrl+Z retire le dernier tracé,
// la dernière contrainte ou cote) : un instantané des éléments à chaque modification
// (SketchEditor.changed), restauré puis résolu à nouveau. L'historique du code n'est pas touché.
const KEYS = ['pts', 'lines', 'circles', 'arcs', 'ellipses', 'cons', 'loops', 'openProfile', 'openArcs'];
const snap = (ed) => structuredClone(Object.fromEntries(KEYS.map((k) => [k, ed[k]])));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Après chaque modification (et au démarrage) : nouvel état courant, rétablir oublié.
export function record(ed) {
  const h = (ed.hist ??= { past: [], cur: null, future: [] }), s = snap(ed);
  if (h.cur && same(h.cur, s)) return;
  if (h.cur) h.past.push(h.cur);
  if (h.past.length > 200) h.past.shift();
  h.cur = s; h.future = [];
}

function restore(ed, s) {
  Object.assign(ed, structuredClone(s));
  ed.sel = []; ed.chain = null; ed.pending = null; ed.pending2 = null; ed.asking = null; ed.split = false; ed.solving = (ed.solving ?? 0) + 1;
  ed.ctx.solve(ed.desc()); ed.redraw();
}
export function sketchUndo(ed) {
  const h = ed.hist;
  if (!h?.past.length) return false;
  h.future.push(h.cur); h.cur = h.past.pop(); restore(ed, h.cur); return true;
}
export function sketchRedo(ed) {
  const h = ed.hist;
  if (!h?.future.length) return false;
  h.past.push(h.cur); h.cur = h.future.pop(); restore(ed, h.cur); return true;
}

// Annuler / rétablir dans l'esquisse (comme dans un modeleur : Ctrl+Z retire le dernier tracé,
// la dernière contrainte ou cote) : un instantané des éléments à chaque modification
// (SketchEditor.changed), restauré puis résolu à nouveau. L'historique du code n'est pas touché.
// L'esquisse en cours est aussi gardée dans le navigateur : un rechargement de la page la rouvre
// (tant que le code n'a pas changé depuis, c'est-à-dire qu'elle n'a pas été terminée).
const KEYS = ['pts', 'lines', 'circles', 'arcs', 'ellipses', 'cons', 'loops', 'openProfile', 'openArcs', 'splines', 'trace', 'refKeys', 'source']; // source : esquisse du code (sketch_source.js) ; trace : noms d'origine des côtés (face_names.js) ; refKeys : lignes de la section (sketch_intersect.js)
const snap = (ed) => structuredClone(Object.fromEntries(KEYS.map((k) => [k, ed[k]])));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Après chaque modification (et au démarrage) : nouvel état courant, rétablir oublié.
export function record(ed) {
  const h = (ed.hist ??= { past: [], cur: null, future: [] }), s = snap(ed);
  if (h.cur && same(h.cur, s)) return;
  if (h.cur) h.past.push(h.cur);
  if (h.past.length > 200) h.past.shift();
  h.cur = s; h.future = [];
  persist(ed, s);
}

const KEY = 'camlcad.esquisse';
const vec = (v) => [v.x, v.y, v.z];
function persist(ed, s) {
  try {
    if (!s.pts.length) { localStorage.removeItem(KEY); return; }
    const f = ed.plane;
    localStorage.setItem(KEY, JSON.stringify({ code: ed.ctx.code?.(), plane: { origin: vec(f.origin), x: vec(f.x), y: vec(f.y), z: vec(f.z) }, planeCode: ed.planeCode, editing: ed.editing, data: { ...s, openArcs: s.openArcs ? [...s.openArcs] : undefined, refKeys: s.refKeys ? [...s.refKeys] : undefined } }));
  } catch { /* stockage plein ou interdit */ }
}
export const forgetSketch = () => { try { localStorage.removeItem(KEY); } catch { /* rien */ } };
// Esquisse à rouvrir après un rechargement : { plane (tableaux), planeCode, editing, data } ou null.
export function savedSketch(code) {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!d || d.code !== code) { forgetSketch(); return null; }
    for (const k of ['openArcs', 'refKeys']) if (d.data[k]) d.data[k] = new Set(d.data[k]);
    return d;
  } catch { return null; }
}

function restore(ed, s) {
  Object.assign(ed, structuredClone(s));
  ed.sel = []; ed.spl = null; ed.chain = null; ed.pending = null; ed.pending2 = null; ed.asking = null; ed.split = false; ed.solving = 1; ed.seq = (ed.seq ?? 0) + 1;
  ed.ctx.solve(ed.desc(), ed.seq); ed.redraw();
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

// Dialogue « Modifier » : nom lisible de chaque cote littérale d'une feature (« Rayon », « Hauteur
// (z) ») et tri entre les cotes qu'on veut changer et les valeurs techniques de l'écriture
// (repères, recouvrements de 0,01 mm, sommets de profils), repliées.
import { KIND } from './timeline.js';

// Ce qu'est l'étape pour qui l'a faite (« Congé »), pas l'opération qui l'écrit (« extrusion »).
const STEPS = { conge: 'Congé', chanfrein: 'Chanfrein', percage: 'Perçage', poche: 'Poche', poussee: 'Pousser / tirer', coque: 'Coque', nervure: 'Nervure', tuyau: 'Tuyau' };
export const stepKind = (f) => STEPS[/^([a-z]+)\d+$/.exec(f.name)?.[1]] ?? KIND[f.op] ?? f.op;

const NAMES = {
  r: 'Rayon', rayon: 'Rayon', d: 'Diamètre', diametre: 'Diamètre', deg: 'Angle (°)', angle: 'Angle (°)', t: 'Épaisseur', epaisseur: 'Épaisseur',
  taper: 'Dépouille (°)', twist: 'Torsion (°)', pitch: 'Pas', distance: 'Distance', profondeur: 'Profondeur', gap: 'Écart', size: 'Taille', dents: 'Dents',
};
const CUBE = ['Longueur (x)', 'Largeur (y)', 'Hauteur (z)'], AXES = ['x', 'y', 'z'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Cotes que l'éditeur nomme lui-même (« let rayon = 2. in ») : elles seules comptent.
const KEYS = new Set(['rayon', 'distance', 'diametre', 'profondeur', 'epaisseur']);

// Distance à un sommet de face nommé, dans la position d'un trou ou d'un bossage.
const EDGE = /"[^" ]+" [+-]\. $/;

// lits : [{ value, int, label, before, text, after }] dans l'ordre du texte ; op : opération de la
// feature. Rend [{ name, tech }].
export function coteLabels(lits, op) {
  // Trou ou bossage placé depuis un sommet de la face : « Face.point_x boite1 "haut" "2" -. 8. ».
  const edges = lits.filter((l) => EDGE.test(l.before));
  let vec = null; // vecteur en cours : { head, dim, k }
  const out = lits.map((l, i) => {
    const prev = lits[i - 1], b = l.before;
    const open = /([~\w:]+)[ (]*(?:Geom\.)?V([23])\.v \(?-?$/.exec(b);
    if (open) vec = { head: open[1], dim: Number(open[2]), k: 0, id: i };
    else if (vec && prev && vec.k + 1 < vec.dim && new RegExp(`(^| |\\(|-)${esc(prev.text.slice(-20))}\\)? \\(?-?$`).test(b)) vec = { ...vec, k: vec.k + 1 };
    else vec = null;
    const named = /let ([a-z_][\w']*) = \(?-?$/.exec(b)?.[1], arg = l.label?.replace(/[~?]/g, '') ?? named;
    const name = vec ? (vec.head === 'cube' ? CUBE[vec.k] : vec.head === 'translate' ? `Position ${AXES[vec.k]}` : `${AXES[vec.k]}`)
      : arg === 'h' ? (/extru/i.test(op) ? 'Distance' : 'Hauteur') : NAMES[arg] ?? arg ?? `Cote ${i + 1}`;
    if (EDGE.test(b)) return { name: `Distance au bord${edges.length === 2 ? ` (${AXES[edges.indexOf(l)]})` : ''}`, tech: false, vec: null };
    if (/" [+-]\. .*\) $/.test(b)) return { name: 'Position z', tech: false, vec: null };
    const v = Math.abs(l.value);
    const tech = (vec && (vec.dim === 2 || /^~(origin|x|z|axis):?$/.test(vec.head))) || /Face\.\w+ [\w']+ $/.test(b) || (v > 0 && v < 0.05) || v >= 999;
    return { name, tech, vec: vec?.head === 'translate' ? vec.id : null, key: named && KEYS.has(named) };
  });
  // Translation qui recule un outil traversant (0, 0, −1000) : technique en entier.
  const far = new Set(out.filter((o, i) => o.vec != null && o.tech && lits[i].value).map((o) => o.vec));
  for (const o of out) if (far.has(o.vec)) o.tech = true;
  if (out.some((o) => o.key)) for (const o of out) o.tech = !o.key;
  if (out.every((o) => o.tech)) for (const o of out) o.tech = false; // rien d'autre à montrer
  return out;
}

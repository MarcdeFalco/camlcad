// Courbes lisses de l'esquisse (outil Courbe) : ed.splines = [[p0, p1, …]], des suites de points de
// passage. Fermée (premier point = dernier), une courbe est un contour à elle seule ; ouverte, elle est
// un bord comme une ligne ou un arc : ses deux bouts se raccordent aux autres courbes et le contour
// est reconnu à la fin (sketch_faces.js). Dans une boucle, elle s'écrit { s: [points, dans le sens du
// parcours] }.
import { splinePoints } from './sketch_arcs.js';
import { key } from './sketch_cycles.js';

export const isClosed = (s) => s.length > 2 && s[0] === s.at(-1);
const same = (s, t) => s.length === t.length && (s.every((p, i) => p === t[i]) || s.every((p, i) => p === t[t.length - 1 - i]));

// Courbes de l'esquisse ; relue du code, elle ne les a que dans ses boucles.
export function splines(ed) {
  return (ed.splines ??= (ed.loops ?? []).flatMap((l) => l.filter((it) => it.s).map((it) => [...it.s])));
}
export const openSplines = (ed) => splines(ed).filter((s) => !isClosed(s));
// Celles qui ne bordent aucun contour.
export const looseSplines = (ed) => openSplines(ed).filter((s) => !ed.loops.some((l) => l.some((it) => it.s && same(it.s, s))));
export const splineIndex = (ed, ids) => splines(ed).findIndex((s) => same(s, ids));
export const usesPoint = (ed, p) => splines(ed).some((s) => s.includes(p)) || !!ed.spl?.includes(p);

// Paires de points voisins le long des courbes d'une boucle : ce ne sont pas des lignes.
export const splinePairs = (l) => l.flatMap((it) => (it.s ? it.s.slice(1).map((p, i) => key(it.s[i], p)) : []));

// Outil : chaque clic ajoute un point de passage. Le premier point ferme la courbe ; le dernier
// recliqué (ou Entrée, Échap, un autre outil) la termine, ouverte. Rend vrai à la création.
export function splineClick(ed, q) {
  const i = ed.pointAt(q);
  if (!ed.spl) { ed.spl = [i]; return false; }
  if (i === ed.spl.at(-1)) return endSpline(ed);
  if (i === ed.spl[0] && ed.spl.length >= 3) {
    const s = [...ed.spl, i];
    splines(ed).push(s); ed.loops.push([{ s: [...s] }]); ed.spl = null; return true;
  }
  if (!ed.spl.includes(i)) ed.spl.push(i);
  return false;
}
// Termine la courbe en cours, ouverte ; un seul point posé : il est retiré s'il ne sert à rien.
export function endSpline(ed) {
  const s = ed.spl;
  if (!s) return false;
  ed.spl = null;
  if (s.length > 1) { splines(ed).push(s); return true; }
  ed.pending = s[0]; ed.dropPending();
  return false;
}

// Distance de q à la courbe k.
export function splineDistance(ed, k, q) {
  const ps = splinePoints(ed, splines(ed)[k]);
  return Math.min(...ps.slice(1).map((B, i) => {
    const A = ps[i], dx = B.x - A.x, dy = B.y - A.y, t = Math.max(0, Math.min(1, ((q.x - A.x) * dx + (q.y - A.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(A.x + t * dx - q.x, A.y + t * dy - q.y);
  }));
}
// Point à la fraction f du parcours de la courbe (points de passage ids).
export function splineAt(ed, ids, f) {
  const ps = splinePoints(ed, ids), x = f * (ps.length - 1), i = Math.min(ps.length - 2, Math.floor(x)), t = x - i;
  return { x: ps[i].x + t * (ps[i + 1].x - ps[i].x), y: ps[i].y + t * (ps[i + 1].y - ps[i].y) };
}

// Suppression : la courbe perd ses points supprimés (delP) et disparaît s'il en reste trop peu.
// Rend, par courbe, sa nouvelle suite de points ou null (indices d'avant renumérotation).
export function pruneSplines(ed, delP, delS) {
  return splines(ed).map((s, k) => {
    if (delS.has(k)) return null;
    if (!s.some((p) => delP.has(p))) return s;
    const open = isClosed(s) ? s.slice(0, -1) : s, left = open.filter((p) => !delP.has(p));
    if (left.length < (isClosed(s) ? 3 : 2)) return null;
    return isClosed(s) ? [...left, left[0]] : left;
  });
}

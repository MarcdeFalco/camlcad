// Insérer un dessin SVG ou DXF dans l'esquisse ouverte : lignes, arcs et cercles éditables, posés
// comme points fixes (ils gardent leur forme) ; les bouts qui se touchent sont réunis, les contours
// fermés sont des profils à extruder.
import { readSvg } from './svg_read.js';
import { readDxf } from './dxf_read.js';
import { loopOutline } from './sketch_arcs.js';
import { cycles } from './sketch_cycles.js';
import { placeDrawing } from './sketch_place.js';

const NEAR = 2e-3; // mm : bouts réunis
const MAX = 300; // traits : au-delà, chaque réévaluation du code prend plusieurs secondes
const r2 = (x) => String(Math.round(x * 100) / 100);

export function insertDrawing(ed, g) {
  const cells = new Map(), key = (i, j) => `${i},${j}`, pts0 = ed.pts.length, lines0 = ed.lines.length, arcs0 = ed.arcs.length;
  const point = ({ x, y }) => {
    const i = Math.floor(x / NEAR), j = Math.floor(y / NEAR);
    for (let k = 0; k < 9; k++) for (const n of cells.get(key(i + (k % 3) - 1, j + Math.floor(k / 3) - 1)) ?? []) if (Math.hypot(ed.pts[n].x - x, ed.pts[n].y - y) < NEAR) return n;
    const n = ed.pts.push({ x, y, fixed: true }) - 1; (cells.get(key(i, j)) ?? cells.set(key(i, j), []).get(key(i, j))).push(n); return n;
  };
  const seen = new Set(), once = (k) => !seen.has(k) && seen.add(k); // traits en double (contours voisins) : un seul
  for (const [p, q] of g.lines) { const a = point(p), b = point(q); if (a !== b && once(`l${Math.min(a, b)},${Math.max(a, b)}`)) ed.lines.push([a, b]); }
  for (const { c, a, b } of g.arcs) { const A = point(a), B = point(b), C = point(c); if (A !== B && once(`a${C},${A},${B}`)) ed.arcs.push({ c: C, a: A, b: B }); }
  for (const { x, y, r } of g.circles) { const c = point({ x, y }); if (once(`c${c},${r2(r)}`)) { ed.circles.push({ c, r }); ed.cons.push({ kind: 'radius', refs: [ed.circles.length - 1], value: r }); } }
  const { loops } = cycles(ed.lines.slice(lines0), ed.arcs.slice(arcs0).map(({ a, b }, i) => ({ k: arcs0 + i, a, b })));
  ed.loops.push(...loops);
  return { points: ed.pts.length - pts0, closed: loops.length + g.circles.length };
}

// fit() : recadre ; solid(contours) : extrude d'un bloc un dessin trop gros pour une esquisse.
export function importDrawing(ed, notify, fit, solid) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.svg,.dxf', hidden: true, id: 'import-drawing' });
  document.body.append(input);
  input.onchange = async () => {
    const f = input.files[0]; input.remove();
    if (!f || !ed.active) return;
    try {
      const text = await f.text(), dxf = !/<svg[\s>]/i.test(text), g = (dxf ? readDxf : readSvg)(text), skip = [...g.skipped].join(', ');
      if (g.empty) throw new Error(`aucun trait à reprendre${skip ? ` (${skip})` : ''}.`);
      const n = g.lines.length + g.arcs.length + g.circles.length;
      const b = g.box(), w = b.x1 - b.x0, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, far = Math.hypot(cx, cy) > 10 * Math.hypot(w, h);
      if (!dxf || far) g.shift(-cx, -cy); // SVG : centré sur l'origine ; un DXF garde ses coordonnées, sauf loin de tout
      if (n > MAX) { // trop gros pour une esquisse : ses contours, extrudés d'un bloc
        const only = { pts: [], lines: [], arcs: [], circles: [], cons: [], loops: [] };
        if (n > 20000 || !insertDrawing(only, g).closed) throw new Error(`${n} traits : une esquisse en supporte ${MAX}, et ${n > 20000 ? 'c’est trop pour un profil' : 'aucun contour n’est fermé'}. Simplifiez le dessin.`);
        if (ed.lines.length + ed.circles.length + ed.arcs.length) throw new Error(`${n} traits, trop pour les mêler à une esquisse commencée : insérez-le dans une esquisse vide.`);
        const turn = Array.from({ length: 64 }, (_, k) => (k * Math.PI) / 32);
        solid([...only.loops.map((l) => loopOutline(only, l)), ...only.circles.map(({ c, r }) => turn.map((t) => ({ x: only.pts[c].x + r * Math.cos(t), y: only.pts[c].y + r * Math.sin(t) })))]);
        return;
      }
      ed.setTool('select');
      const { closed } = placeDrawing(ed, w, (at) => insertDrawing(ed, g.placed(at)), fit);
      notify(`Dessin inséré : ${r2(w)} × ${r2(h)} mm, ${closed ? `${closed} contour${closed > 1 ? 's' : ''} fermé${closed > 1 ? 's' : ''}` : 'aucun contour fermé'}.${skip ? ` Ignoré : ${skip}.` : ''} Largeur et place : sous la palette.`);
    } catch (e) { notify(`Insérer « ${f.name} » : ${e.message}`, true); }
  };
  input.click();
}

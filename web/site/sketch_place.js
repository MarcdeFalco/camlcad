// Placer un dessin importé dans l'esquisse : largeur, centre et rotation, tapés sous la palette et
// suivis à l'écran. Tant que le panneau est ouvert, le dessin est repris du fichier à chaque frappe :
// sa taille ne perd rien à être changée plusieurs fois.
import { el } from './timeline.js';
import { dims } from './dim_input.js';

const KEYS = ['pts', 'lines', 'arcs', 'circles', 'cons', 'loops'];
const sizes = (ed) => KEYS.map((k) => ed[k].length).join();

// insert() : pose le dessin placé dans l'esquisse et rend ce qu'il faut en dire ; w : largeur du fichier.
// fit() : recadre, pour que le dessin déplacé reste à l'écran.
export function placeDrawing(ed, w, insert, fit) {
  const before = KEYS.map((k) => ed[k].length), P = { w: Math.round(w * 100) / 100, x: 0, y: 0, a: 0 };
  document.getElementById('sketch-place')?.remove();
  let box = null, after = null;
  const put = () => {
    if (after && sizes(ed) !== after) { box?.remove(); return; } // l'esquisse a continué : le dessin est posé
    KEYS.forEach((k, i) => { ed[k].length = before[i]; });
    const r = insert({ k: P.w / w, a: P.a, x: P.x, y: P.y });
    after = sizes(ed); ed.sel = []; ed.changed(); fit();
    return r;
  };
  const C = dims(P, () => { if (P.w > 0) put(); }), field = (label, k, o) => el('label', {}, el('span', { textContent: label }), C.input(k, o));
  box = el('div', { id: 'sketch-place', className: 'ask' }, el('span', { textContent: 'Dessin (mm)' }), field('Largeur', 'w', { min: 0.01 }), field('Centre x', 'x'), field('Centre y', 'y'), field('Rotation (°)', 'a'));
  box.append(Object.assign(el('button', { textContent: 'OK' }), { onclick: () => box.remove() }));
  // Entrée ferme le panneau, pas l'esquisse.
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); box.remove(); } e.stopPropagation(); });
  // Un autre outil, une touche hors du panneau : le dessin reste où il est.
  const leave = (e) => { if (box.isConnected && (box.contains(e.target) || (e.type === 'pointerdown' && e.target.closest?.('canvas, #palette')))) return; box.remove(); removeEventListener('pointerdown', leave, true); removeEventListener('keydown', leave, true); };
  addEventListener('pointerdown', leave, true); addEventListener('keydown', leave, true);
  document.getElementById('sketch-ask').after(box);
  const said = put(), i = box.querySelector('input'); i.focus(); i.select();
  return said;
}

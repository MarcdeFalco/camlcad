// Boutons de la palette et du ruban d'esquisse : outils, terminer en…, importer, abandonner.
import { toggleConstruction } from './sketch.js';
import { drawingSolid } from './dialogs_drawing.js'; import { importDrawing } from './sketch_import.js';

const $ = (id) => document.getElementById(id);

// Rend finish(genre) : terminer l'esquisse, avec un message si le contour n'est pas fermé.
export function initSketchButtons({ sketch, vp, dialogs, notify }) {
  for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => sketch.setTool(b.dataset.tool);
  $('sketch-finish').onclick = () => (sketch.finish('keep') ? notify(`Esquisse enregistrée.${sketch.editing ? '' : ' Extrusion (E) lui donne de l’épaisseur.'}`) : notify('Esquisse vide ou en erreur : rien à enregistrer.', true)); const finish = (k) => sketch.finish(k) || notify('Pas de contour fermé dans cette esquisse : reliez les bouts des lignes et des arcs.', true); $('sketch-extrude').onclick = () => finish();
  $('sketch-revolve').onclick = () => finish('revolve'); $('sketch-rib').onclick = () => sketch.finish('rib'); $('sketch-pipe').onclick = () => sketch.finish('pipe'); $('sketch-loft').onclick = () => finish('loft'); $('sketch-sweep').onclick = () => sketch.finish('sweep'); $('sketch-construct').onclick = () => { if (toggleConstruction(sketch)) sketch.changed(); }; $('sketch-holes').onclick = () => sketch.finish('holes'); $('sketch-delete').onclick = () => sketch.remove(); $('sketch-project').onclick = () => sketch.project(); $('sketch-intersect').onclick = () => sketch.intersect(); $('sketch-import').onclick = () => importDrawing(sketch, notify, () => vp.fit([sketch.group]), (polys) => { const { plane, planeCode } = sketch; sketch.stop(); drawingSolid(dialogs, polys, plane, planeCode); }); $('sketch-scale').onclick = () => { sketch.asking = { kind: 'scale', label: 'Facteur d’échelle', refs: [], value: 2 }; sketch.redraw(); };
  $('sketch-cancel').onclick = (e) => { const b = e.currentTarget, reset = () => { delete b.dataset.armed; b.lastChild.textContent = 'Abandonner'; }; if (!sketch.hist?.past.length || b.dataset.armed) { reset(); sketch.stop(); return; } b.dataset.armed = 1; b.lastChild.textContent = 'Confirmer ?'; notify('Cliquez encore pour abandonner l’esquisse : tout ce qui est dessiné sera perdu.'); setTimeout(reset, 4000); }; // un clic de travers ne perd plus les tracés (sans changement : abandon direct)
  return finish;
}

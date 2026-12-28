// Lancer une commande : boutons, menu du clic droit, barre de navigation, clavier.
import { undo, redo } from '@codemirror/commands';
import { startsDim } from './sketch_input.js';
import { groupMenus, foldablePalette } from './toolbar.js';
import { markingMenu } from './marking.js';
import { applyLook } from './appearance.js';
import { notify } from './timeline.js';
import { initCommandSearch } from './cmd_search.js';

const $ = (id) => document.getElementById(id);

// run(nom) : commande gardée (erreur dans le code…) ; COMMANDS[nom]() : directe.
export function initShortcuts({ run, COMMANDS, finish, vp, view, canvas, mech, sketch, faces, panel, drawing, picking, stopPicking }) {
  for (const b of document.querySelectorAll('[data-cmd]')) b.onclick = () => run(b.dataset.cmd);
  groupMenus(); foldablePalette(); applyLook(vp);
  markingMenu(canvas, [...[['Esquisse', '✎', 'sketch'], ['Extrusion', '⬆', 'extrude'], ['Répéter l’extrusion', '⟳', 'repeat'], ['Pousser/tirer', '⇕', 'presspull'], ['Congé', '◟', 'fillet'],
    ['Perçage', '⊙', 'hole'], ['Mesurer', '📏', 'measure'], ['Ajuster', '⤢', 'fit']].map(([l, i, k]) => [l, i, () => run(k)]), ['Annuler', '↶', () => undo(view)]], () => !sketch.active);
  $('animate').onclick = () => mech.toggle();
  for (const b of document.querySelectorAll('[data-nav]')) b.onclick = () => {
    const n = b.dataset.nav;
    if (n === 'orbit' || n === 'pan') { vp.setMode(n); for (const x of document.querySelectorAll('[data-nav=orbit],[data-nav=pan]')) x.classList.toggle('on', x === b); }
    else if (n === 'style') notify(['Ombré avec arêtes', 'Ombré', 'Filaire', 'Rendu (éclairage d’ambiance, ombre portée)'][vp.cycleStyle()]);
    else if (n === 'grid') b.classList.toggle('on', vp.toggleGrid());
    else COMMANDS[n]();
  };
  const search = initCommandSearch();
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'e') { e.preventDefault(); panel.toggle(); return; } if ((e.ctrlKey || e.metaKey) && !e.shiftKey && 'so'.includes(e.key.toLowerCase())) { e.preventDefault(); $(e.key.toLowerCase() === 's' ? 'file-save' : 'file-open').click(); return; } // Ctrl+S / Ctrl+O : le document, pas la page web
    if (drawing()) return; // la feuille a ses propres touches : Suppr y effaçait aussi l'étape choisie dans le modèle
    if (e.target.closest('input:not([type=checkbox]),select,textarea,.cm-editor')) return;
    // Annuler / rétablir : l'historique du code (toute action de l'éditeur est une réécriture).
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !sketch.active) { e.preventDefault(); (e.shiftKey ? redo : undo)(view); return; }
    if (sketch.active) { if (document.getElementById('sketch-type') || startsDim(sketch, e)) sketch.key(e); else if (e.key === 'f') COMMANDS.fit(); else if (e.key === 'e') { e.preventDefault(); finish(); /* sinon le « e » s'écrit dans le champ de distance */ } else if (e.key === 'Enter' && !sketch.spl) $('sketch-finish').onclick(); else sketch.key(e); return; }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); search.open(); return; } // recherche de commande par son nom (Fusion : touche S)
    if (e.key === 'Escape' && picking()) { stopPicking(); return; }
    if (e.key === 'Escape' && faces.active) { faces.cancel(); return; }
    if (e.key === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); COMMANDS.center(); return; } // sans quitter la commande en cours
    const keys = { s: 'sketch', e: 'extrude', f: 'fit', q: 'presspull', h: 'hole', m: 'measure', j: 'joint', Delete: 'delete', Backspace: 'delete', '?': 'help' }; // Backspace : la touche « effacer » d'un Mac
    if (keys[e.key] && !e.ctrlKey && !e.metaKey) { e.preventDefault(); run(keys[e.key]); }
  });
}

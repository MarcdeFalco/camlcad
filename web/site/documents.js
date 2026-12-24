// Documents : on part d'un document vide ; « Nouveau » en rouvre un, les pièces d'exemple
// sont dans un menu à part, et le nom du document (celui du .ml enregistré) se modifie
// dans la barre. Sur une vue vide, une carte dit par où commencer et le bouton Esquisse pulse.
// Changer de document passe par l'éditeur de code : Ctrl+Z ramène le document précédent.

export const EXAMPLES = {
  'Pièces': ['support', 'engrenage', 'charniere', 'patte'],
  'Mécanismes': ['bielle', 'quatre_barres', 'cardan', 'engrenages', 'reducteur', 'planetaire', 'cremaillere', 'vis_sans_fin', 'came', 'croix_de_malte', 'cliquet', 'coffret', 'boite_vissee', 'clip'],
};
export const BLANK_NAME = 'sans titre';
export const BLANK = 'open Cad\n\n(* Commencez par « Esquisse » ou « Boîte » dans la barre d\'outils. *)\nlet model : Shape.t Doc.t =\n  Doc.return Shape.empty\n';

import { hasSheet } from './drawing_ws.js';

const $ = (id) => document.getElementById(id);
// Nom d'un nouveau document : pas celui d'un autre qui a une mise en plan, elle deviendrait la sienne.
const blankName = () => { let n = BLANK_NAME; for (let k = 2; hasSheet(n); k++) n = `${BLANK_NAME} ${k}`; return n; };

// ctx : load(nom, code) (remplace le document), notify(texte), renamed(ancien, nouveau)
export function initDocuments(ctx) {
  const name = $('docname'), ex = $('examples'), hint = $('empty-hint');
  for (const [titre, noms] of Object.entries(EXAMPLES)) {
    const g = document.createElement('optgroup'); g.label = titre;
    for (const e of noms) g.append(new Option(e.replaceAll('_', ' '), e));
    ex.append(g);
  }
  const fresh = () => ctx.load(blankName(), BLANK); // false : refusé (esquisse en cours)
  $('file-new').onclick = async () => { if ((await fresh()) !== false) ctx.notify('Nouveau document. Ctrl+Z ramène le précédent.'); };
  ex.onchange = async () => {
    const e = ex.value; ex.value = ''; if (!e) return;
    ctx.load(e, await (await fetch(`examples/${e}.ml`)).text());
  };
  let shown = BLANK_NAME; // nom d'avant la frappe
  name.onchange = () => { name.value = name.value.trim().replace(/\.ml$/, '') || BLANK_NAME; ctx.renamed?.(shown, name.value); shown = name.value; };
  $('toolbar').addEventListener('click', () => { hint.hidden = true; }, true);
  return {
    fresh,
    name: () => name.value || BLANK_NAME,
    setName: (n) => { name.value = shown = n; },
    // Carte de départ : pièce vide et rien en cours (esquisse, dialogue).
    showEmpty: (empty) => { hint.hidden = !empty; document.querySelector('#toolbar [data-cmd=sketch]').classList.toggle('pulse', empty); },
  };
}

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

import { recents, remember, label } from './recents.js';

const $ = (id) => document.getElementById(id);

// ctx : load(nom, code) (remplace le document), notify(texte), code() (document ouvert).
// Rend load(nom, code, retrouvable) à utiliser partout : le document remplacé passe dans les récents,
// sauf s'il est tel qu'ouvert d'un exemple, d'un fichier ou vide (retrouvable ailleurs).
export function initDocuments(ctx) {
  const name = $('docname'), ex = $('examples'), hint = $('empty-hint');
  for (const [titre, noms] of Object.entries(EXAMPLES)) {
    const g = document.createElement('optgroup'); g.label = titre;
    for (const e of noms) g.append(new Option(e.replaceAll('_', ' '), e));
    ex.append(g);
  }
  const recent = document.createElement('optgroup'); recent.label = 'Récents'; ex.insertBefore(recent, ex.options[1]?.parentElement ?? null);
  const fill = () => { const l = recents(); recent.replaceChildren(...l.map((r, i) => new Option(label(r), `@${i}`))); recent.hidden = !l.length; };
  let pristine = null;
  const load = async (n, c, found) => {
    const prev = { name: name.value || BLANK_NAME, code: ctx.code?.() ?? '' };
    const r = await ctx.load(n, c); if (r === false) return r;
    if (prev.code && prev.code !== BLANK && prev.code !== pristine && prev.code !== c) remember(prev.name, prev.code);
    pristine = found ? c : null; fill();
    return r;
  };
  fill();
  const fresh = () => load(BLANK_NAME, BLANK, true); // false : refusé (esquisse en cours)
  $('file-new').onclick = async () => { if ((await fresh()) !== false) ctx.notify('Nouveau document. Ctrl+Z ramène le précédent.'); };
  ex.onchange = async () => {
    const e = ex.value; ex.value = ''; if (!e) return;
    if (e.startsWith('@')) { const r = recents()[Number(e.slice(1))]; if (r) load(r.name, r.code); return; }
    load(e, await (await fetch(`examples/${e}.ml`)).text(), true);
  };
  name.onchange = () => { name.value = name.value.trim().replace(/\.ml$/, '') || BLANK_NAME; };
  $('toolbar').addEventListener('click', () => { hint.hidden = true; }, true);
  return {
    fresh, load,
    name: () => name.value || BLANK_NAME,
    setName: (n) => { name.value = n; },
    // Carte de départ : pièce vide et rien en cours (esquisse, dialogue).
    showEmpty: (empty) => { hint.hidden = !empty; document.querySelector('#toolbar [data-cmd=sketch]').classList.toggle('pulse', empty); },
  };
}

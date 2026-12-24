// Fichier (Black Book ch. 1 : Open, Save, Recover) : le document est son code OCaml.
// Ouvrir un .ml, l'enregistrer, et reprise automatique du dernier état (stockage du navigateur).
import { EditorView } from 'codemirror';
import { StateEffect } from '@codemirror/state';

import { remember } from './recents.js';

const KEY = 'camlcad.document';

// Téléchargement d'un fichier produit par l'éditeur.
export function saveBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
}

// ctx : view, load(nom, code, retrouvable), name(), download(blob, ext, nom), notify(texte)
export function initFiles(ctx) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.ml,text/plain', hidden: true, id: 'open-file' });
  document.body.append(input);
  input.onchange = async () => {
    const f = input.files[0]; input.value = ''; if (!f) return;
    // Maillage ou fichier binaire : pas un document ; le document ouvert reste.
    const text = await f.text();
    if (/\.(stl|3mf|obj|step|stp)$/i.test(f.name)) { ctx.notify(`« ${f.name} » est un maillage, pas un document camlcad : Insérer (STL, 3MF) l'ajoute à la pièce.`, true); return; }
    if (/[\0\uFFFD]/.test(text)) { ctx.notify(`« ${f.name} » n'est pas un fichier texte : un document camlcad est un fichier .ml.`, true); return; }
    ctx.load(f.name.replace(/\.ml$/, ''), text, true);
  };
  document.getElementById('file-open').onclick = () => input.click();
  document.getElementById('file-save').onclick = () =>
    ctx.download(new Blob([ctx.view.state.doc.toString()], { type: 'text/plain' }), 'ml', ctx.name());
  // Sauvegarde continue (à chaque modification, un peu différée).
  // sessionStorage : l'état de cet onglet, à qui un autre onglet ouvert ne prend pas la place.
  let t = null, mine = null;
  const save = () => { clearTimeout(t); t = null; mine = JSON.stringify({ name: ctx.name(), code: ctx.view.state.doc.toString() }); for (const s of ['localStorage', 'sessionStorage']) try { window[s].setItem(KEY, mine); } catch { /* stockage plein ou interdit */ } };
  ctx.view.dispatch({ effects: StateEffect.appendConfig.of(EditorView.updateListener.of((u) => {
    if (!u.docChanged) return;
    clearTimeout(t);
    t = setTimeout(save, 400);
  })) });
  // Page fermée ou rechargée avant la sauvegarde différée : on écrit tout de suite.
  addEventListener('pagehide', () => {
    if (t) save();
    // Un autre onglet a enregistré après nous : notre document reste dans les récents.
    try { if (mine && localStorage.getItem(KEY) !== mine) { const d = JSON.parse(mine); remember(d.name, d.code); } } catch { /* stockage interdit */ }
  });
  document.getElementById('docname')?.addEventListener('change', () => setTimeout(save)); // nom changé seul : gardé aussi
  // Reprise : rend vrai si un document a été rouvert.
  return function restore() {
    try {
      const d = JSON.parse(sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY) ?? 'null');
      if (!d?.code) return false;
      ctx.load(d.name || 'document', d.code);
      ctx.notify(`Document « ${d.name} » repris dans l'état où vous l'aviez laissé.`);
      return true;
    } catch { return false; }
  };
}

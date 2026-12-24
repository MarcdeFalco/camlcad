// Polices des textes : celles du site, et les fichiers .ttf ouverts par l'utilisateur (gardés dans le
// navigateur comme les STL insérés). Le code les cite : « Cad_parts.Font.of_file "nom.ttf" ». Elles sont lues
// par le worker, qui dessine aussi l'aperçu : il est exactement ce que le modèle donnera.
import * as THREE from 'three';
import { keep, kept, freeName } from './import_store.js';

export const SITE_FONTS = { 'FiraCode-Regular.ttf': 'Fira Code', 'FiraCode-Bold.ttf': 'Fira Code gras' };
let worker = null, seq = 0; const waiting = new Map(), given = new Map();
export function initFonts(w) {
  worker = w; given.clear();
  // Avant le traitement général des réponses (main.js), qui attend un modèle évalué.
  const next = w.onmessage;
  w.onmessage = (e) => { const m = e.data; if (m.kind !== 'text') return next?.call(w, e); waiting.get(m.id)?.(m); waiting.delete(m.id); };
}
// Donne au worker une police du site, une seule fois ; les autres lui sont données au démarrage.
export function loadFont(name) {
  if (!(name in SITE_FONTS)) return Promise.resolve();
  if (!given.has(name)) given.set(name, (async () => {
    const r = await fetch(`fonts/${name}`); if (!r.ok) throw new Error(`police « ${name} » introuvable sur le site`);
    worker.postMessage({ kind: 'file', name, data: new Uint8Array(await r.arrayBuffer()) });
  })().catch((e) => { given.delete(name); throw e; }));
  return given.get(name);
}
// Nom du fichier -> libellé.
export async function fontList() {
  const own = [...(await kept()).keys()].filter((n) => /\.ttf$/i.test(n) && !(n in SITE_FONTS)).sort();
  return { ...SITE_FONTS, ...Object.fromEntries(own.map((n) => [n, n.replace(/\.ttf$/i, '')])) };
}
// Texte en volume, centré, épais de 1 : { geometry, width, height }. Rejette avec un message lisible.
export async function fontText({ font, text, size, align, line }) {
  await loadFont(font); const id = `texte${++seq}`;
  const m = await new Promise((ok) => { waiting.set(id, ok); worker.postMessage({ kind: 'text', id, font, text, size, align, line, overrides: [] }); });
  if (m.error) throw new Error(m.error.replace(/^Font : /, ''));
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(m.vertices, 3)); geometry.setIndex(new THREE.BufferAttribute(m.triangles, 1)); geometry.computeVertexNormals();
  return { geometry, width: m.width, height: m.height };
}
// Fichier .ttf choisi sur l'ordinateur : gardé, donné au worker, essayé ; then(nom). [as] : nom imposé (fichier manquant).
export function openFont(notify, then, as = null) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.ttf', hidden: true, id: 'open-font' });
  document.body.append(input);
  input.onchange = async () => {
    const f = input.files[0]; input.remove(); if (!f) return;
    try {
      const data = new Uint8Array(await f.arrayBuffer()), name = as ?? await freeName(f.name.normalize('NFC').replace(/[^\p{L}\p{N}_.-]+/gu, '_').replace(/(\.ttf)?$/i, '.ttf'), data, SITE_FONTS);
      worker.postMessage({ kind: 'file', name, data });
      await fontText({ font: name, text: 'A', size: 10, align: 'left', line: 1 }); // refusée si elle est illisible
      try { await keep(name, data); } catch { notify('Police non gardée par le navigateur : elle sera perdue au rechargement.', true); }
      then(name);
    } catch (e) { notify(`Police « ${f.name} » : ${e.message}.`, true); }
  };
  input.click();
}

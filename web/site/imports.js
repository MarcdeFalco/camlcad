// Insérer un maillage STL ou 3MF (Black Book ch. 1, Insert Mesh) : lu, réparé s'il le faut, confié au
// worker (système de fichiers du toplevel) et gardé dans le navigateur. Le code le lit :
// « Shape.of_mesh (Cad_export.Stl.of_file "nom.stl") », joint à la pièce. Un maillage ouvert est
// montré avec ses bords en rouge : le noyau en ferait un solide vide.
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { readMesh } from './mesh_read.js';
import { repairMesh, toStl } from './mesh_repair.js';
import { keep, kept, freeName } from './import_store.js';
import { initFonts, loadFont, openFont, SITE_FONTS } from './fonts.js';

// Au démarrage du worker : tous les fichiers gardés (maillages, polices) lui sont redonnés (avant la première évaluation).
export async function sendImports(worker) { initFonts(worker); for (const [name, data] of await kept()) worker.postMessage({ kind: 'file', name, data }); }

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_.-]+/g, '_') || 'objet';

// Noms des fichiers gardés : celui du fichier choisi, suivi de celui de la pièce s'il y en a plusieurs.
function fileNames(base, meshes) {
  const used = new Set();
  return meshes.map((m) => { let name = meshes.length > 1 ? `${base}-${slug(m.name)}` : base; while (used.has(name)) name += '_'; used.add(name); return `${name}.stl`; });
}
// Garde un maillage et le donne au worker ; faux si le navigateur n'a pas pu le garder.
async function store(worker, name, data) {
  let ok = true;
  try { await keep(name, data); } catch { ok = false; }
  worker.postMessage({ kind: 'file', name, data });
  return ok;
}

async function insert(d, worker, base, meshes) {
  const files = []; let code = '', lost = false;
  for (const [i, name] of fileNames(base, meshes).entries()) {
    const data = toStl(meshes[i]); files[i] = await freeName(name, data);
    if (!await store(worker, files[i], data)) lost = true;
  }
  const n = d.ctx.nextIndex(); // après les attentes : une étape a pu s'ajouter entre-temps
  for (const i of files.keys()) {
    code += `  let%feat import${n + i} = Shape.of_mesh (Cad_export.Stl.of_file "${files[i]}") in\n`;
  }
  const last = n + meshes.length, names = meshes.map((_, i) => `import${n + i}`);
  if (meshes.length > 1) code += `  let%feat import${last} = Shape.(${names.join(' + ')}) in\n`;
  d.ctx.insert(code, meshes.length > 1 ? `import${last}` : names[0], 'join', last);
  const notes = [...new Set(meshes.flatMap((m) => m.notes))];
  d.ctx.notify([meshes.length > 1 ? `${meshes.length} pièces insérées.` : '', notes.length ? `Maillage réparé : ${notes.join(', ')}.` : '', lost ? 'Fichier non gardé par le navigateur : il sera perdu au rechargement.' : ''].filter(Boolean).join(' ') || 'Maillage inséré : fermé, rien à réparer.');
}

// Maillage qui reste ouvert : bords en rouge dans la vue, tailles des trous, et le choix de boucher.
function refuse(d, worker, base, raw, meshes) {
  const bad = meshes.filter((m) => m.edges.length), holes = bad.flatMap((m) => m.holes), g = new THREE.Group();
  for (const m of meshes) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(m.V, 3)); geo.setIndex(m.T); g.add(new THREE.Mesh(geo));
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(m.edges.flat()), new THREE.LineBasicMaterial({ color: 0xe03131, depthTest: false })); l.renderOrder = 6; g.add(l);
  }
  const size = Math.max(0, ...holes.map((h) => h.size));
  d.open('MAILLAGE OUVERT', [
    el('div', { id: 'import-refus', textContent: holes.length ? `${holes.length > 1 ? `${holes.length} trous` : 'Un trou'} dans la surface, ${holes.length > 1 ? 'le plus grand de' : 'de'} ${fmt(size)} mm : ce n’est pas un volume, il ne peut être ni coupé ni imprimé.` : 'La surface se croise ou ne se referme pas : ce n’est pas un volume.' }),
    el('div', { className: 'hint', textContent: holes.length ? 'Bords en rouge. Boucher tend une surface d’un bord à l’autre : à vérifier ensuite.' : 'Bords en rouge. Réparez-le dans le logiciel d’origine, puis réinsérez-le.' }),
  ], holes.length ? { key: 'import', okLabel: 'Boucher et insérer', ok: () => {
    const all = raw.map((m) => ({ name: m.name, ...repairMesh(m, true) }));
    if (all.some((m) => m.edges.length)) { d.ctx.notify('Trous impossibles à boucher : réparez le maillage dans son logiciel d’origine.', true); return false; }
    insert(d, worker, base, all);
  } } : { key: 'import', okLabel: 'Fermer', cancel: false });
  d.setPreview(g, 0x8c9aa8); d.ctx.viewport.fit([g]);
}

// Choix d'un fichier STL ou 3MF, lu : then(nom sans extension, maillages bruts) ; les erreurs sont dites.
function choose(d, then) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.stl,.3mf', hidden: true, id: 'import-stl' });
  document.body.append(input);
  input.onchange = async () => {
    const f = input.files[0]; input.remove();
    if (!f) return;
    try { await then(slug(f.name.replace(/\.[^.]*$/, '')), await readMesh(f.name, new Uint8Array(await f.arrayBuffer()))); } catch (e) { d.ctx.notify(`Insérer « ${f.name} » : ${e.message}`, true); }
  };
  input.click();
}
export function importStl(d, worker) {
  choose(d, async (base, raw) => {
    const meshes = raw.map((m) => ({ name: m.name, ...repairMesh(m) }));
    if (meshes.some((m) => m.T.length < 12)) throw new Error('ce maillage n’a pas de volume.');
    if (meshes.some((m) => m.edges.length)) refuse(d, worker, base, raw, meshes);
    else await insert(d, worker, base, meshes);
  });
}

// Le code cite un fichier que ce navigateur n'a pas (document venu d'un autre ordinateur) : le
// redemander, une fois par nom. Rend un message clair, ou null si l'erreur est autre.
const asked = new Set();
export function missingFile(d, worker, error, reeval) {
  const name = /Sys_error ?\(?"(?:[^"]*\/)?([^"/]+): No such file/.exec(error)?.[1]; if (!name) return null;
  if (name in SITE_FONTS) { loadFont(name).then(reeval, (e) => d.ctx.notify(`${e.message}.`, true)); return `Chargement de la police « ${SITE_FONTS[name]} »…`; }
  if (/\.ttf$/i.test(name)) {
    if (!asked.has(name) && !d.key) {
      asked.add(name);
      d.open('POLICE MANQUANTE', [el('div', { id: 'import-manquant', textContent: `Le document utilise la police « ${name} », absente de ce navigateur.` })],
        { key: 'missing', okLabel: 'Choisir le fichier…', cancelLabel: 'Plus tard', ok: () => openFont(d.ctx.notify, reeval, name) });
    }
    return `Police « ${name} » absente de ce navigateur : ouvrez-la (Texte, « Ouvrir une police… »), ou choisissez-en une autre dans le code.`;
  }
  if (!asked.has(name) && !d.key) {
    asked.add(name);
    d.open('FICHIER MANQUANT', [
      el('div', { id: 'import-manquant', textContent: `Le document utilise « ${name} », absent de ce navigateur.` }),
      el('div', { className: 'hint', textContent: 'Les fichiers insérés restent dans le navigateur où ils l’ont été : choisissez à nouveau le STL ou le 3MF d’origine.' }),
    ], { key: 'missing', okLabel: 'Choisir le fichier…', cancelLabel: 'Plus tard', ok: () => choose(d, async (base, raw) => {
      const meshes = raw.map((m) => ({ name: m.name, ...repairMesh(m, true) })), files = fileNames(base, meshes);
      if (meshes.some((m) => m.T.length < 12 || m.edges.length)) throw new Error('ce maillage n’est pas un volume fermé.');
      if (files.includes(name)) for (const [i, m] of meshes.entries()) { const data = toStl(m); if (files[i] === name || await freeName(files[i], data) === files[i]) await store(worker, files[i], data); } // les autres pièces du même 3MF servent sans doute aussi, sauf si un autre fichier a pris leur nom
      else if (meshes.length === 1) await store(worker, name, toStl(meshes[0]));
      else throw new Error(`aucune de ses pièces ne s’appelle « ${name} ».`);
      reeval();
    }) });
  }
  return `Fichier « ${name} » absent de ce navigateur : réinsérez-le (Insérer STL / 3MF).`;
}

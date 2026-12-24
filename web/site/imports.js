// Insérer un maillage STL ou 3MF (Black Book ch. 1, Insert Mesh) : lu, réparé s'il le faut, confié au
// worker (système de fichiers du toplevel) et gardé dans le navigateur. Le code le lit :
// « Shape.of_mesh (Cad_export.Stl.of_file "nom.stl") », joint à la pièce. Un maillage ouvert est
// montré avec ses bords en rouge : le noyau en ferait un solide vide.
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { readMesh } from './mesh_read.js';
import { repairMesh, toStl } from './mesh_repair.js';
import { keep, kept } from './import_store.js';

// Au démarrage du worker : tous les maillages gardés lui sont redonnés (avant la première évaluation).
export async function sendImports(worker) { for (const [name, data] of await kept()) worker.postMessage({ kind: 'file', name, data }); }

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_.-]+/g, '_') || 'objet';

async function insert(d, worker, base, meshes) {
  const n = d.ctx.nextIndex(), used = new Set(); let code = '', lost = false;
  for (const [i, m] of meshes.entries()) {
    let name = meshes.length > 1 ? `${base}-${slug(m.name)}` : base;
    while (used.has(name)) name += '_';
    used.add(name);
    const data = toStl(m);
    try { await keep(`${name}.stl`, data); } catch { lost = true; }
    worker.postMessage({ kind: 'file', name: `${name}.stl`, data });
    code += `  let%feat import${n + i} = Shape.of_mesh (Cad_export.Stl.of_file "${name}.stl") in\n`;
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

export function importStl(d, worker) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.stl,.3mf', hidden: true, id: 'import-stl' });
  document.body.append(input);
  input.onchange = async () => {
    const f = input.files[0]; input.remove();
    if (!f) return;
    try {
      const raw = await readMesh(f.name, new Uint8Array(await f.arrayBuffer())), meshes = raw.map((m) => ({ name: m.name, ...repairMesh(m) }));
      const base = slug(f.name.replace(/\.[^.]*$/, ''));
      if (meshes.some((m) => m.T.length < 12)) d.ctx.notify('Insérer : ce maillage n’a pas de volume.', true);
      else if (meshes.some((m) => m.edges.length)) refuse(d, worker, base, raw, meshes);
      else await insert(d, worker, base, meshes);
    } catch (e) { d.ctx.notify(`Insérer « ${f.name} » : ${e.message}`, true); }
  };
  input.click();
}

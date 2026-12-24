// Symétrie (Black Book ch. 4, Mirror) par rapport à un plan d'origine, un plan de construction ou
// une face plane, choisi dans la liste, le navigateur ou la vue : de la feature `f` choisie, ou de
// toute la pièce (sans sélection, ou choisie dans le dialogue : une demi-pièce dessinée une fois
// et complétée). `geo` : maillage de `f` (aperçu) ; cut : `f` sert à couper.
import * as THREE from 'three';
import { el } from './timeline.js';
import { choice, row, OPS } from './dialogs.js';
import { faceSketch } from './planes.js';

// Plans passant par l'origine : la normale suffit.
const NORMALS = { XY: 'Geom.V3.ez', XZ: 'Geom.V3.ey', YZ: 'Geom.V3.ex' };

export function mirror(d, f, geo, cut = false) {
  const part = d.ctx.part(), vp = d.ctx.viewport;
  if (!f && !part) { d.ctx.notify('Pas de pièce à compléter par symétrie.', true); return; }
  const planes = d.ctx.allPlanes(), P = { what: f ? 'feat' : 'part', plane: 'YZ', op: cut ? 'cut' : 'join' };
  const refs = Object.fromEntries(Object.entries(planes).map(([k, p]) => [k, { frame: p.frame, code: p.code, label: NORMALS[k] ? `Plan ${k}` : k }]));
  const preview = () => {
    const g = new THREE.Group(), src = P.what === 'part' ? part?.geometry : geo, { z, origin } = refs[P.plane].frame;
    if (src) {
      // x ↦ x − 2 (z·(x − origine)) z
      const c = 2 * z.dot(origin), [a, b, e] = z.toArray(), o = new THREE.Mesh(src.clone());
      o.matrixAutoUpdate = false;
      o.matrix.set(1 - 2 * a * a, -2 * a * b, -2 * a * e, c * a, -2 * a * b, 1 - 2 * b * b, -2 * b * e, c * b, -2 * a * e, -2 * b * e, 1 - 2 * e * e, c * e, 0, 0, 0, 1);
      g.add(o);
    }
    opRow.hidden = P.what === 'part';
    d.setPreview(g, P.what === 'feat' && P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const planeSel = choice({}, null, (v) => set(v));
  const set = (k) => { P.plane = k; planeSel.replaceChildren(...Object.entries(refs).map(([r, { label }]) => new Option(label, r))); planeSel.value = k; preview(); };
  const opRow = row('Opération', choice(OPS, P.op, (v) => { P.op = v; preview(); }));
  d.open(f ? `SYMÉTRIE · ${f.name}` : 'SYMÉTRIE DE LA PIÈCE', [
    row('Plan', planeSel),
    el('div', { className: 'hint', textContent: 'Ou cliquez un plan (vue, navigateur) ou une face plane.' }),
    ...(f && part ? [row('Objet', choice({ feat: f.name, part: 'Toute la pièce' }, P.what, (v) => { P.what = v; preview(); }))] : []),
    opRow,
  ], {
    key: 'mirror',
    ok: () => {
      const n = d.ctx.nextIndex(), name = `symetrie${n}`, normal = NORMALS[P.plane], { code } = refs[P.plane];
      const image = (x) => (normal ? `mirror ~normal:${normal} ${x}` : `Cad_parts.Repeat.mirror ${code} ${x}`);
      if (P.what === 'part') d.ctx.insertResult(name, (x) => `Shape.(${x} + ${image(x)})`);
      else d.ctx.insert(`  let%feat ${name} = ${normal ? `Shape.(${image(f.name)})` : image(f.name)} in\n`, name, P.op, n);
    },
  });
  d.planePick = (k) => { if (!refs[k]) return false; set(k); return true; };
  d.canvasClick = (e) => {
    const face = d.ctx.faceAt(e), k = !face && vp.pickPlane(e);
    if (face) {
      const s = faceSketch(d.ctx.journal(), face);
      refs.face = { frame: s.frame, code: `(${s.code})`, label: s.ref ? `Face de ${s.ref[0]}` : 'Face cliquée' };
      set('face');
    } else if (k) set(k);
    return !!(face || k);
  };
  vp.showPlanes(planes); d.ctx.onCloseExtra = () => vp.hidePlanes();
  set(P.plane);
}

// Filetages (Black Book ch. 4, Thread) : tailles métriques, tige filetée et trou taraudé.
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row, OPS } from './dialogs.js';
import { lit, v3 } from './dialogs_features.js';

// Filetages métriques ISO, pas gros (Cad_parts.Thread.pitch).
export const METRIC = { M2: [2, 0.4], M2_5: [2.5, 0.45], M3: [3, 0.5], M4: [4, 0.7], M5: [5, 0.8], M6: [6, 1], M8: [8, 1.25], M10: [10, 1.5], M12: [12, 1.75], M14: [14, 2], M16: [16, 2], M20: [20, 2.5] };
export const METRIC_LABELS = Object.fromEntries(Object.keys(METRIC).map((k) => [k, k.replace('_', '.')]));

// Pièce de révolution bâtie sur z depuis l'origine, mise sur son axe et à sa place : code et aperçu.
export const placing = (P) => (P.axis === 'X' ? ' |> rotate ~axis:Geom.V3.ey ~deg:90.' : P.axis === 'Y' ? ' |> rotate ~axis:Geom.V3.ex ~deg:(-90.)' : '') + (P.pos.x || P.pos.y || P.pos.z ? ` |> translate ${v3(P.pos)}` : '');
export const placed = (P, mesh) => { const g = new THREE.Group(); g.add(mesh); if (P.axis === 'X') g.rotation.y = Math.PI / 2; if (P.axis === 'Y') g.rotation.x = -Math.PI / 2; g.position.set(P.pos.x, P.pos.y, P.pos.z); return g; };

// Tige filetée (vis) ISO : taille, longueur, position, opération (Black Book ch. 4, Thread).
export function threadRod(d) {
  const P = { size: 'M6', h: 20, axis: 'Z', pos: { x: 0, y: 0, z: 0 }, op: 'join', gap: 0.15 };
  const empty = d.ctx.isEmpty();
  const preview = () => {
    const [dm] = METRIC[P.size], c = new THREE.Mesh(new THREE.CylinderGeometry(dm / 2, dm / 2, P.h, 24));
    if (P.axis === 'Z') c.rotation.x = Math.PI / 2; if (P.axis === 'X') c.rotation.z = Math.PI / 2;
    c.position.set(P.pos.x, P.pos.y, P.pos.z); c.position[P.axis.toLowerCase()] += P.h / 2;
    d.setPreview(c, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const xyz = el('span', { className: 'xyz' }, ...['x', 'y', 'z'].map((k) => num(P.pos[k], (v) => { P.pos[k] = v; preview(); })));
  const gap = row('Jeu', num(P.gap, (v) => { P.gap = v; }, { min: 0, step: 0.05 }), el('span', { className: 'unit', textContent: 'mm' })); gap.hidden = true;
  d.open('TIGE FILETÉE', [
    row('Taille', choice(METRIC_LABELS, P.size, (v) => { P.size = v; preview(); })),
    row('Longueur', num(P.h, (v) => { P.h = v; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Axe', choice({ X: 'X', Y: 'Y', Z: 'Z' }, P.axis, (v) => { P.axis = v; preview(); })), row('Position', xyz),
    row('Opération', empty ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(OPS, P.op, (v) => { P.op = v; gap.hidden = v !== 'cut'; preview(); })),
    gap, el('div', { className: 'hint', textContent: 'Couper : trou taraudé. Jeu au rayon : 0,15 mm pour visser serré, 0,4 mm pour tourner librement une fois imprimé.' }),
  ], {
    key: 'thread',
    ok: () => {
      if (!(P.h > 0) || !(P.gap >= 0)) return false;
      const [dm, pas] = METRIC[P.size], n = d.ctx.nextIndex(), name = `filetage${n}`;
      d.ctx.insert(`  let%feat ${name} = Shape.(Cad_parts.Thread.${P.op === 'cut' ? 'tap' : 'rod'} ~d:${lit(dm)} ~pitch:${lit(pas)} ~h:${lit(P.h)}${P.op === 'cut' && P.gap !== 0.15 ? ` ~clearance:${lit(P.gap)}` : ''} ()${placing(P)}) in\n`, name, P.op, n);
    },
  });
  preview();
}

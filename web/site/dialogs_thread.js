// Filetages (Black Book ch. 4, Thread) : tailles métriques, tige filetée et trou taraudé, filet
// taillé sur une face cylindrique de la pièce (arbre ou trou).
import { dims } from './dim_input.js';
import * as THREE from 'three';
import { el } from './timeline.js';
import { choice, row, xyz, BODY_OPS } from './dialogs.js';
import { bodyFeature, roundRef, roundSpans } from './round_names.js';
import { lit, litp, v3, v3n, v3x } from './dialogs_features.js';

// Filetages métriques ISO, pas gros (Cad_parts.Thread.pitch).
export const METRIC = { M2: [2, 0.4], M2_5: [2.5, 0.45], M3: [3, 0.5], M4: [4, 0.7], M5: [5, 0.8], M6: [6, 1], M8: [8, 1.25], M10: [10, 1.5], M12: [12, 1.75], M14: [14, 2], M16: [16, 2], M20: [20, 2.5] };
export const METRIC_LABELS = Object.fromEntries(Object.keys(METRIC).map((k) => [k, k.replace('_', '.')]));

// Pièce de révolution bâtie sur z depuis l'origine, mise sur son axe et à sa place : code et aperçu.
// C : cotes de la position (dims), quand elle peut suivre des paramètres.
export const placing = (P, C) => (P.axis === 'X' ? ' |> rotate ~axis:Geom.V3.ey ~deg:90.' : P.axis === 'Y' ? ' |> rotate ~axis:Geom.V3.ex ~deg:(-90.)' : '') + (C?.any('x', 'y', 'z') ? ` |> translate (Geom.V3.v ${C.code('x')} ${C.code('y')} ${C.code('z')})` : P.pos.x || P.pos.y || P.pos.z ? ` |> translate ${v3x(P.pos)}` : '');
export const placed = (P, mesh) => { const g = new THREE.Group(); g.add(mesh); if (P.axis === 'X') g.rotation.y = Math.PI / 2; if (P.axis === 'Y') g.rotation.x = -Math.PI / 2; g.position.set(P.pos.x, P.pos.y, P.pos.z); return g; };

// Tige filetée (vis) ISO : taille, longueur, position, opération (Black Book ch. 4, Thread).
export function threadRod(d) {
  const P = { size: 'M6', h: 20, axis: 'Z', pos: { x: 0, y: 0, z: 0 }, op: 'join', gap: 0.15 }, C = dims(P, () => preview()), at = dims(P.pos, () => preview());
  const empty = d.ctx.isEmpty();
  const preview = () => {
    const [dm] = METRIC[P.size], c = new THREE.Mesh(new THREE.CylinderGeometry(dm / 2, dm / 2, P.h, 24));
    if (P.axis === 'Z') c.rotation.x = Math.PI / 2; if (P.axis === 'X') c.rotation.z = Math.PI / 2;
    c.position.set(P.pos.x, P.pos.y, P.pos.z); c.position[P.axis.toLowerCase()] += P.h / 2;
    d.setPreview(c, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const gap = row('Jeu', C.input('gap', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })); gap.hidden = true;
  d.open('TIGE FILETÉE', [
    row('Taille', choice(METRIC_LABELS, P.size, (v) => { P.size = v; preview(); })),
    row('Longueur', C.input('h', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Axe', choice({ X: 'X', Y: 'Y', Z: 'Z' }, P.axis, (v) => { P.axis = v; preview(); })), row('Position', xyz(at)),
    row('Opération', empty ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; gap.hidden = v !== 'cut'; preview(); })),
    gap, el('div', { className: 'hint', textContent: 'Couper : trou taraudé. Jeu au rayon : 0,15 mm pour visser serré, 0,4 mm pour tourner librement une fois imprimé.' }),
  ], {
    key: 'thread',
    ok: () => {
      if (!(P.h > 0) || !(P.gap >= 0)) return false;
      const [dm, pas] = METRIC[P.size], n = d.ctx.nextIndex(), name = `filetage${n}`;
      d.ctx.insert(`  let%feat ${name} = Shape.(Cad_parts.Thread.${P.op === 'cut' ? 'tap' : 'rod'} ~d:${lit(dm)} ~pitch:${lit(pas)} ~h:${C.code('h')}${P.op === 'cut' && (P.gap !== 0.15 || C.any('gap')) ? ` ~clearance:${C.code('gap')}` : ''} ()${placing(P, at)}) in\n`, name, P.op, n);
    },
  });
  preview();
}

// Pas métrique proposé pour un diamètre : pas gros ISO du plus proche diamètre de la norme.
const COARSE = [[2, 0.4], [2.5, 0.45], [3, 0.5], [4, 0.7], [5, 0.8], [6, 1], [8, 1.25], [10, 1.5], [12, 1.75], [14, 2], [16, 2], [20, 2.5], [24, 3], [30, 3.5], [36, 4], [42, 4.5], [48, 5], [56, 5.5], [64, 6]];
// Pour un trou : celui de la taille dont il est l'avant-trou (Ø10 : M12). Comme Thread.cut.
const coarse = (d, outer) => { const far = ([D, p]) => Math.abs((outer ? D : D - 1.0825 * p) - d); return COARSE.reduce((b, c) => (far(c) < far(b) ? c : b))[1]; };

// Filetage taillé sur une face cylindrique c (cylinderFace) : diamètre lu sur la pièce, pas et
// longueur réglables, compté depuis le bout le plus proche du clic `p`. Arbre : la matière entre
// les filets est retirée. Trou : son Ø est le nominal, comme Fusion (le trou est resserré au Ø
// intérieur, filets compris, jeu d'impression), ou le perçage (filets creusés dans la paroi).
// Face nommée du résultat : « Thread.cut résultat "d/flanc" » (Thread.sleeve pour un trou au nominal),
// qui suit la pièce ; des nombres pour une face sans nom.
export function threadFace(d, c, p) {
  const dia = Math.round(2 * c.r * 100) / 100, H = Math.round(c.h * 100) / 100, near = p.clone().sub(c.center).dot(c.axis) < c.h / 2;
  const iso = COARSE.some(([D]) => Math.abs(D - dia) <= 0.25); // taille normalisée, comme Thread.sleeve
  const auto = () => coarse(dia, c.outer || P.bore === 'nominal'); // pas proposé
  const P = { full: true, h: H, end: near ? 'lo' : 'hi', bore: 'nominal' }; P.pitch = auto();
  const C = dims(P, () => preview());
  const h = () => (P.full ? H : Math.min(P.h, H)), z0 = () => (P.end === 'lo' ? 0 : H - h());
  const x = new THREE.Vector3(Math.abs(c.axis.x) < 0.9 ? 1 : 0, Math.abs(c.axis.x) < 0.9 ? 0 : 1, 0); x.addScaledVector(c.axis, -x.dot(c.axis)).normalize();
  const preview = () => { // hélices tracées sur la face
    const g = new THREE.Group(), y = c.axis.clone().cross(x), n = h() / Math.max(0.05, P.pitch), pts = [];
    for (let i = 0; i <= Math.min(20000, Math.ceil(n * 48)); i++) { const t = (i / 48) * 2 * Math.PI, r = c.r * 1.002; pts.push(c.center.clone().addScaledVector(x, r * Math.cos(t)).addScaledVector(y, r * Math.sin(t)).addScaledVector(c.axis, Math.min(z0() + h(), z0() + (P.pitch * i) / 48))); }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xe74c3c })));
    d.setPreview(g);
  };
  const pitchIn = C.input('pitch', { min: 0 }), hIn = C.input('h', { min: 0 }); hIn.disabled = true;
  const names = Math.abs(c.axis.z) > 0.99 ? { lo: 'le bas', hi: 'le haut' } : { lo: 'le premier bout', hi: 'l’autre bout' };
  d.open('FILETAGE', [
    row('Face', el('span', { className: 'hint', textContent: `${c.outer ? 'arbre' : 'trou'} Ø${dia}, long de ${H} mm` })),
    ...(c.outer ? [] : [row('Le trou est', choice({ nominal: `${iso ? `M${dia}` : `Ø${dia}, hors norme`} : resserré au Ø intérieur`, drill: 'le perçage : filets creusés autour' }, P.bore, (v) => {
      const same = P.pitch === auto() && !C.any('pitch'); // pas laissé tel quel : celui de l'autre lecture
      P.bore = v; if (same) { C.set('pitch', auto()); pitchIn.value = P.pitch; preview(); }
    }))]),
    row('Pas', pitchIn, el('span', { className: 'unit', textContent: 'mm' })),
    row('Toute la longueur', Object.assign(el('input', { type: 'checkbox', checked: true }), { onchange: (e) => { P.full = e.target.checked; hIn.disabled = P.full; preview(); if (!P.full) { hIn.focus(); hIn.select(); } } })),
    row('Longueur', hIn, el('span', { className: 'unit', textContent: 'mm' })),
    row('Depuis', choice(names, P.end, (v) => { P.end = v; preview(); })),
  ], {
    key: 'threadface',
    ok: () => {
      // Filet de Thread.rod ; diamètre nominal ISO d'un trou lisse : D1 + 1,0825 pas.
      const depth = 0.6134 * P.pitch, bore = 0.54127 * P.pitch, L = h(), e = 0.01;
      if (!(P.pitch > 0 && L > 0)) return false;
      const nominal = !c.outer && P.bore === 'nominal';
      if (depth >= c.r) { d.ctx.notify('Filetage : pas trop grand pour ce diamètre.', true); return false; }
      const n = d.ctx.nextIndex(), name = `filetage${n}`, z = z0(), body = bodyFeature(d.ctx), ref = roundRef(body, c);
      if (ref) {
        const all = roundSpans(d.ctx.mesh(), c), k = all.findIndex(([a, b]) => a < c.h / 2 && b > c.h / 2); // la partie cliquée
        const span = all.length > 1 && k >= 0 ? ` ~span:${ref.flip ? all.length - 1 - k : k}` : '';
        const pitch = P.pitch !== auto() || (nominal && !iso) || C.any('pitch') ? ` ~pitch:${C.code('pitch')}` : '', len = P.full ? '' : ` ~h:${C.code('h')}${(P.end === 'hi') !== ref.flip ? ' ~far:true' : ''}`;
        d.ctx.insert(`  let%feat ${name} = Cad_parts.Thread.${nominal ? 'sleeve' : 'cut'}${span}${pitch}${len} ${body.name} "${ref.name}" in\n`, name, nominal ? 'join' : 'cut', n);
        return;
      }
      const tool = c.outer
        ? `(cylinder ~r:${lit(dia / 2 + 1)} ~h:${lit(L)} () - (Cad_parts.Thread.rod ~d:${lit(dia)} ~pitch:${lit(P.pitch)} ~h:${lit(L + 2 * e)} () |> translate (Geom.V3.v 0. 0. (-0.01))))`
        : nominal ? `(cylinder ~r:${lit(dia / 2 + e)} ~h:${lit(L)} () - Cad_parts.Thread.tap ~d:${lit(dia)} ~pitch:${C.code('pitch')} ~h:${lit(L)} ())`
        : `Cad_parts.Thread.tap ~d:${lit(dia + 2 * bore)} ~pitch:${lit(P.pitch)} ~h:${lit(L)} ()`;
      const at = z ? ` |> translate (Geom.V3.v 0. 0. ${litp(z)})` : '';
      d.ctx.insert(`  let%feat ${name} =\n    let repere = Geom.Frame.make ~origin:${v3(c.center)} ~x:${v3n(x)} ~z:${v3n(c.axis)} in\n    Shape.(${tool}${at} |> place repere)\n  in\n`, name, nominal ? 'join' : 'cut', n);
    },
  });
  preview();
}

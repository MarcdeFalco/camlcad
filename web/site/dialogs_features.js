// Dialogues des features du chapitre 4 du Black Book (Advanced 3D Modeling) : combiner,
// déplacer… (réseaux : dialogs_pattern.js, symétrie : dialogs_mirror.js, perçage : dialogs_hole.js, filetage : dialogs_thread.js).
// Chacun écrit une feature dans le code (insert du contexte des dialogues) et la combine au
// résultat (Joindre, Couper…).
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { num, choice, row, OPS, BODY_OPS } from './dialogs.js';
import { dims, dimInput } from './dim_input.js';
import { distanceHandle } from './gizmo.js'; import { faceRepere } from './planes.js';
import { lit, litp } from './code_text.js';
export { lit, litp } from './code_text.js';

export const v3x = (v) => `(Geom.V3.v ${litp(v.x)} ${litp(v.y)} ${litp(v.z)})`; // valeurs tapées : telles quelles ; v3, au centième, pour les points lus sur le maillage
export const v3 = (v) => `(Geom.V3.v ${litp(Math.round(v.x * 100) / 100 + 0)} ${litp(Math.round(v.y * 100) / 100 + 0)} ${litp(Math.round(v.z * 100) / 100 + 0)})`;
export const v3n = (v) => `(Geom.V3.v ${litp(Math.round(v.x * 1e6) / 1e6 + 0)} ${litp(Math.round(v.y * 1e6) / 1e6 + 0)} ${litp(Math.round(v.z * 1e6) / 1e6 + 0)})`;
const AXES = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const AXIS_CODE = { X: 'Geom.V3.ex', Y: 'Geom.V3.ey', Z: 'Geom.V3.ez' };

// Échelle (ch. 6, Scale) : homothétie ou affinité par axe de la pièce courante, autour de
// l'origine ou du centre de sa boîte englobante (Shape.scale ~about).
export function scale(d) {
  const part = d.ctx.part();
  if (!part) { d.ctx.notify('Pas de pièce à mettre à l’échelle.', true); return; }
  part.geometry.computeBoundingBox();
  const c = part.geometry.boundingBox.getCenter(new THREE.Vector3());
  const P = { k: 2, kx: 2, ky: 1, kz: 1, axes: false, about: 'center' };
  const f = () => (P.axes ? [P.kx, P.ky, P.kz] : [P.k, P.k, P.k]);
  const at = () => (P.about === 'center' ? c : new THREE.Vector3());
  const preview = () => {
    const o = new THREE.Mesh(part.geometry.clone()), p = at();
    o.geometry.translate(-p.x, -p.y, -p.z); o.geometry.scale(...f()); o.geometry.translate(p.x, p.y, p.z);
    d.setPreview(o, 0x3d8bff);
  };
  const uni = row('Facteur', num(P.k, (v) => { P.k = v; preview(); }));
  const per = row('Facteurs x y z', ...['kx', 'ky', 'kz'].map((k) => num(P[k], (v) => { P[k] = v; preview(); })));
  per.hidden = true;
  d.open('ÉCHELLE', [
    row('Point', choice({ center: 'Centre de la pièce', origin: 'Origine' }, P.about, (v) => { P.about = v; preview(); })),
    row('Type', choice({ uni: 'Uniforme', axes: 'Par axe' }, 'uni', (v) => { P.axes = v === 'axes'; uni.hidden = P.axes; per.hidden = !P.axes; preview(); })),
    uni, per,
  ], {
    key: 'scale',
    ok: () => {
      const k = f();
      if (k.some((x) => !(x > 0)) || k.every((x) => x === 1)) return false;
      const n = d.ctx.nextIndex(), name = `echelle${n}`, p = at();
      const about = P.about === 'center' ? `~about:${v3(p)} ` : '';
      d.ctx.insertResult(name, (x) => `Shape.(${x} |> scale ${about}${v3n({ x: k[0], y: k[1], z: k[2] })})`);
    },
  });
  preview();
}

// ---------- Chapitre 6 (Solid Editing) ----------

// Combiner : le résultat courant (cible) et un autre corps du document (outil).
export function combine(d, journal) {
  const fs = journal?.features ?? [];
  if (fs.length < 2) { d.ctx.notify('Il faut au moins deux corps à combiner.', true); return; }
  const P = { tool: fs[0].name, op: 'join' };
  const names = Object.fromEntries(fs.slice(0, -1).map((f) => [f.name, f.name]));
  d.open('COMBINER', [
    row('Corps cible', el('span', { className: 'hint', textContent: 'résultat courant' })),
    row('Corps outil', choice(names, P.tool, (v) => { P.tool = v; })),
    row('Opération', choice(OPS, P.op, (v) => { P.op = v; })),
  ], {
    key: 'combine',
    ok: () => { const n = d.ctx.nextIndex(), name = `combinaison${n}`; d.ctx.insertResult(name, (x) => `Shape.(${x} ${{ join: '+', cut: '-', intersect: '*' }[P.op]} ${P.tool})`); },
  });
}

// Déplacer / copier (ch. 6, Move/Copy) : rotation autour d'un axe d'origine puis translation
// du résultat courant ; « Copie » garde l'original et y joint la copie déplacée.
export function move(d) {
  const part = d.ctx.part();
  if (!part) { d.ctx.notify('Pas de pièce à déplacer.', true); return; }
  const P = { dx: 0, dy: 0, dz: 0, axis: 'Z', deg: 0, copy: false }, C = dims(P, () => preview());
  const preview = () => {
    const o = new THREE.Mesh(part.geometry.clone());
    o.applyMatrix4(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...AXES[P.axis]), (P.deg * Math.PI) / 180));
    o.applyMatrix4(new THREE.Matrix4().makeTranslation(P.dx, P.dy, P.dz));
    d.setPreview(o, 0x3d8bff);
  };
  const n3 = (k) => C.input(k);
  d.open('DÉPLACER', [
    row('Translation x', n3('dx'), el('span', { className: 'unit', textContent: 'mm' })),
    row('Translation y', n3('dy'), el('span', { className: 'unit', textContent: 'mm' })),
    row('Translation z', n3('dz'), el('span', { className: 'unit', textContent: 'mm' })),
    row('Axe de rotation', choice({ X: 'X', Y: 'Y', Z: 'Z' }, P.axis, (v) => { P.axis = v; preview(); })),
    row('Angle', n3('deg'), el('span', { className: 'unit', textContent: '°' })),
    row('Copie', Object.assign(el('input', { type: 'checkbox', id: 'move-copy' }), { onchange: (e) => { P.copy = e.target.checked; } })),
  ], {
    key: 'move',
    ok: () => {
      const n = d.ctx.nextIndex(), name = `${P.copy ? 'copie' : 'deplacement'}${n}`;
      const rot = P.deg || C.any('deg') ? ` |> rotate ~axis:${AXIS_CODE[P.axis]} ~deg:${C.code('deg')}` : '';
      const tr = P.dx || P.dy || P.dz || C.any('dx', 'dy', 'dz') ? ` |> translate (Geom.V3.v ${C.code('dx')} ${C.code('dy')} ${C.code('dz')})` : '';
      if (!rot && !tr) return false;
      d.ctx.insertResult(name, (x) => (P.copy ? `Shape.(${x} + (${x}${rot}${tr}))` : `Shape.(${x}${rot}${tr})`));
    },
  });
  preview();
}

// Pousser / tirer (Press Pull, ch. 6) et Extrusion d'une face (ch. 3) : la face cliquée est
// extrudée le long de sa normale ; distance > 0 : vers l'extérieur, < 0 : dans la matière.
// Pousser/tirer en déduit l'opération (Joindre ou Couper) ; l'Extrusion la laisse choisir,
// et passe d'elle-même à Couper quand on tire la flèche dans la matière.
export function pressPull(d, face, loops, extrude = false, fs = null) {
  if (!loops.length) { d.ctx.notify('Face sans contour lisible.', true); return; }
  const P = { dist: 10, op: 'join' };
  if (!extrude) P.dist = 5;
  const op = () => (extrude ? P.op : P.dist > 0 ? 'join' : 'cut');
  const shape = () => { const s = new THREE.Shape(loops[0].map((p) => new THREE.Vector2(p.x, p.y))); for (const h of loops.slice(1)) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, p.y)))); return s; };
  const preview = () => {
    const h = Math.abs(P.dist) || 0.01, g = new THREE.ExtrudeGeometry(shape(), { depth: h, bevelEnabled: false });
    if (P.dist < 0) g.translate(0, 0, -h);
    const m = new THREE.Mesh(g), f = face.frame; m.matrixAutoUpdate = false; m.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin);
    d.setPreview(m, { join: 0x2ecc71, cut: 0xe74c3c, intersect: 0x3d8bff, new: 0xe67e22 }[op()]);
  };
  const distIn = dimInput(P.dist, (v, x) => { P.dist = v; P.expr = x; preview(); d.gizmo?.set(v); });
  const opSel = choice(BODY_OPS, P.op, (v) => {
    P.op = v;
    if (v === 'cut' && P.dist > 0) { P.dist = -P.dist; P.expr = null; distIn.value = String(P.dist); d.gizmo?.set(P.dist); }
    preview();
  });
  d.open(extrude ? 'EXTRUSION' : 'POUSSER / TIRER', [
    row(extrude ? 'Profil' : 'Face', el('span', { className: 'hint', textContent: `face de ${fmt(Math.round(face.area * 100) / 100)} mm², ${loops.length - 1} trou(s)` })),
    row('Distance', distIn, el('span', { className: 'unit', textContent: 'mm' })),
    ...(extrude ? [row('Opération', opSel)] : []),
    el('div', { className: 'hint', textContent: extrude ? 'Positive : vers l’extérieur de la face ; négative : dans la matière. Tirez aussi la flèche dans la vue.' : 'Positive : tirer (ajouter de la matière) ; négative : pousser (en retirer).' }),
  ], {
    key: extrude ? 'extrude' : 'presspull',
    ok: () => {
      if (!P.dist) return false;
      const n = d.ctx.nextIndex(), name = extrude ? `${op() === 'cut' ? 'poche' : 'extrusion'}${n}` : `poussee${n}`, h = Math.abs(P.dist), e = P.op === 'new' ? 0 : 0.01, R = faceRepere(face, fs); // Face.frame : suit la face
      const poly = (l) => `Profile.polygon [ ${l.map(R.to).map((p) => `Geom.V2.v ${litp(Math.round(p.x * 1e4) / 1e4 + 0)} ${litp(Math.round(p.y * 1e4) / 1e4 + 0)}`).join('; ')} ]`;
      const prof = loops.slice(1).reduce((acc, l) => `Profile.difference (${acc}) (${poly(l)})`, poly(loops[0]));
      const z = P.dist > 0 ? -e : -h; // recouvre la face de 0,01 mm (pas de faces confondues) ; un nouveau corps se pose dessus
      // Distance en expression de paramètres : gardée telle quelle.
      const H = P.expr ? `    let h = ${P.dist < 0 ? `-. (${P.expr})` : P.expr} in\n` : '', hc = P.expr ? (e ? `(h +. ${lit(e)})` : 'h') : lit(h + e), zc = P.expr && P.dist < 0 ? '(-. h)' : litp(z);
      const code = `  let%feat ${name} =\n    let repere = ${R.code} in\n${H}    Shape.(extrude ~h:${hc} (${prof}) |> translate (Geom.V3.v 0. 0. ${zc}) |> place repere)\n  in\n`;
      d.ctx.insert(code, name, op(), n);
    },
  });
  preview();
  // Flèche de distance au centre de la face, à tirer dans la vue.
  if (extrude && d.ctx.viewport) {
    const l = loops[0], c = l.reduce((a, p) => ({ x: a.x + p.x / l.length, y: a.y + p.y / l.length }), { x: 0, y: 0 }), f = face.frame;
    d.gizmo = distanceHandle(d.ctx.viewport, { origin: f.origin.clone().addScaledVector(f.x, c.x).addScaledVector(f.y, c.y), dir: f.z, value: P.dist, onChange: (v) => {
      P.dist = Math.round(v * 100) / 100; P.expr = null; distIn.value = String(P.dist);
      if (P.dist < 0 && P.op === 'join') { P.op = 'cut'; opSel.value = 'cut'; } else if (P.dist > 0 && P.op === 'cut') { P.op = 'join'; opSel.value = 'join'; }
      preview();
    } });
    window.camlcadGizmo = d.gizmo; // inspection (tests)
  }
}

// Diviser le corps (ch. 6, Split Body) par un plan (origine ou construction) : garder le dessus,
// le dessous, ou les deux écartés le long de la normale (pour imprimer une pièce en deux).
export function split(d, planes) {
  const keys = Object.keys(planes);
  const P = { plane: keys[0], keep: 'both', gap: 5 }, C = dims(P);
  d.open('DIVISER LE CORPS', [
    row('Plan', choice(Object.fromEntries(keys.map((k) => [k, planes[k].label ?? `Plan ${k}`])), P.plane, (v) => { P.plane = v; })),
    row('Garder', choice({ both: 'Les deux, séparées', above: 'Le dessus', below: 'Le dessous' }, P.keep, (v) => { P.keep = v; })),
    row('Écart', C.input('gap', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
  ], {
    key: 'split',
    ok: () => {
      // Plan qui ne traverse pas la pièce : le côté vide donnerait une feuille plate, sans volume.
      const m = d.ctx.mesh?.(), F = planes[P.plane].frame;
      if (m?.vertices.length && F) {
        let lo = Infinity, hi = -Infinity; const V = m.vertices;
        for (let i = 0; i < V.length; i += 3) { const s = (V[i] - F.origin.x) * F.z.x + (V[i + 1] - F.origin.y) * F.z.y + (V[i + 2] - F.origin.z) * F.z.z; lo = Math.min(lo, s); hi = Math.max(hi, s); }
        const empty = hi < 1e-3 ? 'dessus' : lo > -1e-3 ? 'dessous' : null;
        if (empty && (P.keep === 'both' || (P.keep === 'above') === (empty === 'dessus'))) { d.ctx.notify(`Ce plan ne coupe pas la pièce : il n’y a rien ${empty === 'dessus' ? 'au-dessus' : 'au-dessous'}. Choisissez un plan qui la traverse (un plan décalé, par exemple).`, true); return false; }
      }
      const n = d.ctx.nextIndex(), name = `division${n}`, pc = planes[P.plane].code;
      d.ctx.insertResult(name, (x) => {
        const head = `\n    let p = ${pc} in\n    let demi z = Shape.(cube ~center:true (Geom.V3.v 4000. 4000. 2000.) |> translate (Geom.V3.v 0. 0. z) |> place p) in\n    `;
        if (P.keep === 'above') return `${head}Shape.(${x} * demi 1000.)\n `;
        if (P.keep === 'below') return `${head}Shape.(${x} * demi (-1000.))\n `;
        return `${head}Shape.(((${x} * demi 1000.) |> translate (Geom.V3.scale ${C.code('gap')} (Geom.Plane.normal p))) + (${x} * demi (-1000.)))\n `;
      });
    },
  });
}

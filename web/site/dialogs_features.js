// Dialogues des features du chapitre 4 du Black Book (Advanced 3D Modeling) : perçage sur
// une face, réseaux rectangulaire et circulaire, symétrie. Chacun écrit une feature dans le
// code (insert du contexte des dialogues) et la combine au résultat (Joindre, Couper…).
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { num, choice, row, OPS } from './dialogs.js';
import { distanceHandle } from './gizmo.js'; import { faceRepere } from './planes.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
const v3 = (v) => `(Geom.V3.v ${litp(Math.round(v.x * 100) / 100 + 0)} ${litp(Math.round(v.y * 100) / 100 + 0)} ${litp(Math.round(v.z * 100) / 100 + 0)})`;
const v3n = (v) => `(Geom.V3.v ${litp(Math.round(v.x * 1e6) / 1e6 + 0)} ${litp(Math.round(v.y * 1e6) / 1e6 + 0)} ${litp(Math.round(v.z * 1e6) / 1e6 + 0)})`;
const AXES = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
// Filetages métriques ISO, pas gros (Cad_parts.Thread.pitch).
export const METRIC = { M2: [2, 0.4], M2_5: [2.5, 0.45], M3: [3, 0.5], M4: [4, 0.7], M5: [5, 0.8], M6: [6, 1], M8: [8, 1.25], M10: [10, 1.5], M12: [12, 1.75] };
const METRIC_LABELS = Object.fromEntries(Object.keys(METRIC).map((k) => [k, k.replace('_', '.')]));
const AXIS_CODE = { X: 'Geom.V3.ex', Y: 'Geom.V3.ey', Z: 'Geom.V3.ez' };

// Perçage au point `p` d'une face plane de repère `frame` (z = normale sortante).
// through : profondeur pour « traversant » (diagonale de la pièce). fs : face de la pièce
// (faceSketch) : le perçage est posé dans « Face.frame feature k » et suit la face.
export function hole(d, p, frame, through, fs = {}) {
  const P = { type: 'simple', dia: 5, depth: 10, thru: true, cbDia: 9, cbDepth: 3, csDia: 10, size: 'M5' };
  const depth = () => (P.thru ? through : P.depth);
  const preview = () => {
    const g = new THREE.Group(), h = depth();
    const cyl = (r, hh) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hh, 32)); c.rotation.x = Math.PI / 2; c.position.z = -hh / 2; g.add(c); };
    cyl(P.dia / 2, h);
    if (P.type === 'cb') cyl(P.cbDia / 2, P.cbDepth);
    if (P.type === 'cs') { const hc = (P.csDia - P.dia) / 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(P.csDia / 2, P.dia / 2, hc, 32)); c.rotation.x = Math.PI / 2; c.position.z = -hc / 2; g.add(c); }
    g.matrixAutoUpdate = false; g.matrix.makeBasis(frame.x, frame.y, frame.z).setPosition(p);
    d.setPreview(g, 0xe74c3c);
  };
  const extra = el('div');
  const showExtra = () => {
    extra.replaceChildren(...(P.type === 'tap' ? [row('Taraudage', choice(METRIC_LABELS, P.size, (v) => { P.size = v; P.dia = METRIC[v][0]; preview(); }))] : P.type === 'cb' ? [row('Ø lamage', num(P.cbDia, (v) => { P.cbDia = v; preview(); }, { min: 0 })), row('Prof. lamage', num(P.cbDepth, (v) => { P.cbDepth = v; preview(); }, { min: 0 }))]
      : P.type === 'cs' ? [row('Ø fraisure (90°)', num(P.csDia, (v) => { P.csDia = v; preview(); }, { min: 0 }))] : []));
  };
  const depthIn = num(P.depth, (v) => { P.depth = v; preview(); }, { min: 0 });
  depthIn.disabled = P.thru;
  const thru = el('input', { type: 'checkbox', checked: P.thru });
  thru.onchange = () => { P.thru = thru.checked; depthIn.disabled = P.thru; preview(); };
  d.open('PERÇAGE', [
    row('Position', el('span', { className: 'hint', textContent: `(${[p.x, p.y, p.z].map((c) => Math.round(c * 100) / 100).join(', ')})` })),
    row('Type', choice({ simple: 'Simple', cb: 'Lamage', cs: 'Fraisure', tap: 'Taraudé (filetage)' }, P.type, (v) => { P.type = v; if (v === 'tap') P.dia = METRIC[P.size][0]; showExtra(); preview(); })),
    row('Diamètre', num(P.dia, (v) => { P.dia = v; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Traversant', thru), row('Profondeur', depthIn, el('span', { className: 'unit', textContent: 'mm' })),
    extra,
  ], {
    key: 'hole',
    ok: () => {
      if (!(P.dia > 0 && depth() > 0)) return false;
      const F = fs.ref && fs.frame; // traversant sur une face qui suit : assez long pour que la pièce grandisse (sauf taraudage, coûteux)
      const n = d.ctx.nextIndex(), name = `percage${n}`, h = F && P.thru && P.type !== 'tap' ? Math.max(depth(), 1000) : depth(), e = 0.01; // dépasse un peu de la face
      const cyl = (r, hh) => `cylinder ~r:${lit(r)} ~h:${lit(hh + e)} () |> translate (Geom.V3.v 0. 0. ${litp(-hh)})`;
      let tool = cyl(P.dia / 2, h);
      if (P.type === 'tap') { const [dm, pas] = METRIC[P.size]; tool = `Cad_parts.Thread.tap ~d:${lit(dm)} ~pitch:${lit(pas)} ~h:${lit(h)} () |> translate (Geom.V3.v 0. 0. ${litp(-h)})`; }
      if (P.type === 'cb') tool = `(${tool}) + (${cyl(P.cbDia / 2, P.cbDepth)})`;
      if (P.type === 'cs') { const hc = (P.csDia - P.dia) / 2; tool = `(${tool}) + (extrude ~h:${lit(hc + e)} ~scale_top:${lit((P.csDia / 2 + e) / (P.dia / 2))} (Profile.circle ~r:${lit(P.dia / 2)}) |> translate (Geom.V3.v 0. 0. ${litp(-hc)}))`; }
      const o = F && p.clone().sub(F.origin), at = F ? ` |> translate ${v3({ x: o.dot(F.x), y: o.dot(F.y), z: 0 })}` : '';
      const code = `  let%feat ${name} =\n    let repere = ${F ? fs.code : `Geom.Frame.make ~origin:${v3(p)} ~x:${v3n(frame.x)} ~z:${v3n(frame.z)}`} in\n    Shape.((${tool})${at} |> place repere)\n  in\n`;
      d.ctx.insert(code, name, 'cut', n);
    },
  });
  showExtra(); preview();
}

// Réseau (rectangulaire ou circulaire) de la feature `f` ; `geo` : son maillage (aperçu).
export function pattern(d, f, geo, cut = false) {
  const P = { type: 'rect', dir1: 'X', n1: 3, s1: 10, dir2: 'Y', n2: 1, s2: 10, axis: 'Z', n: 6, angle: 360, sym: false, op: cut || /^(poche|percage)/.test(f.name) ? 'cut' : 'join' };
  const copies = () => {
    const out = [];
    if (P.type === 'rect') {
      for (let i = 0; i < P.n1; i++) for (let j = 0; j < P.n2; j++) {
        const c1 = P.sym ? (P.n1 - 1) / 2 : 0, c2 = P.sym ? (P.n2 - 1) / 2 : 0;
        const t = new THREE.Vector3(...AXES[P.dir1]).multiplyScalar((i - c1) * P.s1).addScaledVector(new THREE.Vector3(...AXES[P.dir2]), (j - c2) * P.s2);
        out.push(new THREE.Matrix4().makeTranslation(t.x, t.y, t.z));
      }
    } else for (let i = 0; i < P.n; i++) out.push(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...AXES[P.axis]), (((i - c0()) * stepDeg()) * Math.PI) / 180));
    return out;
  };
  // Symétrique (angle < 360°) : copies réparties de part et d'autre de l'original.
  const c0 = () => (P.sym && P.angle < 360 ? (P.n - 1) / 2 : 0);
  const stepDeg = () => (P.angle >= 360 ? 360 / P.n : P.angle / Math.max(1, P.n - 1));
  const preview = () => {
    const g = new THREE.Group();
    if (geo) for (const m of copies()) { const o = new THREE.Mesh(geo.clone()); o.applyMatrix4(m); g.add(o); }
    d.setPreview(g, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const body = el('div');
  const rows = () => body.replaceChildren(...(P.type === 'rect' ? [
    row('Direction 1', choice({ X: 'X', Y: 'Y', Z: 'Z' }, P.dir1, (v) => { P.dir1 = v; preview(); })),
    row('Nombre 1', num(P.n1, (v) => { P.n1 = Math.max(1, Math.round(v)); preview(); }, { step: 1, min: 1 })),
    row('Pas 1', num(P.s1, (v) => { P.s1 = v; preview(); }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Direction 2', choice({ X: 'X', Y: 'Y', Z: 'Z' }, P.dir2, (v) => { P.dir2 = v; preview(); })),
    row('Nombre 2', num(P.n2, (v) => { P.n2 = Math.max(1, Math.round(v)); preview(); }, { step: 1, min: 1 })),
    row('Pas 2', num(P.s2, (v) => { P.s2 = v; preview(); }), el('span', { className: 'unit', textContent: 'mm' })),
    // Symétrique (ch. 4, Pattern : Direction Type « Symmetric ») : copies centrées sur l'original.
    row('Symétrique', Object.assign(el('input', { type: 'checkbox', id: 'pattern-sym', checked: P.sym }), { onchange: (e) => { P.sym = e.target.checked; preview(); } })),
  ] : [
    row('Axe (origine)', choice({ X: 'X', Y: 'Y', Z: 'Z' }, P.axis, (v) => { P.axis = v; preview(); })),
    row('Nombre', num(P.n, (v) => { P.n = Math.max(1, Math.round(v)); preview(); }, { step: 1, min: 1 })),
    row('Angle total', num(P.angle, (v) => { P.angle = v; preview(); }), el('span', { className: 'unit', textContent: '°' })),
    row('Symétrique', Object.assign(el('input', { type: 'checkbox', id: 'pattern-csym', checked: P.sym }), { onchange: (e) => { P.sym = e.target.checked; preview(); } })),
  ]));
  d.open(`RÉSEAU · ${f.name}`, [
    row('Type', choice({ rect: 'Rectangulaire', circ: 'Circulaire' }, P.type, (v) => { P.type = v; rows(); preview(); })),
    body,
    row('Opération', choice(OPS, P.op, (v) => { P.op = v; preview(); })),
  ], {
    key: 'pattern',
    ok: () => {
      const n = d.ctx.nextIndex(), name = `reseau${n}`, V = (k) => AXES[k];
      let expr;
      if (P.type === 'rect') {
        const [a, b] = [V(P.dir1).map((c) => c * P.s1), V(P.dir2).map((c) => c * P.s2)];
        const ix = (v, n) => (P.sym && n > 1 ? `(float ${v} -. ${lit((n - 1) / 2)})` : `float ${v}`);
        const comp = (k) => [a[k] ? `${ix('i', P.n1)} *. ${litp(a[k])}` : '', b[k] ? `${ix('j', P.n2)} *. ${litp(b[k])}` : ''].filter(Boolean).join(' +. ') || '0.';
        expr = `union (List.concat (List.init ${P.n1} (fun i -> List.init ${P.n2} (fun j ->\n      ${f.name} |> translate (Geom.V3.v (${comp(0)}) (${comp(1)}) (${comp(2)}))))))`;
      } else expr = `union (List.init ${P.n} (fun i -> ${f.name} |> rotate ~axis:${AXIS_CODE[P.axis]} ~deg:(${c0() ? `(float i -. ${lit(c0())})` : 'float i'} *. ${lit(stepDeg())})))`;
      d.ctx.insert(`  let%feat ${name} =\n    Shape.(${expr})\n  in\n`, name, P.op, n);
    },
  });
  rows(); preview();
}

// Symétrie de la feature `f` par rapport à un plan d'origine.
export function mirror(d, f, geo, cut = false) {
  const P = { plane: 'YZ', op: cut ? 'cut' : 'join' };
  const N = { XY: 'Z', XZ: 'Y', YZ: 'X' };
  const preview = () => {
    const g = new THREE.Group();
    if (geo) { const s = new THREE.Vector3(1, 1, 1).setComponent('XYZ'.indexOf(N[P.plane]), -1); const o = new THREE.Mesh(geo.clone()); o.scale.copy(s); g.add(o); }
    d.setPreview(g, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  d.open(`SYMÉTRIE · ${f.name}`, [
    row('Plan', choice({ XY: 'Plan XY', XZ: 'Plan XZ', YZ: 'Plan YZ' }, P.plane, (v) => { P.plane = v; preview(); })),
    row('Opération', choice(OPS, P.op, (v) => { P.op = v; preview(); })),
  ], {
    key: 'mirror',
    ok: () => {
      const n = d.ctx.nextIndex(), name = `symetrie${n}`;
      d.ctx.insert(`  let%feat ${name} = Shape.(mirror ~normal:${AXIS_CODE[N[P.plane]]} ${f.name}) in\n`, name, P.op, n);
    },
  });
  preview();
}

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
  const P = { dx: 0, dy: 0, dz: 0, axis: 'Z', deg: 0, copy: false };
  const preview = () => {
    const o = new THREE.Mesh(part.geometry.clone());
    o.applyMatrix4(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(...AXES[P.axis]), (P.deg * Math.PI) / 180));
    o.applyMatrix4(new THREE.Matrix4().makeTranslation(P.dx, P.dy, P.dz));
    d.setPreview(o, 0x3d8bff);
  };
  const n3 = (k) => num(P[k], (v) => { P[k] = v; preview(); });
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
      const rot = P.deg ? ` |> rotate ~axis:${AXIS_CODE[P.axis]} ~deg:${litp(P.deg)}` : '';
      const tr = P.dx || P.dy || P.dz ? ` |> translate ${v3({ x: P.dx, y: P.dy, z: P.dz })}` : '';
      if (!rot && !tr) return false;
      d.ctx.insertResult(name, (x) => (P.copy ? `Shape.(${x} + (${x}${rot}${tr}))` : `Shape.(${x}${rot}${tr})`));
    },
  });
  preview();
}

// Tige filetée (vis) ISO : taille, longueur, position, opération (Black Book ch. 4, Thread).
export function threadRod(d) {
  const P = { size: 'M6', h: 20, pos: { x: 0, y: 0, z: 0 }, op: 'join' };
  const empty = d.ctx.isEmpty();
  const preview = () => {
    const [dm] = METRIC[P.size], c = new THREE.Mesh(new THREE.CylinderGeometry(dm / 2, dm / 2, P.h, 24));
    c.rotation.x = Math.PI / 2; c.position.set(P.pos.x, P.pos.y, P.pos.z + P.h / 2);
    d.setPreview(c, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const xyz = el('span', { className: 'xyz' }, ...['x', 'y', 'z'].map((k) => num(P.pos[k], (v) => { P.pos[k] = v; preview(); })));
  d.open('TIGE FILETÉE', [
    row('Taille', choice(METRIC_LABELS, P.size, (v) => { P.size = v; preview(); })),
    row('Longueur', num(P.h, (v) => { P.h = v; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Position', xyz),
    row('Opération', empty ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(OPS, P.op, (v) => { P.op = v; preview(); })),
  ], {
    key: 'thread',
    ok: () => {
      if (!(P.h > 0)) return false;
      const [dm, pas] = METRIC[P.size], n = d.ctx.nextIndex(), name = `filetage${n}`;
      const at = P.pos.x || P.pos.y || P.pos.z ? ` |> translate ${v3(P.pos)}` : '';
      d.ctx.insert(`  let%feat ${name} = Shape.(Cad_parts.Thread.rod ~d:${lit(dm)} ~pitch:${lit(pas)} ~h:${lit(P.h)} ()${at}) in\n`, name, P.op, n);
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
    d.setPreview(m, { join: 0x2ecc71, cut: 0xe74c3c, intersect: 0x3d8bff }[op()]);
  };
  const distIn = num(P.dist, (v) => { P.dist = v; preview(); d.gizmo?.set(v); });
  const opSel = choice(OPS, P.op, (v) => {
    P.op = v;
    if (v === 'cut' && P.dist > 0) { P.dist = -P.dist; distIn.value = String(P.dist); d.gizmo?.set(P.dist); }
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
      const n = d.ctx.nextIndex(), name = extrude ? `${op() === 'cut' ? 'poche' : 'extrusion'}${n}` : `poussee${n}`, h = Math.abs(P.dist), e = 0.01, R = faceRepere(face, fs); // Face.frame : suit la face
      const poly = (l) => `Profile.polygon [ ${l.map(R.to).map((p) => `Geom.V2.v ${litp(Math.round(p.x * 1e4) / 1e4 + 0)} ${litp(Math.round(p.y * 1e4) / 1e4 + 0)}`).join('; ')} ]`;
      const prof = loops.slice(1).reduce((acc, l) => `Profile.difference (${acc}) (${poly(l)})`, poly(loops[0]));
      const z = P.dist > 0 ? -e : -h; // recouvre la face de 0,01 mm (pas de faces confondues)
      const code = `  let%feat ${name} =\n    let repere = ${R.code} in\n    Shape.(extrude ~h:${lit(h + e)} (${prof}) |> translate (Geom.V3.v 0. 0. ${litp(z)}) |> place repere)\n  in\n`;
      d.ctx.insert(code, name, op(), n);
    },
  });
  preview();
  // Flèche de distance au centre de la face, à tirer dans la vue.
  if (extrude && d.ctx.viewport) {
    const l = loops[0], c = l.reduce((a, p) => ({ x: a.x + p.x / l.length, y: a.y + p.y / l.length }), { x: 0, y: 0 }), f = face.frame;
    d.gizmo = distanceHandle(d.ctx.viewport, { origin: f.origin.clone().addScaledVector(f.x, c.x).addScaledVector(f.y, c.y), dir: f.z, value: P.dist, onChange: (v) => {
      P.dist = Math.round(v * 100) / 100; distIn.value = String(P.dist);
      if (P.dist < 0 && P.op === 'join') { P.op = 'cut'; opSel.value = 'cut'; } else if (P.dist > 0 && P.op === 'cut') { P.op = 'join'; opSel.value = 'join'; }
      preview();
    } });
    window.camlcadGizmo = d.gizmo; // inspection (tests)
  }
}

// ---------- Congé et chanfrein d'arête (ch. 6, Fillet / Chamfer) ----------
// Arête droite commune à deux faces planes cliquées (fa, fb : planarFace ; la, lb : leurs
// contours faceLoops). Outil : coin entre les deux faces, moins le disque tangent (congé) ou
// triangle (chanfrein) ; arête vive (convexe) : Couper ; arête rentrante : Joindre.
export function sharedEdge(fa, la, fb) {
  const w = (f, p) => f.frame.origin.clone().addScaledVector(f.frame.x, p.x).addScaledVector(f.frame.y, p.y);
  const onB = (q) => Math.abs(q.clone().sub(fb.frame.origin).dot(fb.frame.z)) < 1e-3;
  const pts = la.flat().map((p) => w(fa, p)).filter(onB);
  if (pts.length < 2) return null;
  let best = [pts[0], pts[1]], len = 0;
  for (const p of pts) for (const q of pts) if (p.distanceTo(q) > len) { len = p.distanceTo(q); best = [p, q]; }
  if (len < 1e-6) return null;
  const e = best[1].clone().sub(best[0]).normalize();
  // Direction dans chaque face, perpendiculaire à l'arête, vers l'intérieur de la face.
  const inward = (f, loops) => {
    let d = e.clone().cross(f.frame.z).normalize();
    const c = loops[0].reduce((s, p) => s.add(w(f, p)), new THREE.Vector3()).multiplyScalar(1 / loops[0].length);
    if (c.sub(best[0]).dot(d) < 0) d.negate();
    return d;
  };
  return { p0: best[0], len, e, inward };
}

export function edgeFinish(d, kind, fa, la, fb, lb, mesh) {
  const edge = sharedEdge(fa, la, fb);
  if (!edge) { d.ctx.notify('Ces deux faces n’ont pas d’arête droite commune.', true); return; }
  const d1 = edge.inward(fa, la), d2 = edge.inward(fb, lb);
  let e = edge.e.clone(), p0 = edge.p0.clone();
  const y = e.clone().cross(d1);
  if (y.dot(d2) < 0) { e.negate(); p0 = p0.addScaledVector(edge.e, edge.len); } // d2 du côté y > 0
  const theta = Math.acos(Math.max(-1, Math.min(1, d1.dot(d2)))), convex = d2.dot(fa.frame.z) < 0, P = { r: 2 }, fillet = kind === 'fillet';
  // Largeur de chaque face depuis l'arête : un congé plus grand mangerait toute la face (pièce vide, sans message).
  const width = (f, l, dir) => Math.max(...l.flat().map((q) => f.frame.origin.clone().addScaledVector(f.frame.x, q.x).addScaledVector(f.frame.y, q.y).sub(p0).dot(dir))), wmax = Math.min(width(fa, la, d1), width(fb, lb, d2));
  d.open(fillet ? 'CONGÉ D’ARÊTE' : 'CHANFREIN', [
    row('Arête', el('span', { className: 'hint', textContent: `${fmt(Math.round(edge.len * 100) / 100)} mm, ${fmt(Math.round((theta * 180) / Math.PI))}°, ${convex ? 'vive' : 'rentrante'}` })),
    row(fillet ? 'Rayon' : 'Distance', num(P.r, (v) => { P.r = v; }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
  ], {
    key: kind,
    ok: () => {
      if (!(P.r > 0) || theta < 1e-3 || theta > Math.PI - 1e-3) return false;
      const n = d.ctx.nextIndex(), name = `${fillet ? 'conge' : 'chanfrein'}${n}`, eps = 0.01;
      const t = fillet ? P.r / Math.tan(theta / 2) : P.r, rmax = fillet ? wmax * Math.tan(theta / 2) : wmax;
      if (t > wmax + 1e-6) { d.ctx.notify(`${fillet ? 'Rayon' : 'Distance'} trop grand : au plus ${fmt(Math.round(rmax * 100) / 100)} mm sur cette arête.`, true); return false; }
      const v2 = (x, y) => `Geom.V2.v ${litp(Math.round(x * 1e4) / 1e4 + 0)} ${litp(Math.round(y * 1e4) / 1e4 + 0)}`;
      // Coin et côtés un peu poussés hors de la matière (pas de faces confondues avec la pièce).
      const B = [t * Math.cos(theta) - eps * Math.sin(theta), t * Math.sin(theta) + eps * Math.cos(theta)];
      const O = [-2 * eps * Math.cos(theta / 2), -2 * eps * Math.sin(theta / 2)];
      const prof = fillet
        ? `Profile.difference (Profile.polygon [ ${v2(...O)}; ${v2(t, -eps)}; ${v2(t, P.r)}; ${v2(...B)} ]) (Profile.translate (${v2(t, P.r)}) (Profile.circle ~r:${lit(P.r)}))`
        : `Profile.polygon [ ${v2(...O)}; ${v2(t, -eps)}; ${v2(...B)} ]`;
      // Arête vive : l'outil est prolongé jusqu'au bout de la pièce le long de l'arête (il
      // traverse un congé voisin au lieu de s'arrêter à la face raccourcie).
      let z0 = -eps, h = edge.len + 2 * eps;
      if (convex && mesh) {
        const V = mesh.vertices; let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < V.length; i += 3) { const s = (V[i] - p0.x) * e.x + (V[i + 1] - p0.y) * e.y + (V[i + 2] - p0.z) * e.z; lo = Math.min(lo, s); hi = Math.max(hi, s); }
        z0 = Math.min(z0, lo - 1); h = Math.max(edge.len, hi) + 1 - z0;
      }
      const code = `  let%feat ${name} =\n    let repere = Geom.Frame.make ~origin:${v3(p0)} ~x:${v3n(d1)} ~z:${v3n(e)} in\n    Shape.(extrude ~h:${lit(Math.round(h * 100) / 100)} (${prof}) |> translate (Geom.V3.v 0. 0. ${litp(Math.round(z0 * 100) / 100)}) |> place repere)\n  in\n`;
      d.ctx.insert(code, name, convex ? 'cut' : 'join', n);
    },
  });
}

// Diviser le corps (ch. 6, Split Body) par un plan (origine ou construction) : garder le dessus,
// le dessous, ou les deux écartés le long de la normale (pour imprimer une pièce en deux).
export function split(d, planes) {
  const keys = Object.keys(planes);
  const P = { plane: keys[0], keep: 'both', gap: 5 };
  d.open('DIVISER LE CORPS', [
    row('Plan', choice(Object.fromEntries(keys.map((k) => [k, planes[k].label ?? `Plan ${k}`])), P.plane, (v) => { P.plane = v; })),
    row('Garder', choice({ both: 'Les deux, séparées', above: 'Le dessus', below: 'Le dessous' }, P.keep, (v) => { P.keep = v; })),
    row('Écart', num(P.gap, (v) => { P.gap = v; }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
  ], {
    key: 'split',
    ok: () => {
      const n = d.ctx.nextIndex(), name = `division${n}`, pc = planes[P.plane].code;
      d.ctx.insertResult(name, (x) => {
        const head = `\n    let p = ${pc} in\n    let demi z = Shape.(cube ~center:true (Geom.V3.v 4000. 4000. 2000.) |> translate (Geom.V3.v 0. 0. z) |> place p) in\n    `;
        if (P.keep === 'above') return `${head}Shape.(${x} * demi 1000.)\n `;
        if (P.keep === 'below') return `${head}Shape.(${x} * demi (-1000.))\n `;
        return `${head}Shape.(((${x} * demi 1000.) |> translate (Geom.V3.scale ${lit(P.gap)} (Geom.Plane.normal p))) + (${x} * demi (-1000.)))\n `;
      });
    },
  });
}

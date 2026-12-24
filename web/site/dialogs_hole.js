// Perçage sur une face plane (Black Book ch. 4, Hole) : le clic donne l'endroit, le dialogue la
// position exacte (distances à deux bords de la face, ou centre d'un bord rond) et la forme.
import * as THREE from 'three';
import { el, digits } from './timeline.js';
import { num, choice, row, dimCode } from './dialogs.js';
import { lit, litp, v3, v3n } from './dialogs_features.js';
import { dimInput } from './dim_input.js';
import { METRIC, METRIC_LABELS } from './dialogs_thread.js';
import { holeRefs, atDistances } from './hole_refs.js';

// Perçage au point `p` d'une face plane de repère `frame` (z = normale sortante).
// through : profondeur pour « traversant » (diagonale de la pièce).
// fs : face de la pièce (faceSketch) : le perçage est posé dans « Face.on feature "nom" » et suit la face.
// exact : le point est déjà accroché à un centre, ses distances ne s'arrondissent pas.
// loops : contours de la face (faceLoops), pour placer le trou à des distances de ses bords.
export function hole(d, p, frame, through, loops = [], fs = {}, exact = false) {
  const P = { type: 'simple', dia: 5, depth: 10, thru: true, cbDia: 9, cbDepth: 3, csDia: 10, size: 'M5' }, X = {}; // X : cotes en expression de paramètres
  const depth = () => (P.thru ? through : P.depth), dia = () => (P.type === 'tap' ? METRIC[P.size][0] : P.dia); // taraudage : diamètre de la vis, celui tapé est gardé pour les autres types
  // Position : distances aux deux bords les plus proches du clic (arrondies au demi-millimètre,
  // modifiables), ou centre d'un bord rond ; sans repère utilisable, le point cliqué tel quel.
  const local = { x: p.clone().sub(frame.origin).dot(frame.x), y: p.clone().sub(frame.origin).dot(frame.y) }, refs = holeRefs(loops, local);
  const world = (q) => frame.origin.clone().addScaledVector(frame.x, q.x).addScaledVector(frame.y, q.y);
  const D = refs.edges?.map((e) => (exact ? Math.round(e.d * 100) / 100 : Math.round(e.d * 2) / 2)) ?? [];
  const place = () => { if (refs.center) p = world(refs.center); else if (refs.edges) p = world(atDistances(refs.edges, ...D)); };
  place();
  // Position dans la pièce, modifiable aussi en x, y, z (ramenée dans le plan de la face).
  const r2 = (v) => Math.round(v * 100) / 100, p0 = p.clone(), dists = [];
  const xyz = ['x', 'y', 'z'].map((k) => Object.assign(num(r2(p[k]), (v) => {
    p = p.clone(); p[k] = v; p.addScaledVector(frame.z, -p.clone().sub(p0).dot(frame.z));
    const q = p.clone().sub(frame.origin), u = q.dot(frame.x), w = q.dot(frame.y);
    refs.edges?.forEach((e, i) => { D[i] = r2((u - e.a.x) * e.n.x + (w - e.a.y) * e.n.y); dists[i].value = String(D[i]); });
    preview();
  }), { disabled: Math.abs(frame.z[k]) > 0.999, title: k }));
  const showXyz = () => ['x', 'y', 'z'].forEach((k, i) => { xyz[i].value = String(r2(p[k])); });
  const preview = () => {
    const g = new THREE.Group(), h = depth();
    const cyl = (r, hh) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hh, 32)); c.rotation.x = Math.PI / 2; c.position.z = -hh / 2; g.add(c); };
    cyl(dia() / 2, h);
    if (P.type === 'cb') cyl(P.cbDia / 2, P.cbDepth);
    if (P.type === 'cs') { const hc = (P.csDia - P.dia) / 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(P.csDia / 2, P.dia / 2, hc, 32)); c.rotation.x = Math.PI / 2; c.position.z = -hc / 2; g.add(c); }
    g.matrixAutoUpdate = false; g.matrix.makeBasis(frame.x, frame.y, frame.z).setPosition(p);
    // Bords de référence et leurs distances, tracés en orange (coordonnées locales au trou).
    const at = (q) => { const w = world(q).sub(p); return new THREE.Vector3(w.dot(frame.x), w.dot(frame.y), 0.05); };
    const line = (a, b) => g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xe08a00, depthTest: false })));
    refs.edges?.forEach((e, i) => { line(at(e.a), at(e.b)); line(new THREE.Vector3(0, 0, 0.05), new THREE.Vector3(-e.n.x * D[i], -e.n.y * D[i], 0.05)); });
    d.setPreview(g, 0xe74c3c);
  };
  const extra = el('div');
  const showExtra = () => {
    extra.replaceChildren(...(P.type === 'tap' ? [row('Taraudage', choice(METRIC_LABELS, P.size, (v) => { P.size = v; preview(); }))] : P.type === 'cb' ? [row('Ø lamage', num(P.cbDia, (v) => { P.cbDia = v; preview(); }, { min: 0 })), row('Prof. lamage', num(P.cbDepth, (v) => { P.cbDepth = v; preview(); }, { min: 0 }))]
      : P.type === 'cs' ? [row('Ø fraisure (90°)', num(P.csDia, (v) => { P.csDia = v; preview(); }, { min: 0 }))] : []));
  };
  const depthIn = dimInput(P.depth, (v, x) => { P.depth = v; X.depth = x; preview(); }, { min: 0 });
  depthIn.disabled = P.thru;
  const thru = el('input', { type: 'checkbox', checked: P.thru });
  thru.onchange = () => { P.thru = thru.checked; depthIn.disabled = P.thru; preview(); };
  const diaRow = row('Diamètre', dimInput(P.dia, (v, x) => { P.dia = v; X.dia = x; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' }));
  d.open('PERÇAGE', [
    ...(refs.edges ?? []).map((e, i) => row(`Distance au bord ${i + 1}`, dists[i] = num(D[i], (v) => { D[i] = v; place(); showXyz(); preview(); }), el('span', { className: 'unit', textContent: 'mm' }))),
    row('Position', el('span', { className: 'xyz' }, ...xyz)),
    ...(refs.center ? [row('Repère', el('span', { className: 'hint', textContent: `centre du bord rond Ø${Math.round(refs.center.r * 200) / 100}` }))] : []),
    row('Type', choice({ simple: 'Simple', cb: 'Lamage', cs: 'Fraisure', tap: 'Taraudé (filetage)' }, P.type, (v) => { P.type = v; diaRow.hidden = v === 'tap'; showExtra(); preview(); })),
    diaRow,
    row('Traversant', thru), row('Profondeur', depthIn, el('span', { className: 'unit', textContent: 'mm' })),
    extra,
  ], {
    key: 'hole',
    ok: () => {
      const wide = { cb: ['lamage', P.cbDia], cs: ['fraisure', P.csDia] }[P.type];
      const bad = !(dia() > 0) ? 'le diamètre doit être strictement positif' : !(depth() > 0) ? 'la profondeur doit être strictement positive'
        : wide && !(wide[1] > P.dia) ? `le diamètre ${wide[0] === 'lamage' ? 'du lamage' : 'de la fraisure'} (${digits(wide[1])} mm) doit dépasser celui du trou (${digits(P.dia)} mm)`
          : P.type === 'cb' && !(P.cbDepth > 0) ? 'la profondeur du lamage doit être strictement positive' : null;
      if (bad) { d.ctx.notify(`Perçage : ${bad}.`, true); return false; }
      const F = fs.ref && fs.frame; // traversant sur une face qui suit : assez long pour que la pièce grandisse (sauf taraudage, coûteux)
      const n = d.ctx.nextIndex(), name = `percage${n}`, h = F && P.thru && P.type !== 'tap' ? Math.max(depth(), 1000) : depth(), e = 0.01; // dépasse un peu de la face
      const cyl = (r, hh) => `cylinder ~r:${lit(r)} ~h:${lit(hh + e)} () |> translate (Geom.V3.v 0. 0. ${litp(-hh)})`;
      const hx = !P.thru && X.depth, r = X.dia ? `((${X.dia}) /. 2.)` : lit(P.dia / 2);
      let tool = X.dia || hx ? `cylinder ~r:${r} ~h:${hx ? `((${hx}) +. ${lit(e)})` : lit(h + e)} () |> translate (Geom.V3.v 0. 0. ${hx ? `(-. (${hx}))` : litp(-h)})` : cyl(P.dia / 2, h);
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


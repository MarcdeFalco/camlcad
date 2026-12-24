// Perçage sur une face plane (Black Book ch. 4, Hole) : le clic donne l'endroit, le dialogue la
// position exacte (distances à deux bords de la face, ou centre d'un bord rond) et la forme.
import * as THREE from 'three';
import { el, digits } from './timeline.js';
import { num, choice, row } from './dialogs.js';
import { lit, litp, v3, v3n } from './dialogs_features.js';
import { dims } from './dim_input.js';
import { faceCorners, cornerCode } from './planes.js';
import { METRIC, METRIC_LABELS } from './dialogs_thread.js';
import { holeRefs, atDistances } from './hole_refs.js';

// Perçage au point `p` d'une face plane de repère `frame` (z = normale sortante).
// through : profondeur pour « traversant » (diagonale de la pièce).
// fs : face de la pièce (faceSketch) : le perçage est posé dans « Face.on feature "nom" » et suit la face.
// exact : le point est déjà accroché à un centre, ses distances ne s'arrondissent pas.
// loops : contours de la face (faceLoops), pour placer le trou à des distances de ses bords.
export function hole(d, p, frame, through, loops = [], fs = {}, exact = false) {
  const P = { type: 'simple', dia: 5, depth: 10, thru: true, cbDia: 9, cbDepth: 3, csDia: 10, size: 'M5' }, C = dims(P, () => preview());
  const depth = () => (P.thru ? through : P.depth), dia = () => (P.type === 'tap' ? METRIC[P.size][0] : P.dia); // taraudage : diamètre de la vis, celui tapé est gardé pour les autres types
  // Position : distances aux deux bords les plus proches du clic (arrondies au demi-millimètre,
  // modifiables), ou centre d'un bord rond ; sans repère utilisable, le point cliqué tel quel.
  const local = { x: p.clone().sub(frame.origin).dot(frame.x), y: p.clone().sub(frame.origin).dot(frame.y) }, refs = holeRefs(loops, local);
  const world = (q) => frame.origin.clone().addScaledVector(frame.x, q.x).addScaledVector(frame.y, q.y);
  const D = refs.edges?.map((e) => (exact ? Math.round(e.d * 100) / 100 : Math.round(e.d * 2) / 2)) ?? [];
  const B = dims(D, () => { place(); showXyz(); preview(); }); // distances aux bords
  const place = () => { if (refs.center) p = world(refs.center); else if (refs.edges) p = world(atDistances(refs.edges, ...D)); };
  place();
  // Position dans la pièce, modifiable aussi en x, y, z (ramenée dans le plan de la face).
  const r2 = (v) => Math.round(v * 100) / 100, p0 = p.clone(), dists = [];
  const xyz = ['x', 'y', 'z'].map((k) => Object.assign(num(r2(p[k]), (v) => {
    p = p.clone(); p[k] = v; p.addScaledVector(frame.z, -p.clone().sub(p0).dot(frame.z));
    const q = p.clone().sub(frame.origin), u = q.dot(frame.x), w = q.dot(frame.y);
    refs.edges?.forEach((e, i) => { B.set(i, r2((u - e.a.x) * e.n.x + (w - e.a.y) * e.n.y)); dists[i].value = String(D[i]); });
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
    // Par-dessus la pièce (dessinés après elle) : sinon la face les cache et on ne sait pas quel bord est le 1.
    const line = (a, b) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: 0xe08a00, depthTest: false, transparent: true })); l.renderOrder = 10; g.add(l); };
    refs.edges?.forEach((e, i) => {
      line(at(e.a), at(e.b)); line(new THREE.Vector3(0, 0, 0.05), new THREE.Vector3(-e.n.x * D[i], -e.n.y * D[i], 0.05));
      g.add(tag(`${i + 1} : ${digits(D[i])} mm`, new THREE.Vector3(-e.n.x * D[i] / 2, -e.n.y * D[i] / 2, 0.05)));
    });
    d.setPreview(g, 0xe74c3c);
  };
  const extra = el('div');
  const showExtra = () => {
    extra.replaceChildren(...(P.type === 'tap' ? [row('Taraudage', choice(METRIC_LABELS, P.size, (v) => { P.size = v; preview(); }))] : P.type === 'cb' ? [row('Ø lamage', C.input('cbDia', { min: 0 })), row('Prof. lamage', C.input('cbDepth', { min: 0 }))]
      : P.type === 'cs' ? [row('Ø fraisure (90°)', C.input('csDia', { min: 0 }))] : []));
  };
  const depthIn = C.input('depth', { min: 0 });
  depthIn.disabled = P.thru;
  const thru = el('input', { type: 'checkbox', checked: P.thru });
  thru.onchange = () => { P.thru = thru.checked; depthIn.disabled = P.thru; preview(); };
  const diaRow = row('Diamètre', C.input('dia', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' }));
  d.open('PERÇAGE', [
    ...(refs.edges ?? []).map((e, i) => row(`Distance au bord ${i + 1}`, dists[i] = B.input(i), el('span', { className: 'unit', textContent: 'mm' }))),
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
      // Cylindre de diamètre et profondeur donnés par les cotes a et b (b : null, traversant).
      const half = (a) => C.of(a, (v) => v / 2, (c) => `${c} /. 2.`);
      const cyl = (a, b) => `cylinder ~r:${half(a)} ~h:${b ? C.of(b, (v) => v + e, (c) => `${c} +. ${lit(e)}`) : lit(h + e)} () |> translate (Geom.V3.v 0. 0. ${b ? C.of(b, (v) => -v, (c) => `-. ${c}`) : litp(-h)})`;
      let tool = cyl('dia', P.thru ? null : 'depth');
      if (P.type === 'tap') { const [dm, pas] = METRIC[P.size]; tool = `Cad_parts.Thread.tap ~d:${lit(dm)} ~pitch:${lit(pas)} ~h:${lit(h)} () |> translate (Geom.V3.v 0. 0. ${litp(-h)})`; }
      if (P.type === 'cb') tool = `(${tool}) + (${cyl('cbDia', 'cbDepth')})`;
      if (P.type === 'cs' && C.any('dia', 'csDia')) { const hc = `(${C.code('csDia')} -. ${C.code('dia')}) /. 2.`; tool = `(${tool}) + (extrude ~h:(${hc} +. ${lit(e)}) ~scale_top:((${C.code('csDia')} +. ${lit(2 * e)}) /. ${C.code('dia')}) (Profile.circle ~r:${half('dia')}) |> translate (Geom.V3.v 0. 0. (-. ${hc})))`; }
      else if (P.type === 'cs') { const hc = (P.csDia - P.dia) / 2; tool = `(${tool}) + (extrude ~h:${lit(hc + e)} ~scale_top:${lit((P.csDia / 2 + e) / (P.dia / 2))} (Profile.circle ~r:${lit(P.dia / 2)}) |> translate (Geom.V3.v 0. 0. ${litp(-hc)}))`; }
      // Dans le repère de la face : le trou suit les bords dont on a donné la distance.
      const R = F || (B.any(0, 1) ? frame : null), o = R && p.clone().sub(R.origin), corners = F ? faceCorners(d.ctx.journal(), fs.code, {}, F) : null;
      const linked = R && refs.edges && fromEdges(refs.edges, (q) => { const w = world(q).sub(R.origin); return { x: w.dot(R.x), y: w.dot(R.y) }; }, D, B, corners);
      const at = !R ? '' : linked ? ` |> translate (Geom.V3.v ${linked[0]} ${linked[1]} 0.)` : ` |> translate ${v3({ x: o.dot(R.x), y: o.dot(R.y), z: 0 })}`;
      const literal = (q) => `Geom.Frame.make ~origin:${v3(q)} ~x:${v3n(frame.x)} ~z:${v3n(frame.z)}`;
      const code = `  let%feat ${name} =\n    let repere = ${F ? fs.code : literal(R ? frame.origin : p)} in\n    Shape.((${tool})${at} |> place repere)\n  in\n`;
      d.ctx.insert(code, name, 'cut', n);
    },
  });
  showExtra(); preview();
}

// Position [x, y] d'un trou aux distances D de deux bords, en code : chaque coordonnée part d'un
// sommet de la face (Face.point_x) si un bord lui est perpendiculaire, sinon d'un nombre, et
// ajoute les distances (B : leurs expressions). to : point du repère cliqué → repère écrit.
// null si rien n'est lié : la position s'écrit alors en nombres.
function fromEdges(edges, to, D, B, corners) {
  const at = (a, b) => to(atDistances(edges, a, b)), q0 = at(0, 0), v = [at(1, 0), at(0, 1)];
  let bound = B.any(0, 1);
  const coord = (k) => {
    const c = v.map((q) => Math.round((q[k] - q0[k]) * 1e6) / 1e6 + 0), corner = c.some((x) => Math.abs(x) === 1) && c.some((x) => x === 0) ? cornerCode(corners, k, q0[k]) : null;
    if (corner) bound = true;
    const terms = c.map((x, i) => (x === 0 || (!B.any(i) && D[i] === 0) ? '' : ` ${x < 0 ? '-.' : '+.'} ${Math.abs(x) === 1 ? '' : `${lit(Math.abs(x))} *. `}${B.code(i)}`)).join('');
    return `(${corner ?? litp(Math.round(q0[k] * 1e4) / 1e4 + 0)}${terms})`;
  };
  const out = [coord('x'), coord('y')];
  return bound ? out : null;
}

// Étiquette d'une distance au bord, à taille fixe à l'écran, du nom de son champ (« 1 : 15 mm »).
function tag(text, at) {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 64 }), x = c.getContext('2d');
  x.font = 'bold 34px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(20, 20, 20, 0.75)'; x.fillRect(128 - x.measureText(text).width / 2 - 10, 8, x.measureText(text).width + 20, 48);
  x.fillStyle = '#ffb347'; x.fillText(text, 128, 32);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, sizeAttenuation: false }));
  s.scale.set(0.08, 0.02, 1); s.position.copy(at); s.renderOrder = 11; s.name = 'hole-ref';
  return s;
}

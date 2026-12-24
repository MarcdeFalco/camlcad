// Dessin importé trop gros pour une esquisse (logo, dentelle) : ses contours fermés, extrudés d'un
// bloc. Ils s'écrivent dans une chaîne, « Profile.path "M … L … Z" », que le compilateur ne lit pas trait
// par trait ; un contour dans un autre est un trou.
import * as THREE from 'three';
import { el } from './timeline.js';
import { choice, row, OPS, mm } from './dialogs.js';
import { dims } from './dim_input.js';
import { inside } from './polygon.js';
import { lit } from './code_text.js';

const c2 = (x) => String(Math.round(x * 100) / 100 + 0);

// Points arrondis au centième, sans doublons ; contour réduit à moins de trois points : rien.
const clean = (l, k) => { const p = l.map((q) => `${c2(q.x * k)} ${c2(q.y * k)}`).filter((s, i, a) => s !== a[(i + 1) % a.length]); return p.length > 2 ? p : null; };
function pathCode(polys, k) {
  const words = polys.map((l) => clean(l, k)).filter(Boolean).flatMap((p) => ['M', ...p, 'Z']), lines = ['']; // lignes de 100 caractères, coupées par « \ »
  for (const w of words) { if (lines[lines.length - 1].length + w.length > 100) lines.push(''); lines[lines.length - 1] += `${w} `; }
  return `"${lines.join('\\\n      ').trimEnd()}"`;
}

// polys : contours fermés ([{x, y}…], mm) ; frame, planeCode : plan où ils sont posés.
export function drawingSolid(d, polys, frame, planeCode) {
  const X = polys.flat().map((p) => p.x), w = X.reduce((a, b) => Math.max(a, b)) - X.reduce((a, b) => Math.min(a, b)), P = { w: Math.round(w * 100) / 100, h: 2, x: 0, y: 0, a: 0, op: 'join' }, C = dims(P, () => preview());
  const depth = polys.map((l) => polys.filter((m) => m !== l && inside(l[0], m)).length);
  const preview = () => {
    if (!(P.w > 0 && P.h > 0)) return;
    const v = (l) => l.map((p) => new THREE.Vector2(p.x, p.y)), shapes = [];
    polys.forEach((l, i) => { if (depth[i] % 2) return; const s = new THREE.Shape(v(l)); polys.forEach((m, j) => { if (depth[j] === depth[i] + 1 && inside(m[0], l)) s.holes.push(new THREE.Path(v(m))); }); shapes.push(s); });
    const g = new THREE.ExtrudeGeometry(shapes, { depth: P.h, bevelEnabled: false }), m = new THREE.Mesh(g);
    g.scale(P.w / w, P.w / w, 1); g.rotateZ((P.a * Math.PI) / 180); g.translate(P.x, P.y, P.op === 'cut' ? -P.h : 0);
    m.matrixAutoUpdate = false; m.matrix.makeBasis(frame.x, frame.y, frame.z).setPosition(frame.origin);
    d.setPreview(m, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  d.open('DESSIN', [
    el('div', { className: 'hint', textContent: `${polys.length} contour${polys.length > 1 ? 's' : ''}, trop de traits pour une esquisse : extrudé${polys.length > 1 ? 's' : ''} d’un bloc.` }),
    row('Largeur', C.input('w', { min: 0 }), mm()),
    row('Hauteur', C.input('h', { min: 0 }), mm()),
    row('Centre', el('span', { className: 'xyz' }, C.input('x'), C.input('y')), mm()),
    row('Rotation', C.input('a'), el('span', { className: 'unit', textContent: '°' })),
    row('Opération', choice({ join: OPS.join, cut: OPS.cut }, P.op, (v) => { P.op = v; preview(); })),
  ], { key: 'drawing-solid', ok: () => {
    if (!(P.w > 0 && P.h > 0)) return false;
    const n = d.ctx.nextIndex(), name = `dessin${n}`, cut = P.op === 'cut', moved = P.x !== 0 || P.y !== 0 || C.any('x', 'y');
    // Creusé depuis une face : un centième de plus pour déboucher franchement. Les cotes sont nommées
    // ensemble (« let … and … ») : un paramètre appelé h y garde sa valeur.
    const lets = [`h = ${C.code('h')}`], use = (k, name) => { if (!C.any(k)) return C.code(k); lets.push(`${name} = ${C.code(k)}`); return name; };
    const size = C.any('w') ? ` |> scale (let k = ${use('w', 'largeur_dessin')} /. ${lit(P.w)} in Geom.V3.v k k 1.)` : ''; // contour écrit à la largeur du moment
    const place = `${size}${P.a !== 0 || C.any('a') ? ` |> rotate ~axis:Geom.V3.ez ~deg:${use('a', 'angle_dessin')}` : ''}${cut || moved ? ` |> translate (Geom.V3.v ${use('x', 'centre_x')} ${use('y', 'centre_y')} ${cut ? '(-. h)' : '0.'})` : ''}`;
    d.ctx.insert(`  let plan${n} = ${planeCode} in\n  let%feat ${name} =\n    let ${lets.join(' and ')} in\n    Shape.(extrude ~h:${cut ? '(h +. 0.01)' : 'h'} (Profile.path\n      ${pathCode(polys, P.w / w)})${place} |> place plan${n})\n  in\n`, name, P.op, n);
  } });
  preview();
}

// Dessin importé trop gros pour une esquisse (logo, dentelle) : ses contours fermés, extrudés d'un
// bloc. Ils s'écrivent dans une chaîne, « Profile.path "M … L … Z" », que le compilateur ne lit pas trait
// par trait ; un contour dans un autre est un trou.
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row, OPS } from './dialogs.js';

const lit = (x) => { const s = String(Math.round(x * 1000) / 1000); return s.includes('.') ? s : `${s}.`; };
const litp = (x) => (x < 0 ? `(${lit(x)})` : lit(x));
const c2 = (x) => String(Math.round(x * 100) / 100 + 0);

// Points arrondis au centième, sans doublons ; contour réduit à moins de trois points : rien.
const clean = (l, k) => { const p = l.map((q) => `${c2(q.x * k)} ${c2(q.y * k)}`).filter((s, i, a) => s !== a[(i + 1) % a.length]); return p.length > 2 ? p : null; };
function pathCode(polys, k) {
  const words = polys.map((l) => clean(l, k)).filter(Boolean).flatMap((p) => ['M', ...p, 'Z']), lines = ['']; // lignes de 100 caractères, coupées par « \ »
  for (const w of words) { if (lines[lines.length - 1].length + w.length > 100) lines.push(''); lines[lines.length - 1] += `${w} `; }
  return `"${lines.join('\\\n      ').trimEnd()}"`;
}
const inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };

// polys : contours fermés ([{x, y}…], mm) ; frame, planeCode : plan où ils sont posés.
export function drawingSolid(d, polys, frame, planeCode) {
  const X = polys.flat().map((p) => p.x), w = X.reduce((a, b) => Math.max(a, b)) - X.reduce((a, b) => Math.min(a, b)), P = { w, h: 2, op: 'join' };
  const depth = polys.map((l) => polys.filter((m) => m !== l && inside(l[0], m)).length);
  const preview = () => {
    if (!(P.w > 0 && P.h > 0)) return;
    const v = (l) => l.map((p) => new THREE.Vector2(p.x, p.y)), shapes = [];
    polys.forEach((l, i) => { if (depth[i] % 2) return; const s = new THREE.Shape(v(l)); polys.forEach((m, j) => { if (depth[j] === depth[i] + 1 && inside(m[0], l)) s.holes.push(new THREE.Path(v(m))); }); shapes.push(s); });
    const g = new THREE.ExtrudeGeometry(shapes, { depth: P.h, bevelEnabled: false }), m = new THREE.Mesh(g);
    g.scale(P.w / w, P.w / w, 1); if (P.op === 'cut') g.translate(0, 0, -P.h);
    m.matrixAutoUpdate = false; m.matrix.makeBasis(frame.x, frame.y, frame.z).setPosition(frame.origin);
    d.setPreview(m, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const mm = () => el('span', { className: 'unit', textContent: 'mm' });
  d.open('DESSIN', [
    el('div', { className: 'hint', textContent: `${polys.length} contour${polys.length > 1 ? 's' : ''}, trop de traits pour une esquisse : extrudé${polys.length > 1 ? 's' : ''} d’un bloc.` }),
    row('Largeur', num(P.w, (v) => { P.w = v; preview(); }, { min: 0 }), mm()),
    row('Hauteur', num(P.h, (v) => { P.h = v; preview(); }, { min: 0 }), mm()),
    row('Opération', choice({ join: OPS.join, cut: OPS.cut }, P.op, (v) => { P.op = v; preview(); })),
  ], { key: 'drawing-solid', ok: () => {
    if (!(P.w > 0 && P.h > 0)) return false;
    const n = d.ctx.nextIndex(), name = `dessin${n}`, down = P.op === 'cut' ? ` |> translate (Geom.V3.v 0. 0. ${litp(-P.h)})` : '';
    // Creusé depuis une face : un centième de plus pour déboucher franchement.
    d.ctx.insert(`  let plan${n} = ${planeCode} in\n  let%feat ${name} =\n    Shape.(extrude ~h:${lit(P.op === 'cut' ? P.h + 0.01 : P.h)} (Profile.path\n      ${pathCode(polys, P.w / w)})${down} |> place plan${n})\n  in\n`, name, P.op, n);
  } });
  preview();
}

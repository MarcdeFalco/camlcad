// Texte sur une face (Black Book ch. 2, Text ; ch. 3, Emboss) : police à traits de
// Cad_parts.Text, en relief (Joindre) ou gravé (Couper), centré au point cliqué. Sur une face
// de la pièce (fs.ref), le texte est posé dans « Face.on feature "nom" » : il suit la face.
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row } from './dialogs.js';
import { frameCode } from './planes.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
// Chaîne OCaml : guillemets et barres échappés, caractères de contrôle retirés.
const ocamlString = (s) => `"${s.replace(/[\u0000-\u001f]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

export function textDialog(d, p, face, fs = {}) {
  // Texte lisible : axe x du texte = X du monde projeté sur la face (Y si la face lui est normale).
  const z = face.z.clone().normalize(), ref = Math.abs(z.x) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const x = ref.clone().addScaledVector(z, -ref.dot(z)).normalize(), frame = { origin: p, x, y: z.clone().cross(x), z };
  const P = { text: 'CAMLCAD', size: 6, depth: 1, angle: 0, op: 'join' };
  const preview = () => {
    const n = [...P.text].length, w = Math.max(0, (5 * n - 1) * P.size / 6) + P.size / 7, h = P.size + P.size / 7;
    const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, P.depth));
    g.geometry.rotateZ((P.angle * Math.PI) / 180);
    g.geometry.translate(0, 0, P.op === 'cut' ? -P.depth / 2 : P.depth / 2);
    g.matrixAutoUpdate = false; g.matrix.makeBasis(frame.x, frame.y, frame.z).setPosition(p);
    d.setPreview(g, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const input = el('input', { value: P.text, id: 'text-value' });
  input.oninput = () => { P.text = input.value; preview(); };
  d.open('TEXTE', [
    row('Texte', input),
    row('Hauteur', num(P.size, (v) => { P.size = v; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Épaisseur', num(P.depth, (v) => { P.depth = v; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Rotation', num(P.angle, (v) => { P.angle = v; preview(); }), el('span', { className: 'unit', textContent: '°' })),
    row('Opération', choice({ join: 'Relief (joindre)', cut: 'Gravure (couper)' }, P.op, (v) => { P.op = v; preview(); })),
  ], {
    key: 'text',
    ok: () => {
      if (!P.text.trim() || !(P.size > 0 && P.depth > 0)) return false;
      const n = d.ctx.nextIndex(), name = `texte${n}`, plan = `plan${n}`;
      const prof = `Cad_parts.Text.profile ~center:true ~size:${lit(P.size)} ${ocamlString(P.text)}`;
      const rot = P.angle ? ` |> rotate ~axis:Geom.V3.ez ~deg:${litp(P.angle)}` : '';
      const body = P.op === 'cut'
        ? `extrude ~h:${lit(P.depth + 0.01)} (${prof}) |> translate (Geom.V3.v 0. 0. ${litp(-P.depth)})`
        : `extrude ~h:${lit(P.depth)} (${prof})`;
      // Face de la pièce : position du centre dans le repère de la face (u, v), lue dans le code.
      const F = fs.ref && fs.frame, o = F && p.clone().sub(F.origin), at = F ? ` |> translate (Geom.V3.v ${litp(Math.round(o.dot(F.x) * 100) / 100 + 0)} ${litp(Math.round(o.dot(F.y) * 100) / 100 + 0)} 0.)` : '';
      const ang = F ? Math.round((Math.atan2(frame.x.dot(F.y), frame.x.dot(F.x)) * 180) / Math.PI * 100) / 100 : 0; // le texte garde son orientation à l'écran
      const turn = ang ? ` |> rotate ~axis:Geom.V3.ez ~deg:${litp(ang)}` : '';
      d.ctx.insert(`  let ${plan} = ${F ? fs.code : frameCode({ ...frame, origin: p })} in\n  let%feat ${name} =\n    Shape.(${body}${rot}${F ? turn : ''}${at} |> place ${plan})\n  in\n`, name, P.op, n);
    },
  });
  preview();
}

// Texte enroulé sur un arbre (ch. 3, Emboss) : c = cylinderFace, p = point cliqué. L'axe de l'arbre
// est le haut des lettres ; « le long de l'axe » les couche (Cad_parts.Text.on_cylinder).
export function cylinderText(d, p, c) {
  if (!c.outer) { d.ctx.notify('Texte : l’intérieur d’un trou n’est pas pris en charge, cliquez un arbre ou une face plane.', true); return; }
  const o = p.clone().sub(c.center), h = o.dot(c.axis), x = o.addScaledVector(c.axis, -h).normalize(), z = c.axis.clone();
  const pos = Math.abs(h - c.h / 2) < 0.05 * c.h ? c.h / 2 : Math.round(h * 100) / 100; // au milieu si l'on clique près du milieu
  const round = (v) => v.set(...v.toArray().map((q) => Math.round(q * 100) / 100 + 0));
  const frame = { origin: round(c.center.clone().addScaledVector(z, pos)), x, y: z.clone().cross(x), z };
  const P = { text: 'CAMLCAD', size: Math.max(1, Math.round(Math.min(6, c.h * 0.6))), depth: 0.6, turn: 0, op: 'join' };
  const width = () => Math.max(0, (5 * [...P.text].length - 1) * P.size / 6) + P.size / 7;
  const preview = () => {
    const w = width(), H = P.size * 8 / 7, [a, b] = P.turn % 180 ? [H, w] : [w, H], r = c.r + (P.op === 'cut' ? 0.05 : P.depth), t = Math.min(2 * Math.PI, a / c.r);
    const g = new THREE.CylinderGeometry(r, r, b, 48, 1, true, Math.PI / 2 - t / 2, t); g.rotateX(Math.PI / 2); // axe z, texte centré sur x
    const m = new THREE.Mesh(g); m.matrixAutoUpdate = false; m.matrix.makeBasis(frame.x, frame.y, frame.z).setPosition(frame.origin);
    d.setPreview(m, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const mm = () => el('span', { className: 'unit', textContent: 'mm' });
  const input = el('input', { value: P.text, id: 'text-value' });
  input.oninput = () => { P.text = input.value; preview(); };
  d.open('TEXTE SUR UN ARBRE', [
    row('Arbre', el('span', { className: 'hint', textContent: `Ø${Math.round(c.r * 200) / 100}, longueur ${Math.round(c.h * 100) / 100}` })),
    row('Texte', input),
    row('Hauteur', num(P.size, (v) => { P.size = v; preview(); }, { min: 0 }), mm()),
    row('Épaisseur', num(P.depth, (v) => { P.depth = v; preview(); }, { min: 0 }), mm()),
    row('Sens', choice({ 0: 'Autour de l’arbre', 180: 'Autour, retourné', 90: 'Le long de l’axe', '-90': 'Le long, retourné' }, '0', (v) => { P.turn = Number(v); preview(); })),
    row('Opération', choice({ join: 'Relief (joindre)', cut: 'Gravure (couper)' }, P.op, (v) => { P.op = v; preview(); })),
  ], {
    key: 'text',
    ok: () => {
      const no = (m) => { d.ctx.notify(`Texte : ${m}.`, true); return false; };
      if (!P.text.trim() || !(P.size > 0 && P.depth > 0)) return no('il faut un texte, une hauteur et une épaisseur positives');
      if (P.op === 'cut' && P.depth >= c.r) return no('gravure plus profonde que le rayon');
      if ((P.turn % 180 ? P.size * 8 / 7 : width()) > 2 * Math.PI * c.r) return no(`trop long pour un tour (${Math.round(2 * Math.PI * c.r)} mm)`);
      const n = d.ctx.nextIndex(), name = `texte${n}`, r = Math.round(c.r * 100) / 100;
      d.ctx.insert(`  let plan${n} = ${frameCode(frame)} in\n  let%feat ${name} =\n    Shape.(Cad_parts.Text.on_cylinder ${P.op === 'cut' ? '~cut:true ' : ''}${P.turn ? `~turn:${litp(P.turn)} ` : ''}~r:${lit(r)} ~depth:${lit(P.depth)} ~size:${lit(P.size)} ${ocamlString(P.text)} |> place plan${n})\n  in\n`, name, P.op, n);
    },
  });
  preview();
}

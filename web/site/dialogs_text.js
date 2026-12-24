// Texte sur une face (Black Book ch. 2, Text ; ch. 3, Emboss), sur une ou plusieurs lignes : police à
// traits (Cad_parts.Text) ou fichier .ttf (Cad_parts.Font), en relief (Joindre), gravé (Couper) ou incrusté
// (une pièce d'une autre couleur, à fleur, voir components.js), centré au point cliqué. Sur une face
// de la pièce (fs.ref), le texte est posé dans « Face.on feature "nom" » : il suit la face.
import * as THREE from 'three';
import { el } from './timeline.js';
import { choice, row } from './dialogs.js';
import { dims } from './dim_input.js';
import { frameCode } from './planes.js';
import { textMesh, textWidth } from './text_strokes.js';
import { fontText, fontList, openFont } from './fonts.js';
import { INLAY, inlayRow, colorCode } from './inlay.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
// Chaîne OCaml : guillemets, barres et passages à la ligne échappés, autres caractères de contrôle retirés.
const ocamlString = (s) => `"${s.replace(/[\u0000-\u0009\u000b-\u001f]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

// Nom d'une incrustation d'après son texte.
const inlayName = (t) => { const s = t.trim().split(/\s+/).join(' '); return `texte ${s.length > 16 ? `${s.slice(0, 15)}…` : s}`; };
const mm = () => el('span', { className: 'unit', textContent: 'mm' });
const LAST = 'camlcad-texte'; // police et couleur du dernier texte écrit
const last = () => { try { return JSON.parse(localStorage.getItem(LAST)) ?? {}; } catch { return {}; } };

export function textDialog(d, p, face, fs = {}) {
  // Texte lisible : axe x du texte = X du monde projeté sur la face (Y si la face lui est normale).
  const z = face.z.clone().normalize(), ref = Math.abs(z.x) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const x = ref.clone().addScaledVector(z, -ref.dot(z)).normalize(), frame = { origin: p, x, y: z.clone().cross(x), z };
  const P = { text: 'CAMLCAD', size: 6, depth: 1, angle: 0, op: 'join', font: '', align: 'center', line: 1, color: '#c81e1e', ...last() }, C = dims(P, () => preview());
  // Face de la pièce : position du centre dans le repère de la face (u, v), lue dans le code.
  const F = fs.ref && fs.frame, o = F && p.clone().sub(F.origin); if (F) { P.x = Math.round(o.dot(F.x) * 100) / 100 + 0; P.y = Math.round(o.dot(F.y) * 100) / 100 + 0; }
  const sunk = () => P.op !== 'join';
  let turn = 0; // un aperçu en retard sur la frappe est ignoré
  const show = (g) => {
    const m = new THREE.Mesh(g); g.rotateZ((P.angle * Math.PI) / 180);
    const c = F ? F.origin.clone().addScaledVector(F.x, P.x).addScaledVector(F.y, P.y) : p;
    m.matrixAutoUpdate = false; m.matrix.makeBasis(frame.x, frame.y, frame.z).setPosition(c);
    d.setPreview(m, P.op === 'cut' ? 0xe74c3c : P.op === 'inlay' ? new THREE.Color(P.color).getHex() : 0x2ecc71);
    if (P.op === 'inlay') { m.material.depthTest = false; m.renderOrder = 2; } // dans la matière : visible à travers
  };
  const preview = async () => {
    const k = ++turn, down = sunk() ? -P.depth : 0;
    if (!P.font) { show(textMesh(P.text, P.size, (x, y, t) => new THREE.Vector3(x, y, down + t * P.depth)).geometry); return; }
    try {
      const { geometry } = await fontText({ ...P });
      if (k === turn && d.key === 'text') show(geometry.scale(1, 1, P.depth || 1e-3).translate(0, 0, down));
    } catch (e) { if (k === turn && d.key === 'text') { d.setPreview(null); d.ctx.notify(`Texte : ${e.message}.`, true); } }
  };
  const input = el('textarea', { value: P.text, id: 'text-value', className: 'noenter', rows: 2, spellcheck: false, title: 'Entrée : à la ligne' });
  const layout = [row('Alignement', choice({ left: 'À gauche', center: 'Centré', right: 'À droite' }, P.align, (v) => { P.align = v; preview(); })), row('Interligne', C.input('line', { min: 0.1 }))];
  const color = inlayRow(P.color, (v) => { P.color = v; preview(); });
  const fit = () => { for (const r of layout) r.hidden = !P.font || !P.text.includes('\n'); color.hidden = P.op !== 'inlay'; };
  const fonts = el('span', { className: 'cell' });
  const listFonts = async () => {
    const own = await fontList(); if (P.font && !(P.font in own)) P.font = '';
    const sel = choice({ '': 'À traits', ...own, '+': 'Ouvrir une police…' }, P.font, (v) => {
      if (v !== '+') { P.font = v; fit(); preview(); return; }
      sel.value = P.font; openFont(d.ctx.notify, (name) => { P.font = name; listFonts(); });
    });
    sel.id = 'text-font'; fonts.replaceChildren(sel); fit(); preview();
  };
  input.oninput = () => { P.text = input.value; fit(); preview(); };
  d.open('TEXTE', [
    row('Texte', input), row('Police', fonts), ...layout,
    row('Hauteur', C.input('size', { min: 0 }), mm()),
    row('Épaisseur', C.input('depth', { min: 0 }), mm()),
    row('Rotation', C.input('angle'), el('span', { className: 'unit', textContent: '°' })),
    ...(F ? [row('Position', el('span', { className: 'xyz', title: 'Centre du texte, dans le repère de la face' }, C.input('x'), C.input('y')))] : []),
    row('Opération', choice({ join: 'Relief (joindre)', cut: 'Gravure (couper)', ...INLAY }, P.op, (v) => { P.op = v; fit(); preview(); })), color,
  ], {
    key: 'text',
    ok: () => {
      if (!P.text.trim()) { d.ctx.notify('Texte vide : tapez le texte à écrire.', true); return false; }
      if (!(P.size > 0 && P.depth > 0)) return false;
      const n = d.ctx.nextIndex(), name = `texte${n}`, plan = `plan${n}`, text = P.text.replace(/\s+$/, ''), size = C.code('size');
      const lines = text.includes('\n') ? `~align:${{ left: 'Left', center: 'Center', right: 'Right' }[P.align]} ${P.line === 1 && !C.any('line') ? '' : `~line:${C.code('line')} `}` : '';
      const prof = P.font ? `Cad_parts.Font.(profile ~center:true ${lines}~size:${size} (of_file ${JSON.stringify(P.font)}) ${ocamlString(text)})` : `Cad_parts.Text.profile ~center:true ~size:${size} ${ocamlString(text)}`;
      const rot = P.angle || C.any('angle') ? ` |> rotate ~axis:Geom.V3.ez ~deg:${C.code('angle')}` : '';
      // Gravure : l'outil dépasse un peu de la face. Incrustation : elle l'affleure.
      const h = P.op === 'cut' ? C.of('depth', (x) => x + 0.01, (x) => `${x} +. 0.01`) : C.code('depth');
      const body = `extrude ~h:${h} (${prof})${sunk() ? ` |> translate (Geom.V3.v 0. 0. ${C.of('depth', (x) => -x, (x) => `-. ${x}`)})` : ''}`;
      const shift = F ? ` |> translate (Geom.V3.v ${C.code('x')} ${C.code('y')} 0.)` : '';
      const ang = F ? Math.round((Math.atan2(frame.x.dot(F.y), frame.x.dot(F.x)) * 180) / Math.PI * 100) / 100 : 0; // le texte garde son orientation à l'écran
      const screen = ang ? ` |> rotate ~axis:Geom.V3.ez ~deg:${litp(ang)}` : '';
      try { localStorage.setItem(LAST, JSON.stringify({ font: P.font, color: P.color })); } catch { /* stockage plein */ }
      d.ctx.insert(`  let ${plan} = ${F ? fs.code : frameCode({ ...frame, origin: p })} in\n  let%feat ${name} =\n    Shape.(${body}${rot}${F ? screen : ''}${shift} |> place ${plan})\n  in\n`, name, P.op, n,
        { name: inlayName(text), color: colorCode(P.color) });
    },
  });
  input.focus(); input.select(); listFonts();
}

// Texte enroulé sur un arbre (ch. 3, Emboss) : c = cylinderFace, p = point cliqué. L'axe de l'arbre
// est le haut des lettres ; « le long de l'axe » les couche (Cad_parts.Text.on_cylinder).
export function cylinderText(d, p, c) {
  if (!c.outer) { d.ctx.notify('Texte : l’intérieur d’un trou n’est pas pris en charge, cliquez un arbre ou une face plane.', true); return; }
  const o = p.clone().sub(c.center), h = o.dot(c.axis), x = o.addScaledVector(c.axis, -h).normalize(), z = c.axis.clone();
  const pos = Math.abs(h - c.h / 2) < 0.05 * c.h ? c.h / 2 : Math.round(h * 100) / 100; // au milieu si l'on clique près du milieu
  const round = (v) => v.set(...v.toArray().map((q) => Math.round(q * 100) / 100 + 0));
  const frame = { origin: round(c.center.clone().addScaledVector(z, pos)), x, y: z.clone().cross(x), z };
  const P = { text: 'CAMLCAD', size: Math.max(1, Math.round(Math.min(6, c.h * 0.6))), depth: 0.6, turn: 0, op: 'join' }, C = dims(P, () => preview());
  const width = () => textWidth(P.text, P.size);
  const preview = () => {
    // Même enroulement que Text.on_cylinder : x le long du tour, y selon l'axe, tourné de `turn`.
    const [r0, r1] = P.op === 'cut' ? [c.r - P.depth, c.r + 0.05] : [c.r, c.r + P.depth], a = (P.turn * Math.PI) / 180;
    const m = textMesh(P.text, P.size, (x, y, t) => {
      const u = (x * Math.cos(a) - y * Math.sin(a)) / c.r, v = x * Math.sin(a) + y * Math.cos(a), r = r0 + t * (r1 - r0);
      return new THREE.Vector3(r * Math.cos(u), r * Math.sin(u), v);
    });
    m.matrixAutoUpdate = false; m.matrix.makeBasis(frame.x, frame.y, frame.z).setPosition(frame.origin);
    d.setPreview(m, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const mm = () => el('span', { className: 'unit', textContent: 'mm' });
  const input = el('input', { value: P.text, id: 'text-value' });
  input.oninput = () => { P.text = input.value; preview(); };
  d.open('TEXTE SUR UN ARBRE', [
    row('Arbre', el('span', { className: 'hint', textContent: `Ø${Math.round(c.r * 200) / 100}, longueur ${Math.round(c.h * 100) / 100}` })),
    row('Texte', input),
    row('Hauteur', C.input('size', { min: 0 }), mm()),
    row('Épaisseur', C.input('depth', { min: 0 }), mm()),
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
      d.ctx.insert(`  let plan${n} = ${frameCode(frame)} in\n  let%feat ${name} =\n    Shape.(Cad_parts.Text.on_cylinder ${P.op === 'cut' ? '~cut:true ' : ''}${P.turn ? `~turn:${litp(P.turn)} ` : ''}~r:${lit(r)} ~depth:${C.code('depth')} ~size:${C.code('size')} ${ocamlString(P.text)} |> place plan${n})\n  in\n`, name, P.op, n);
    },
  });
  preview();
}

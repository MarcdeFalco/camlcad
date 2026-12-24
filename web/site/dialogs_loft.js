// Lissage par plusieurs profils (Black Book ch. 3 et 9, Loft) : la commande de l'onglet SOLIDE.
// Les profils sont des esquisses terminées, chacune sur son plan ; on les clique dans la vue
// ou dans le navigateur, ou on garde ceux proposés (les esquisses encore libres, empilées).
import { el } from './timeline.js';
import { choice, num, row, BODY_OPS } from './dialogs.js';
import { readSketch, pickSketch } from './sketch_read.js';
import * as THREE from 'three';
import { loftPreview, pointPreview } from './loft_preview.js';

// Raccord d'un bout (Takeoff du livre) : libre, ou perpendiculaire au profil (tangent à l'extrusion
// qu'il termine), avec une étendue et un angle d'évasement.
const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(), t = /[.e]/.test(s) ? s : s + '.'; return Number(x) < 0 ? `(${t})` : t; };
const takeoffCode = (name, t) => (t ? ` ~${name}:(Shape.takeoff${t.weight !== 1 ? ` ~weight:${lit(t.weight)}` : ''}${t.angle ? ` ~angle:${lit(t.angle)}` : ''} ())` : '');
function takeoffRow(label, set) {
  const t = { weight: 1, angle: 0 };
  const more = row('', el('span', { className: 'takeoff' }, 'étendue ', num(1, (v) => { t.weight = v; set(t); }, { min: 0, step: 0.1 }), ' angle ', num(0, (v) => { t.angle = v; set(t); }), '°'));
  more.hidden = true;
  const kind = choice({ free: 'Libre', tangent: 'Tangent' }, 'free', (v) => { more.hidden = v === 'free'; set(v === 'free' ? null : t); });
  const r = row(label, kind);
  r.title = 'Tangent : les flancs quittent le profil perpendiculairement à son plan, dans le prolongement de l’extrusion qu’il termine. Angle > 0 : ils s’évasent. Étendue : longueur du raccord (1 par défaut).';
  return [r, more];
}

const wrap = (pl) => (/^[a-z_][\w']*$/.test(pl) ? pl : `(${pl})`);

export function loftProfiles(d) {
  const code = d.ctx.codeText(), names = [...code.matchAll(/let%sketch\s+([a-z_][\w']*)/g)].map((m) => m[1]);
  const all = names.map((n) => readSketch(d.ctx, n)).filter((s) => s && s.outlines.length === 1); // un seul contour : lissable
  if (!all.length) { d.ctx.notify('Lissage : terminez d’abord au moins deux esquisses d’un seul contour, chacune sur son plan (une seule suffit pour finir en pointe).', true); return; }
  // Rang d'un profil le long de l'empilement (normale du premier).
  const z = all[0].frame.z, rank = (s) => s.frame.origin.dot(z);
  const free = all.filter((s) => (code.match(new RegExp(`\\b${s.name}\\b`, 'g')) ?? []).length === 1);
  const P = { sel: free.length >= 2 ? [...free].sort((a, b) => rank(a) - rank(b)) : [], smooth: true, start: null, finish: null, tip: 0, op: 'join' };
  // Pointe : hauteur au-delà du dernier profil, dans le sens de l'empilement ; comptée selon z de son plan.
  const up = () => { const b = P.sel[P.sel.length - 1], a = P.sel[P.sel.length - 2]; return P.tip * (a && b.frame.origin.clone().sub(a.frame.origin).dot(b.frame.z) < 0 ? -1 : 1); };
  const enough = () => P.sel.length >= (P.tip ? 1 : 2);
  const list = el('ol', { id: 'loft-profiles', className: 'picklist' });
  const refresh = () => {
    list.replaceChildren(...P.sel.map((s, i) => {
      const up = el('button', { textContent: '↑', title: 'Plus tôt', disabled: i === 0 }), rm = el('button', { textContent: '✕', title: 'Retirer' });
      up.onclick = () => { [P.sel[i - 1], P.sel[i]] = [P.sel[i], P.sel[i - 1]]; refresh(); };
      rm.onclick = () => toggle(s);
      return el('li', {}, el('span', { textContent: s.name }), up, rm);
    }));
    if (!P.sel.length) list.append(el('li', { className: 'hint', textContent: 'Cliquez les profils dans l’ordre, dans la vue ou le navigateur.' }));
    for (const s of all) d.ctx.showSketch(s.name, s.sk, P.sel.includes(s));
    const g = new THREE.Group(), last = P.sel[P.sel.length - 1];
    if (P.sel.length >= 2) g.add(loftPreview(P.sel.map((s) => ({ frame: s.frame, outline: s.outlines[0] })), P.smooth, P.smooth ? P : {}));
    if (P.tip && last) g.add(pointPreview(last.frame, last.outlines[0], up()));
    d.setPreview(g.children.length ? g : null, { join: 0x2ecc71, cut: 0xe74c3c, intersect: 0x3d8bff }[P.op]);
  };
  const toggle = (s) => { const i = P.sel.indexOf(s); if (i >= 0) P.sel.splice(i, 1); else P.sel.push(s); refresh(); };
  const ends = [el('div', { id: 'loft-start' }, ...takeoffRow('Départ', (t) => { P.start = t; refresh(); })), el('div', { id: 'loft-finish' }, ...takeoffRow('Arrivée', (t) => { P.finish = t; refresh(); }))];
  d.open('LISSAGE', [
    row('Profils', el('span', { className: 'hint', textContent: 'clic : ajouter ou retirer' })), list,
    row('Flancs', choice({ smooth: 'Lisses', ruled: 'Réglés (arête à chaque profil)' }, 'smooth', (v) => { P.smooth = v === 'smooth'; ends.forEach((r) => { r.hidden = !P.smooth; }); refresh(); })),
    ...ends,
    row('Pointe', num(0, (v) => { P.tip = v; refresh(); }), el('span', { className: 'unit', textContent: 'mm au-delà du dernier profil' })),
    row('Opération', d.ctx.isEmpty() ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; refresh(); })),
  ], {
    key: 'loft-profiles',
    ok: () => {
      if (!enough()) { d.ctx.notify('Lissage : choisissez au moins deux profils, ou un seul avec une pointe.', true); return false; }
      const n = d.ctx.nextIndex(), name = `lissage${n}`;
      const last = P.sel[P.sel.length - 1], h = up(), tip = P.tip ? `Cad_parts.Swept.point ~h:${lit(h)} ${wrap(last.plane)} ${last.name}` : '';
      const loft = `Shape.loft${P.smooth ? (P.sel.length > 2 ? ' ~smooth:true' : '') + takeoffCode('start', P.start) + takeoffCode('finish', P.finish) : ''}\n      [ ${P.sel.map((s) => `(${wrap(s.plane)}, ${s.name})`).join(';\n        ')} ]`;
      d.ctx.insert(`  let%feat ${name} =\n    ${!tip ? loft : P.sel.length < 2 ? tip : `Shape.(${loft}\n    + ${tip})`}\n  in\n`, name, P.op, n);
    },
  });
  d.canvasClick = (e) => { const s = pickSketch(d.ctx.viewport, e, all); if (s) toggle(s); return true; };
  d.sketchPick = (name) => { const s = all.find((x) => x.name === name); if (s) toggle(s); else d.ctx.notify(`« ${name} » : un seul contour fermé est nécessaire pour un lissage.`, true); return true; };
  d.ctx.onCloseExtra = () => { for (const s of all) if (!free.includes(s)) d.ctx.hideSketch(s.name); else d.ctx.showSketch(s.name, s.sk); };
  refresh();
}

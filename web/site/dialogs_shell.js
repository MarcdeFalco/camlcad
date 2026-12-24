// Coque (Black Book ch. 6, Shell ; ch. 9, Thicken) d'un corps quelconque : on clique les faces
// planes à ouvrir, on donne l'épaisseur. Le vide (Shape.cavity) est retranché du résultat : avec
// « évider seulement ce corps », les ajouts restent pleins et sont coupés à la paroi (l'anse
// d'une cruche), ce que Fusion demande de faire avec Trim.
import { el } from './timeline.js';
import { num, choice, row } from './dialogs.js';
import { faceSketch } from './planes.js';
import { designation } from './face_names.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };

// « Dessus de boite1 » plutôt que « face 2 de boite1 » : d'après la normale, dans les vues du cube.
const SIDES = [['Droite', 1, 0, 0], ['Gauche', -1, 0, 0], ['Arrière', 0, 1, 0], ['Avant', 0, -1, 0], ['Dessus', 0, 0, 1], ['Dessous', 0, 0, -1]];
const faceName = (n, ref) => `${SIDES.find(([, x, y, z]) => n.x * x + n.y * y + n.z * z > 0.99)?.[0] ?? 'Face inclinée'}${ref ? ` (${ref[0]})` : ''}`;

// face : face plane déjà cliquée ; feat : feature choisie dans la frise (son dessus est ouvert d'office).
export function shellDialog(d, { face, feat }) {
  const vp = d.ctx.viewport, journal = d.ctx.journal();
  if (!vp.part) { d.ctx.notify('Coque : pas encore de pièce.', true); return; }
  const P = { t: 2, body: feat ? feat.name : '' }, open = []; // open : { code, label, mesh }
  const list = el('ul', { id: 'shell-faces', className: 'picklist' });
  const drop = (o) => { if (o.mesh) { vp.scene.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh.material.dispose(); } open.splice(open.indexOf(o), 1); refresh(); };
  const refresh = () => {
    list.replaceChildren(...open.map((o) => { const rm = el('button', { textContent: '✕', title: 'Refermer cette face' }); rm.onclick = () => drop(o); return el('li', {}, el('span', { textContent: o.label }), rm); }));
    if (!open.length) list.append(el('li', { className: 'hint', textContent: 'Aucune : vide intérieur fermé. Cliquez les faces planes à ouvrir.' }));
  };
  const toggle = (f) => {
    const s = faceSketch(journal, f), had = open.find((o) => o.code === s.code);
    if (had) { drop(had); return; }
    const m = d.ctx.mesh(), V = m.vertices, T = m.triangles;
    const mesh = vp.faceOverlay(f.tris.flatMap((t) => [0, 1, 2].flatMap((k) => { const i = T[3 * t + k]; return [V[3 * i], V[3 * i + 1], V[3 * i + 2]]; })));
    open.push({ code: s.code, label: faceName(f.frame.z, s.ref), mesh }); refresh();
  };
  // Corps à évider seul : les features qui ajoutent de la matière.
  const cutBy = new Set(journal.features.filter((r) => r.op === 'difference').flatMap((r) => r.deps.slice(1)));
  const bodies = journal.features.filter((f) => !f.suppressed && !cutBy.has(f.id) && !/^resultat\d+$/.test(f.name)).map((f) => f.name);
  if (P.body && !bodies.includes(P.body)) P.body = '';
  if (bodies.length < 2) P.body = '';
  d.open(feat ? `COQUE · ${feat.name}` : 'COQUE', [
    row('Épaisseur', num(P.t, (v) => { P.t = v; }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Faces ouvertes', el('span', { className: 'hint', textContent: 'clic : ouvrir ou refermer' })), list,
    ...(bodies.length > 1 ? [row('Évider', choice({ '': 'Toute la pièce', ...Object.fromEntries(bodies.map((n) => [n, `${n} seul`])) }, P.body, (v) => { P.body = v; }))] : []),
  ], {
    key: 'shell',
    ok: () => {
      if (!(P.t > 0)) return false;
      const n = d.ctx.nextIndex(), name = `coque${n}`, all = d.ctx.resultExpr();
      const body = P.body || (/^[a-z_][\w']*$/.test(all) ? all : `(${all})`);
      d.ctx.insert(`  let%feat ${name} =\n    Shape.cavity ~t:${lit(P.t)} ~openings:[ ${open.map((o) => o.code).join('; ')} ] ${body}\n  in\n`, name, 'cut', n);
      if (!open.length) d.ctx.notify('Pièce creuse, sans ouverture : vue de dehors, rien ne change. « Coupe » montre le vide.');
    },
  });
  d.canvasClick = (e) => { const f = d.ctx.faceAt(e); if (f) toggle(f); return !!f; };
  d.ctx.onCloseExtra = () => { for (const o of [...open]) if (o.mesh) { vp.scene.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh.material.dispose(); } };
  if (face) toggle(face);
  else if (feat) { // le dessus de la feature : sa face plane la plus haute, tournée vers le haut
    const k = (feat.faces ?? []).reduce((b, a, i) => (a[2] > 0.99 && designation(feat, i) && (b < 0 || a[5] > feat.faces[b][5]) ? i : b), -1);
    if (k >= 0) { const r = designation(feat, k); open.push({ code: `Face.${r.on} ${feat.name} ${r.arg}`, label: `Dessus (${feat.name})` }); refresh(); }
  }
  refresh();
}

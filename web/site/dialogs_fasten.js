// Assembler des pièces imprimées (Black Book ch. 4, Boss) : bossages de vissage posés sur une
// face plane cliquée. La géométrie est dans Cad_parts.Boss ; le code écrit suit la face.
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row } from './dialogs.js';
import { faceSketch, faceRepere } from './planes.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
const mm = () => el('span', { className: 'unit', textContent: 'mm' });
const r2 = (x) => Math.round(x * 100) / 100 + 0;

// Trous, comme Cad_parts.Boss.hole (l'aperçu et le diamètre affiché ; le code appelle la bibliothèque).
const HOLES = { Tap: { 2: 1.6, 2.5: 2.05, 3: 2.5, 4: 3.3, 5: 4.2, 6: 5 }, Insert: { 2: 3.2, 3: 4, 4: 5.6, 5: 6.4, 6: 8 }, Clearance: { 2: 2.4, 2.5: 2.9, 3: 3.4, 4: 4.5, 5: 5.5, 6: 6.6 } };
const FITS = { Tap: 'Vis dans le plastique', Insert: 'Insert posé à chaud', Clearance: 'Passage libre' };

// Emplacements sur une face : un point (u, v) du repère écrit, ou ses symétriques par rapport au
// centre de la face (les quatre coins d'un boîtier d'un seul geste). refresh() : aperçu à refaire.
export function facePlaces(face, loops, fs, point, refresh) {
  const R = faceRepere(face, fs), F = fs.ref ? fs.frame : face.frame, o = point.clone().sub(F.origin);
  const pts = loops[0].map(R.to), mid = (k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2, c = { x: mid('x'), y: mid('y') };
  const half = (x) => Math.round(x * 2) / 2, P = { x: half(o.dot(F.x)), y: half(o.dot(F.y)), rep: 'one' };
  const n = (k) => Object.assign(num(P[k], (v) => { P[k] = v; refresh(); }), { id: `place-${k}`, title: k });
  return {
    frame: F, code: R.code,
    rows: [row('Position x, y', n('x'), n('y'), mm()),
      row('Répéter', choice({ one: 'Une fois', x: '2, symétriques en x', y: '2, symétriques en y', four: '4 coins' }, P.rep, (v) => { P.rep = v; refresh(); }))],
    list() {
      const X = r2(2 * c.x - P.x), Y = r2(2 * c.y - P.y), a = [P.x, P.y];
      return { one: [a], x: [a, [X, P.y]], y: [a, [P.x, Y]], four: [a, [X, P.y], [X, Y], [P.x, Y]] }[P.rep];
    },
  };
}

// Objet three.js posé dans un repère.
function placed(g, f) { g.matrixAutoUpdate = false; g.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin); return g; }

export function bossDialog(d, point, face, loops) {
  if (!loops.length) { d.ctx.notify('Face sans contour lisible.', true); return; }
  const P = { fit: 'Tap', d: 3, h: 10, wall: 3, depth: 0, ribs: 0 };
  const info = el('span', { className: 'hint', id: 'boss-info' });
  const hole = () => HOLES[P.fit][P.d], ready = () => hole() && P.h > 0 && P.wall > 0;
  const preview = () => {
    info.textContent = hole() ? `trou Ø${hole()}, fût Ø${r2(hole() + 2 * P.wall)}` : 'pas d’insert courant dans cette taille';
    if (!ready()) { d.setPreview(null); return; }
    const g = new THREE.Group(), r = hole() / 2 + P.wall, ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, 2 * Math.PI);
    const drill = new THREE.Path(); drill.absarc(0, 0, hole() / 2, 0, 2 * Math.PI); ring.holes.push(drill);
    const x0 = r - P.wall / 2, t = 0.6 * P.wall, tri = new THREE.Shape([[x0, 0], [r + Math.min(P.h / 2, r), 0], [x0, 0.75 * P.h]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const [x, y] of S.list()) {
      const one = new THREE.Group(); one.position.set(x, y, 0);
      one.add(new THREE.Mesh(new THREE.ExtrudeGeometry(ring, { depth: P.h, bevelEnabled: false, curveSegments: 24 })));
      for (let k = 0; k < P.ribs; k++) {
        const geo = new THREE.ExtrudeGeometry(tri, { depth: t, bevelEnabled: false }); geo.translate(0, 0, -t / 2); geo.rotateX(Math.PI / 2); geo.rotateZ((2 * Math.PI * k) / P.ribs);
        one.add(new THREE.Mesh(geo));
      }
      g.add(one);
    }
    d.setPreview(placed(g, S.frame));
  };
  const S = facePlaces(face, loops, faceSketch(d.ctx.journal(), face), point, () => preview());
  const wallIn = num(P.wall, (v) => { P.wall = v; preview(); }, { min: 0 });
  d.open('BOSSAGE DE VISSAGE', [
    row('Vis', choice({ 2: 'M2', 2.5: 'M2.5', 3: 'M3', 4: 'M4', 5: 'M5', 6: 'M6' }, P.d, (v) => { P.d = P.wall = Number(v); wallIn.value = v; preview(); })),
    row('Trou', choice(FITS, P.fit, (v) => { P.fit = v; preview(); })), info,
    row('Hauteur', num(P.h, (v) => { P.h = v; preview(); }, { min: 0 }), mm()),
    row('Paroi', wallIn, mm()),
    row('Profondeur', num(P.depth, (v) => { P.depth = v; preview(); }, { min: 0 }), Object.assign(mm(), { textContent: 'mm (0 : tout)' })),
    row('Nervures', num(P.ribs, (v) => { P.ribs = Math.max(0, Math.round(v)); preview(); }, { step: 1, min: 0 })),
    ...S.rows,
  ], {
    key: 'boss',
    ok: () => {
      if (!ready()) { d.ctx.notify(hole() ? 'Bossage : hauteur et paroi strictement positives.' : 'Bossage : pas d’insert courant dans cette taille, choisissez une autre vis.', true); return false; }
      const n = d.ctx.nextIndex(), name = `bossage${n}`;
      const opts = [P.fit === 'Tap' ? '' : `~fit:${P.fit} `, P.wall === P.d ? '' : `~wall:${lit(P.wall)} `, P.depth > 0 && P.depth < P.h ? `~depth:${lit(P.depth)} ` : '', P.ribs ? `~ribs:${P.ribs} ` : ''].join('');
      const at = S.list().map(([x, y]) => `(${litp(x)}, ${litp(y)})`).join('; ');
      d.ctx.insert(`  let%feat ${name} =\n    let fut = Cad_parts.Boss.(post ${opts}~d:${lit(P.d)} ~h:${lit(P.h)} ()) in\n    Shape.(union (List.map (fun (x, y) -> fut |> translate (Geom.V3.v x y 0.)) [ ${at} ])\n           |> place (${S.code}))\n  in\n`, name, 'join', n);
    },
  });
  preview();
}

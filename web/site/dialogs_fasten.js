// Assembler des pièces imprimées (Black Book ch. 4, Boss et Snap Fit) : bossages de vissage et
// clips posés sur une face plane cliquée. La géométrie est dans Cad_parts.Boss et Cad_parts.Snap ;
// le code écrit suit la face.
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row } from './dialogs.js';
import { dims } from './dim_input.js';
import { faceSketch, faceRepere, faceCorners, cornerCode } from './planes.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
const mm = () => el('span', { className: 'unit', textContent: 'mm' });
const r2 = (x) => Math.round(x * 100) / 100 + 0;

// Trous, comme Cad_parts.Boss.hole (l'aperçu et le diamètre affiché ; le code appelle la bibliothèque).
const HOLES = { Tap: { 2: 1.6, 2.5: 2.05, 3: 2.5, 4: 3.3, 5: 4.2, 6: 5 }, Insert: { 2: 3.2, 3: 4, 4: 5.6, 5: 6.4, 6: 8 }, Clearance: { 2: 2.4, 2.5: 2.9, 3: 3.4, 4: 4.5, 5: 5.5, 6: 6.6 } };
const FITS = { Tap: 'Vis dans le plastique', Insert: 'Insert posé à chaud', Clearance: 'Passage libre' };

// Emplacements sur une face : un point (u, v) du repère écrit, ou ses symétriques par rapport au
// centre de la face (les quatre coins d'un boîtier d'un seul geste) : [x, y, i], i le côté dont il est l'image
// (0 : lui-même ; 1 : en x ; 2 : en x et y ; 3 : en y). codes() : les mêmes, écrits par rapport
// aux bords de la face quand ils sont connus : les coins suivent une pièce qui s'élargit.
// refresh() : aperçu à refaire.
export function facePlaces(journal, face, loops, fs, point, refresh) {
  const R = faceRepere(face, fs), F = fs.ref ? fs.frame : face.frame, o = point.clone().sub(F.origin);
  const pts = loops[0].map(R.to), ends = (k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))], E = { x: ends('x'), y: ends('y') }, c = { x: (E.x[0] + E.x[1]) / 2, y: (E.y[0] + E.y[1]) / 2 };
  const corners = fs.ref ? faceCorners(journal, fs.code, {}, F) : null;
  const half = (x) => Math.round(x * 2) / 2, P = { x: half(o.dot(F.x)), y: half(o.dot(F.y)), rep: 'one' }, C = dims(P, () => refresh());
  // [cote k, cote de l'image] en code.
  const pair = (k) => {
    const [lo, hi] = E[k], [L, H] = [lo, hi].map((v) => cornerCode(corners, k, v)), known = L && H;
    if (C.any(k)) return [C.code(k), `(${known ? `${L} +. ${H}` : lit(r2(lo + hi))} -. ${C.code(k)})`];
    if (!known) return [litp(P[k]), litp(r2(lo + hi - P[k]))];
    const low = P[k] - lo <= hi - P[k], d = lit(r2(low ? P[k] - lo : hi - P[k]));
    return low ? [`(${L} +. ${d})`, `(${H} -. ${d})`] : [`(${H} -. ${d})`, `(${L} +. ${d})`];
  };
  const n = (k) => Object.assign(C.input(k), { id: `place-${k}`, title: k });
  return {
    frame: F, code: R.code,
    rows: [row('Position x, y', n('x'), n('y'), mm()),
      row('Répéter', choice({ one: 'Une fois', x: '2, symétriques en x', y: '2, symétriques en y', four: '4 coins' }, P.rep, (v) => { P.rep = v; refresh(); }))],
    codes() {
      const mx = ['x', 'four'].includes(P.rep), my = ['y', 'four'].includes(P.rep), [x, X] = mx ? pair('x') : [C.code('x')], [y, Y] = my ? pair('y') : [C.code('y')];
      return this.list().map(([, , i]) => [i === 1 || i === 2 ? X : x, i >= 2 ? Y : y, i]);
    },
    list() {
      const X = r2(2 * c.x - P.x), Y = r2(2 * c.y - P.y), a = [[P.x, P.y, 0], [X, P.y, 1], [X, Y, 2], [P.x, Y, 3]];
      return { one: [0], x: [0, 1], y: [0, 3], four: [0, 1, 2, 3] }[P.rep].map((i) => a[i]);
    },
  };
}

// Objet three.js posé dans un repère.
function placed(g, f) { g.matrixAutoUpdate = false; g.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin); return g; }

export function bossDialog(d, point, face, loops) {
  if (!loops.length) { d.ctx.notify('Face sans contour lisible.', true); return; }
  const P = { fit: 'Tap', d: 3, h: 10, wall: 3, depth: 0, ribs: 0 }, C = dims(P, () => preview());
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
  const S = facePlaces(d.ctx.journal(), face, loops, faceSketch(d.ctx.journal(), face), point, () => preview());
  const wallIn = C.input('wall', { min: 0 });
  d.open('BOSSAGE DE VISSAGE', [
    row('Vis', choice({ 2: 'M2', 2.5: 'M2.5', 3: 'M3', 4: 'M4', 5: 'M5', 6: 'M6' }, P.d, (v) => { P.d = Number(v); C.set('wall', P.d); wallIn.value = v; preview(); })),
    row('Trou', choice(FITS, P.fit, (v) => { P.fit = v; preview(); })), info,
    row('Hauteur', C.input('h', { min: 0 }), mm()),
    row('Paroi', wallIn, mm()),
    row('Profondeur', C.input('depth', { min: 0 }), Object.assign(mm(), { textContent: 'mm (0 : tout)' })),
    row('Nervures', num(P.ribs, (v) => { P.ribs = Math.max(0, Math.round(v)); preview(); }, { step: 1, min: 0 })),
    ...S.rows,
  ], {
    key: 'boss',
    ok: () => {
      if (!ready()) { d.ctx.notify(hole() ? 'Bossage : hauteur et paroi strictement positives.' : 'Bossage : pas d’insert courant dans cette taille, choisissez une autre vis.', true); return false; }
      const n = d.ctx.nextIndex(), name = `bossage${n}`;
      const opts = [P.fit === 'Tap' ? '' : `~fit:${P.fit} `, P.wall === P.d && !C.any('wall') ? '' : `~wall:${C.code('wall')} `, P.depth > 0 && (P.depth < P.h || C.any('depth', 'h')) ? `~depth:${C.code('depth')} ` : '', P.ribs ? `~ribs:${P.ribs} ` : ''].join('');
      const at = S.codes().map(([x, y]) => `(${x}, ${y})`).join('; ');
      d.ctx.insert(`  let%feat ${name} =\n    let fut = Cad_parts.Boss.(post ${opts}~d:${lit(P.d)} ~h:${C.code('h')} ()) in\n    Shape.(union (List.map (fun (x, y) -> fut |> translate (Geom.V3.v x y 0.)) [ ${at} ])\n           |> place (${S.code}))\n  in\n`, name, 'join', n);
    },
  });
  preview();
}

// Clip (Snap Fit) : crochet sur cette pièce (Joindre), ou logement de mêmes cotes dans l'autre
// (Couper). L'allongement au pied de la lame est affiché, comme Cad_parts.Snap.hook_strain.
export function snapDialog(d, point, face, loops) {
  if (!loops.length) { d.ctx.notify('Face sans contour lisible.', true); return; }
  const P = { side: 'hook', w: 6, l: 15, t: 1.5, d: 1, catch: '45', c: 0.2, deg: 0 }, C = dims(P, () => preview());
  const info = el('span', { className: 'hint', id: 'snap-info' }), rise = () => (P.catch === '90' ? 0 : P.d), free = () => P.l - rise() - 0.5 - P.d * Math.sqrt(3);
  const ready = () => ['w', 'l', 't', 'd'].every((k) => P[k] > 0) && P.c >= 0 && free() >= 2 * P.t;
  // Orientation de chaque exemplaire : la dent, tournée de deg, est l'image de celle du premier.
  const turn = (i) => [P.deg, -P.deg, P.deg + 180, 180 - P.deg][i];
  const preview = () => {
    const e = (150 * P.t * P.d) / free() ** 2;
    info.textContent = !ready() ? 'lame trop courte pour cette dent : allongez le clip' : `allongement au pied : ${e.toFixed(1)} %${e > 2 ? ' (élevé pour du PLA : lame plus longue, plus fine, ou dent plus petite)' : ''}`;
    gapRow.hidden = P.side === 'hook';
    if (!ready()) { d.setPreview(null); return; }
    const y = P.t / 2, z0 = free(), z1 = z0 + rise(), s = P.side === 'hook' ? 1 : -1, g = new THREE.Group();
    const prof = new THREE.Shape([[-y, 0], [y, 0], [y, z0], [y + P.d, z1], [y + P.d, z1 + 0.5], [y, P.l], [-y, P.l]].map(([a, b]) => new THREE.Vector2(a, s * b)));
    for (const [px, py, i] of S.list()) {
      const geo = new THREE.ExtrudeGeometry(prof, { depth: P.w, bevelEnabled: false }); geo.translate(0, 0, -P.w / 2);
      geo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
      geo.rotateZ((turn(i) * Math.PI) / 180); geo.translate(px, py, 0); g.add(new THREE.Mesh(geo));
    }
    d.setPreview(placed(g, S.frame), P.side === 'hook' ? 0x2ecc71 : 0xe74c3c);
  };
  const S = facePlaces(d.ctx.journal(), face, loops, faceSketch(d.ctx.journal(), face), point, () => preview());
  const dim = (k) => C.input(k, { min: 0 }), gapRow = row('Jeu', dim('c'), mm());
  d.open('CLIP D’ASSEMBLAGE', [
    row('Élément', choice({ hook: 'Crochet (joindre)', socket: 'Logement (couper)' }, P.side, (v) => { P.side = v; preview(); })),
    row('Largeur', dim('w'), mm()), row('Longueur', dim('l'), mm()), row('Épaisseur', dim('t'), mm()), row('Dent', dim('d'), mm()),
    row('Retenue', choice({ 45: 'Démontable (45°)', 90: 'Définitive (90°)' }, P.catch, (v) => { P.catch = v; preview(); })),
    gapRow, info,
    row('Orientation', num(P.deg, (v) => { P.deg = v; preview(); }, { step: 90 }), el('span', { className: 'unit', textContent: '°' })),
    ...S.rows,
  ], {
    key: 'snap',
    ok: () => {
      if (!ready()) { d.ctx.notify('Clip : cotes strictement positives, et une lame au moins deux fois plus longue que son épaisseur sous la dent.', true); return false; }
      const n = d.ctx.nextIndex(), hook = P.side === 'hook', name = `${hook ? 'crochet' : 'logement'}${n}`;
      const opts = `${P.catch === '45' ? '' : `~catch:${lit(P.catch)} `}${hook || (P.c === 0.2 && !C.any('c')) ? '' : `~clearance:${C.code('c')} `}`;
      const at = S.codes().map(([x, y, i]) => `(${x}, ${y}, ${litp((((turn(i) % 360) + 360) % 360))})`).join('; ');
      d.ctx.insert(`  let%feat ${name} =\n    let clip = Cad_parts.Snap.(${P.side} ${opts}~w:${C.code('w')} ~l:${C.code('l')} ~t:${C.code('t')} ~d:${C.code('d')} ()) in\n    Shape.(union (List.map (fun (x, y, deg) -> clip |> rotate ~axis:Geom.V3.ez ~deg |> translate (Geom.V3.v x y 0.)) [ ${at} ])\n           |> place (${S.code}))\n  in\n`, name, hook ? 'join' : 'cut', n);
    },
  });
  preview();
}

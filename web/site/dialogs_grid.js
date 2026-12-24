// Motif de trous sur une face (Black Book ch. 4, Geometric Pattern) : grille d'aération,
// allègement. Les emplacements sont ceux de Cad_parts.Grid ; ils sont recalculés ici pour
// l'aperçu. La région est la face cliquée, ou une esquisse terminée posée sur elle.
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row } from './dialogs.js';
import { faceSketch, faceRepere } from './planes.js';
import { readSketch } from './sketch_read.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
const mm = () => el('span', { className: 'unit', textContent: 'mm' });
const SHAPES = { Hex: 'Hexagones', Round: 'Ronds', Square: 'Carrés' };

// Distance signée d'un point au bord d'un contour (négative dedans).
function dist(l, x, y) {
  let c = false, d = Infinity;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const a = l[j], b = l[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(x - a.x - t * dx, y - a.y - t * dy));
    if ((a.y > y) !== (b.y > y) && x < (dx * (y - a.y)) / dy + a.x) c = !c;
  }
  return c ? -d : d;
}
const corners = (shape, s) => (shape === 'Round' ? [] : Array.from({ length: shape === 'Hex' ? 6 : 4 }, (_, k) => { const n = shape === 'Hex' ? 6 : 4, r = s / Math.sqrt(n === 6 ? 3 : 2), t = ((k + 0.5) * 2 * Math.PI) / n; return { x: r * Math.cos(t), y: r * Math.sin(t) }; }));

// Centres des ouvertures (Cad_parts.Grid.centres) dans la région [extérieur, trou…] ; null : trop d'emplacements.
export function gridCentres([outer, ...holes], shape, size, wall, margin) {
  const X = outer.map((p) => p.x), Y = outer.map((p) => p.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const p = size + wall, dy = shape === 'Square' ? p : (p * Math.sqrt(3)) / 2, nx = Math.ceil((x1 - x0) / 2 / p), ny = Math.ceil((y1 - y0) / 2 / dy);
  if ((2 * nx + 1) * (2 * ny + 1) > 5000) return null;
  const cs = corners(shape, size), extra = shape === 'Round' ? size / 2 : 0, pts = [{ x: 0, y: 0 }];
  cs.forEach((a, i) => { const b = cs[(i + 1) % cs.length]; for (let k = 0; k < 8; k++) pts.push({ x: a.x + (k / 8) * (b.x - a.x), y: a.y + (k / 8) * (b.y - a.y) }); });
  const inside = (x, y) => Math.max(dist(outer, x, y), ...holes.map((h) => -dist(h, x, y))) <= 1e-6 - margin - extra, out = [];
  for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
    const x = (x0 + x1) / 2 + (i + (shape !== 'Square' && j % 2 ? 0.5 : 0)) * p, y = (y0 + y1) / 2 + j * dy;
    if (pts.every((q) => inside(x + q.x, y + q.y))) out.push({ x, y });
  }
  return out;
}

// Épaisseur de matière sous un point d'une face, vers l'intérieur (Infinity si rien n'est trouvé).
function thickness(mesh, point, n) {
  const V = mesh.vertices, T = mesh.triangles, ray = new THREE.Ray(point.clone().addScaledVector(n, -1e-3), n.clone().negate()), at = (i) => new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]), q = new THREE.Vector3();
  let best = Infinity;
  for (let t = 0; t < T.length; t += 3) if (ray.intersectTriangle(at(T[t]), at(T[t + 1]), at(T[t + 2]), false, q)) best = Math.min(best, q.distanceTo(point));
  return best;
}

export function gridDialog(d, point, face, loops, mesh) {
  if (!loops.length) { d.ctx.notify('Face sans contour lisible.', true); return; }
  const fs = faceSketch(d.ctx.journal(), face), R = faceRepere(face, fs), n = face.frame.z, th = Math.round(thickness(mesh, point, n) * 100) / 100;
  const deep = Number.isFinite(th) ? th : 5, P = { shape: 'Hex', size: 6, wall: 2, margin: 3, depth: deep, zone: 'face' };
  // Zones : la face, ou une esquisse terminée dans le même plan (un ou plusieurs contours).
  const zones = { face: { label: 'Toute la face', frame: fs.ref ? fs.frame : face.frame, loops: loops.map((l) => l.map(R.to)), place: `(${R.code})` } };
  for (const m of d.ctx.codeText().matchAll(/let%sketch\s+([a-z_][\w']*)/g)) {
    const s = readSketch(d.ctx, m[1]);
    if (!s || !s.outlines.length || Math.abs(s.frame.z.dot(n) - 1) > 1e-6 || Math.abs(s.frame.origin.clone().sub(point).dot(n)) > 1e-2) continue;
    const area = (l) => Math.abs(l.reduce((a, p, i) => { const q = l[(i + 1) % l.length]; return a + p.x * q.y - q.x * p.y; }, 0));
    zones[s.name] = { label: s.name, frame: s.frame, loops: [...s.outlines].sort((a, b) => area(b) - area(a)), place: /^[a-z_][\w']*$/.test(s.plane) ? s.plane : `(${s.plane})`, sketch: s.name };
  }
  const info = el('span', { className: 'hint', id: 'grid-info' });
  let cells = [];
  const valid = () => P.size > 0 && P.wall > 0 && P.margin >= 0 && P.depth > 0;
  const preview = () => {
    const z = zones[P.zone], found = valid() ? gridCentres(z.loops, P.shape, P.size, P.wall, P.margin) : [];
    cells = found ?? [];
    info.textContent = !found ? 'trop d’ouvertures : agrandissez-les' : `${cells.length} ouverture${cells.length > 1 ? 's' : ''}`;
    if (!cells.length) { d.setPreview(null); return; }
    const s = new THREE.Shape(); if (P.shape === 'Round') s.absarc(0, 0, P.size / 2, 0, 2 * Math.PI); else s.setFromPoints(corners(P.shape, P.size).map((p) => new THREE.Vector2(p.x, p.y)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: P.depth + 0.2, bevelEnabled: false, curveSegments: 6 }), g = new THREE.Group();
    for (const c of cells) { const o = new THREE.Mesh(geo); o.position.set(c.x, c.y, -P.depth - 0.1); g.add(o); }
    g.matrixAutoUpdate = false; g.matrix.makeBasis(z.frame.x, z.frame.y, z.frame.z).setPosition(z.frame.origin);
    d.setPreview(g, 0xe74c3c);
  };
  const dim = (k) => num(P[k], (v) => { P[k] = v; preview(); }, { min: 0 });
  d.open('MOTIF DE TROUS', [
    row('Zone', choice(Object.fromEntries(Object.entries(zones).map(([k, z]) => [k, z.label])), 'face', (v) => { P.zone = v; preview(); })),
    row('Ouvertures', choice(SHAPES, P.shape, (v) => { P.shape = v; preview(); })),
    row('Taille', dim('size'), mm()), row('Cloison', dim('wall'), mm()), row('Marge au bord', dim('margin'), mm()),
    row('Profondeur', dim('depth'), mm()), info,
  ], {
    key: 'grid',
    ok: () => {
      if (!cells.length) { d.ctx.notify('Motif : aucune ouverture ne tient dans cette zone avec ces cotes.', true); return false; }
      const n = d.ctx.nextIndex(), name = `motif${n}`, z = zones[P.zone], e = 0.01;
      const poly = (l) => `Profile.polygon [ ${l.map((p) => `Geom.V2.v ${litp(Math.round(p.x * 1e4) / 1e4 + 0)} ${litp(Math.round(p.y * 1e4) / 1e4 + 0)}`).join('; ')} ]`;
      const zone = z.sketch ?? z.loops.slice(1).reduce((acc, l) => `Profile.difference (${acc}) (${poly(l)})`, poly(z.loops[0]));
      const through = P.depth >= th - 1e-6 && Number.isFinite(th), h = P.depth + e + (through ? e : 0), z0 = -(h - e); // débouche : dépasse aussi de l'autre côté
      const kind = P.shape === 'Hex' ? '' : `~shape:${P.shape} `;
      d.ctx.insert(`  let%feat ${name} =\n    let zone = ${zone} in\n    let trous = Cad_parts.Grid.(holes ${kind}~size:${lit(P.size)} ~wall:${lit(P.wall)} ~margin:${lit(P.margin)} zone) in\n    Shape.(extrude ~h:${lit(h)} trous |> translate (Geom.V3.v 0. 0. ${litp(z0)}) |> place ${z.place})\n  in\n`, name, 'cut', n);
    },
  });
  preview();
}

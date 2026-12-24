// Réseau d'une feature (Black Book ch. 4, Rectangular / Circular Pattern, Pattern on Path) : en
// lignes et colonnes, autour d'un axe d'origine ou d'un cylindre cliqué, le long du contour d'une
// esquisse ou d'une face. Un clic sur une copie de l'aperçu l'omet ou la rétablit.
import * as THREE from 'three';
import { el } from './timeline.js';
import { choice, row, OPS } from './dialogs.js';
import { dims } from './dim_input.js';
import { cylinderFace } from './cylinder_face.js';
import { faceLoops, faceRepere, faceSketch } from './planes.js';
import { readPaths } from './sketch_read.js';
import { along, around } from './repeat.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
const at = (x, k) => litp(Math.round(x * k) / k + 0);
const v3 = (v, k = 1e4) => `(Geom.V3.v ${at(v.x, k)} ${at(v.y, k)} ${at(v.z, k)})`;
const v2 = (p) => `Geom.V2.v ${at(p.x, 1e4)} ${at(p.y, 1e4)}`;
const AXES = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, AXIS_CODE = { X: 'Geom.V3.ex', Y: 'Geom.V3.ey', Z: 'Geom.V3.ez' };
const COLOR = { join: 0x2ecc71, cut: 0xe74c3c, intersect: 0x3d8bff };
const unit = (textContent) => el('span', { className: 'unit', textContent });
const code = (s) => (/^[a-z_][\w']*$/.test(s) ? s : `(${s})`);

// `f` : feature répétée ; `geo` : son maillage (aperçu) ; cut : elle sert à couper.
export function pattern(d, f, geo, cut = false) {
  const P = { type: 'rect', dir1: 'X', n1: 3, s1: 10, dir2: 'Y', n2: 1, s2: 10, span: 'step', axis: 'Z', n: 6, angle: 360, sym: false, align: true, spread: 'all', step: 10, op: cut || /^(poche|percage)/.test(f.name) ? 'cut' : 'join' };
  const C = dims(P, () => preview()), whole = { min: 1, read: (v) => Math.max(1, Math.round(v)) };
  const skip = new Set(), axes = Object.fromEntries(Object.keys(AXES).map((k) => [k, { label: `${k} (origine)`, at: new THREE.Vector3(), dir: new THREE.Vector3(...AXES[k]) }]));
  const paths = Object.fromEntries(readPaths(d.ctx).map((p) => [p.name, p]));
  P.path = Object.keys(paths)[0] ?? '';
  if (geo) geo.computeBoundingBox();
  const middle = geo ? geo.boundingBox.getCenter(new THREE.Vector3()) : new THREE.Vector3();
  const from = (p) => { const o = middle.clone().sub(p.frame.origin); return { x: o.dot(p.frame.x), y: o.dot(p.frame.y) }; };
  const gap = (n, s) => (P.span === 'total' ? s / Math.max(1, n - 1) : s); // pas entre deux copies
  // Matrice de chaque copie ; null : au-delà du bout d'un chemin.
  const copies = () => {
    if (P.type === 'circ') return around(axes[P.axis].at, axes[P.axis].dir, P.n, P.angle, P.sym);
    if (P.type === 'path') { const p = paths[P.path]; return p ? along({ ...p, from: from(p), n: P.n, step: P.spread === 'step' && P.step > 0 ? P.step : undefined, align: P.align }) : []; }
    const out = [], c = (n) => (P.sym ? (n - 1) / 2 : 0);
    for (let i = 0; i < P.n1; i++) for (let j = 0; j < P.n2; j++) {
      const t = new THREE.Vector3(...AXES[P.dir1]).multiplyScalar((i - c(P.n1)) * gap(P.n1, P.s1)).addScaledVector(new THREE.Vector3(...AXES[P.dir2]), (j - c(P.n2)) * gap(P.n2, P.s2));
      out.push(new THREE.Matrix4().makeTranslation(t.x, t.y, t.z));
    }
    return out;
  };
  const count = () => (P.type === 'rect' ? P.n1 * P.n2 : P.n);
  // L'original reste dans la pièce quoi qu'il arrive : il ne s'omet pas (sauf copies centrées).
  const fixed = (i) => i === 0 && !(P.sym && P.type !== 'path');
  const chips = el('span', { className: 'chips', title: 'Copies : cliquez-en une ici ou dans la vue pour l’omettre' });
  const toggle = (i) => { if (fixed(i)) return; if (skip.has(i)) skip.delete(i); else skip.add(i); preview(); };
  const omitted = () => [...skip].filter((i) => i < count() && !fixed(i)).sort((a, b) => a - b);
  const preview = () => {
    const g = new THREE.Group(), ms = geo && count() <= 2000 ? copies() : [], off = new Set(omitted());
    ms.forEach((m, i) => { if (!m) return; const o = new THREE.Mesh(geo.clone()); o.applyMatrix4(m); o.userData.copy = i; g.add(o); });
    d.setPreview(g, COLOR[P.op]);
    for (const o of g.children) if (off.has(o.userData.copy)) { o.material.color.set(0x8a94a0); o.material.opacity = 0.12; }
    const n = count();
    chips.replaceChildren(...(n > 60 ? [el('span', { className: 'hint', textContent: 'cliquez les copies dans la vue' })] : Array.from({ length: n }, (_, i) =>
      Object.assign(el('button', { type: 'button', textContent: String(i + 1), className: off.has(i) ? 'off' : '', disabled: fixed(i) || ms[i] === null }), { onclick: () => toggle(i) }))));
  };
  const set = (k, f = (v) => v) => (v) => { P[k] = f(v); preview(); };
  const check = (id, k) => Object.assign(el('input', { type: 'checkbox', id, checked: P[k] }), { onchange: (e) => { P[k] = e.target.checked; preview(); } });
  const reset = (k) => (v) => { P[k] = v; rows(); preview(); };
  const body = el('div');
  const XYZ = { X: 'X', Y: 'Y', Z: 'Z' };
  const rows = () => {
    const S = P.span === 'total' ? 'Étendue' : 'Pas';
    body.replaceChildren(...{
      rect: () => [
        row('Mesure', choice({ step: 'Pas entre deux copies', total: 'Étendue totale' }, P.span, (v) => {
          // Même réseau, coté autrement.
          const k = (n) => (v === 'total' ? Math.max(1, n - 1) : 1 / Math.max(1, n - 1)), r = (x) => Math.round(x * 1e4) / 1e4;
          C.set('s1', r(P.s1 * k(P.n1))); C.set('s2', r(P.s2 * k(P.n2))); reset('span')(v);
        })),
        row('Direction 1', choice(XYZ, P.dir1, set('dir1'))),
        row('Nombre 1', C.input('n1', whole)), row(`${S} 1`, C.input('s1'), unit('mm')),
        row('Direction 2', choice(XYZ, P.dir2, set('dir2'))),
        row('Nombre 2', C.input('n2', whole)), row(`${S} 2`, C.input('s2'), unit('mm')),
        row('Symétrique', check('pattern-sym', 'sym')), // copies centrées sur l'original
      ],
      circ: () => [
        row('Axe', choice(Object.fromEntries(Object.entries(axes).map(([k, a]) => [k, a.label])), P.axis, set('axis'))),
        el('div', { className: 'hint', textContent: 'Ou cliquez un cylindre de la pièce (arbre, trou) : son axe est pris.' }),
        row('Nombre', C.input('n', whole)), row('Angle total', C.input('angle'), unit('°')),
        row('Symétrique', check('pattern-csym', 'sym')),
      ],
      path: () => [
        row('Chemin', Object.keys(paths).length ? choice(Object.fromEntries(Object.entries(paths).map(([k, p]) => [k, p.label])), P.path, set('path')) : el('span', { className: 'hint', textContent: 'à choisir' })),
        el('div', { className: 'hint', textContent: 'Cliquez une face plane pour suivre son contour, ou choisissez une esquisse.' }),
        row('Nombre', C.input('n', whole)),
        row('Répartition', choice({ all: 'Sur tout le chemin', step: 'Pas donné' }, P.spread, reset('spread'))),
        ...(P.spread === 'step' ? [row('Pas', C.input('step', { min: 0 }), unit('mm'))] : []),
        row('Tourne avec le chemin', check('pattern-align', 'align')),
      ],
    }[P.type]());
  };
  d.open(`RÉSEAU · ${f.name}`, [
    row('Type', choice({ rect: 'Rectangulaire', circ: 'Circulaire', path: 'Le long d’un chemin' }, P.type, (v) => { skip.clear(); P.sym = false; reset('type')(v); })),
    body, row('Copies', chips),
    row('Opération', choice(OPS, P.op, set('op'))),
  ], {
    key: 'pattern',
    ok: () => {
      const no = (m) => { d.ctx.notify(m, true); return false; };
      const n = d.ctx.nextIndex(), name = `reseau${n}`, off = omitted(), sk = off.length ? `~skip:[ ${off.join('; ')} ] ` : '';
      let expr;
      if (P.type === 'rect') {
        const [a, b] = [AXES[P.dir1], AXES[P.dir2]];
        const N = (k) => C.count(k), vary = (k) => C.any(k); // nombre donné par un paramètre : tout s'écrit avec lui
        const ix = (v, k) => (P.sym && (P[k] > 1 || vary(k)) ? `(float ${v} -. ${vary(k) ? `(float (${N(k)} - 1) /. 2.)` : lit((P[k] - 1) / 2)})` : `float ${v}`);
        const term = (v, k, s) => `${ix(v, k)} *. ${C.code(s)}${P.span !== 'total' ? '' : vary(k) ? ` /. float (max 1 (${N(k)} - 1))` : P[k] > 2 ? ` /. ${lit(P[k] - 1)}` : ''}`;
        const comp = (k) => [a[k] ? term('i', 'n1', 's1') : '', b[k] ? term('j', 'n2', 's2') : ''].filter(Boolean).join(' +. ') || '0.';
        const list = `List.concat (List.init ${N('n1')} (fun i -> List.init ${N('n2')} (fun j ->\n      ${f.name} |> translate (Geom.V3.v (${comp(0)}) (${comp(1)}) (${comp(2)})))))`;
        expr = `Shape.(union (${off.length ? `List.filteri (fun k _ -> not (List.mem k [ ${off.join('; ')} ])) (${list})` : list}))`;
      } else if (P.type === 'circ') {
        const A = axes[P.axis], c0 = P.sym && P.angle < 360 ? (P.n - 1) / 2 : 0, step = P.angle >= 360 ? 360 / P.n : P.angle / Math.max(1, P.n - 1);
        if (AXIS_CODE[P.axis] && !off.length && !C.any('n', 'angle')) expr = `Shape.(union (List.init ${P.n} (fun i -> ${f.name} |> rotate ~axis:${AXIS_CODE[P.axis]} ~deg:(${c0 ? `(float i -. ${lit(c0)})` : 'float i'} *. ${lit(step)}))))`;
        else expr = `Cad_parts.Repeat.around ${P.angle >= 360 && !C.any('angle') ? '' : `~deg:${C.code('angle')} `}${c0 ? '~center:true ' : ''}${sk}~at:${v3(A.at)} ~axis:${AXIS_CODE[P.axis] ?? v3(A.dir, 1e6)} ~n:${C.count('n')} ${f.name}`;
      } else {
        const p = paths[P.path];
        if (!geo) return no('Réseau : la géométrie de cette étape n’est pas encore calculée, recommencez.');
        if (!p) return no('Réseau : choisissez le chemin, une esquisse ou une face plane.');
        if (P.spread === 'step' && !(P.step > 0)) return no('Réseau : le pas doit être positif.');
        expr = `Cad_parts.Repeat.(along ${P.align ? '~align:true ' : ''}${p.closed ? '~closed:true ' : ''}${P.spread === 'step' ? `~step:${C.code('step')} ` : ''}${sk}~from:(${v2(from(p))}) ~n:${C.count('n')} ${code(p.plane)}\n      ${p.sketch ? `(outline ${p.sketch})` : `[ ${p.path.map(v2).join('; ')} ]`} ${f.name})`;
      }
      d.ctx.insert(`  let%feat ${name} =\n    ${expr}\n  in\n`, name, P.op, n);
    },
  });
  // Clic dans la vue : une copie de l'aperçu, sinon le cylindre (axe) ou la face (chemin) visés.
  d.canvasClick = (e) => {
    const r = d.ctx.viewport.ray(e), part = d.ctx.part(), hit = part && r.intersectObject(part)[0], c = d.preview && r.intersectObject(d.preview, true)[0];
    // La pièce est translucide : une copie vue au travers se clique aussi, une fois l'axe ou la face choisis.
    const chosen = P.type === 'rect' || (P.type === 'circ' ? P.axis === 'part' : P.path === 'face');
    if (c && !fixed(c.object.userData.copy) && (chosen || !hit || c.distance < hit.distance + 0.5)) { toggle(c.object.userData.copy); return true; }
    if (hit && P.type === 'circ') {
      const y = cylinderFace(d.ctx.mesh(), hit.faceIndex);
      if (!y) { d.ctx.notify('Réseau : cette face n’est pas un cylindre.', true); return true; }
      axes.part = { label: `Cylindre Ø${Math.round(y.r * 200) / 100}`, at: y.center, dir: y.axis }; reset('axis')('part');
    } else if (P.type === 'path') {
      const face = d.ctx.faceAt(e);
      if (!face) return true;
      const fs = faceSketch(d.ctx.journal(), face), R = faceRepere(face, fs), l = faceLoops(d.ctx.mesh(), face)[0];
      if (!l) { d.ctx.notify('Face sans contour lisible.', true); return true; }
      paths.face = { label: 'Contour de la face', frame: fs.ref ? fs.frame : face.frame, plane: R.code, path: l.map(R.to), closed: true }; reset('path')('face');
    }
    return true;
  };
  rows(); preview();
}

// Features tirées d'une esquisse par ses lignes ouvertes (Black Book ch. 4) : nervure, tuyau.
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row, BODY_OPS } from './dialogs.js';
import { dims } from './dim_input.js';
import { sketchPlane, prepareEdit } from './sketch_parse.js';
import { readSketch } from './sketch_read.js';
import { loftPreview, sweepSections, sweptPreview } from './loft_preview.js';
import { section, sweptRegion, ribSide, touches } from './rib_plane.js';
import { bodyFeature, meetRef } from './round_names.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));

// Nervure (ch. 4, Rib) : chaque ligne ouverte de l'esquisse, épaissie de t (centrée sur la
// ligne) et extrudée de h le long de la normale du plan ; Joindre par défaut. Si le plan coupe
// la pièce : d'office, la région entre la ligne et la pièce, épaissie de part et d'autre du plan
// (Shape.rib, recalculée quand la pièce change).
export function rib(d, sk, back) {
  const P = { t: 2, h: 5, flip: false, op: 'join' }, C = dims(P, () => preview());
  const f = sk.frame;
  // Dans le plan, jusqu'à la pièce (la nervure d'un modeleur, ligne tracée dans un plan qui
  // coupe la pièce) : région entre la ligne et la coupe, épaissie de part et d'autre du plan.
  const segs = section(d.ctx.part?.(), f);
  const regions = (flip) => sk.ribs.map(([a, b]) => sweptRegion(segs, a, b, ribSide(segs, a, b) * (flip ? -1 : 1)));
  const inPlane = () => P.mode === 'plane' && regions(P.flip).every(Boolean);
  P.mode = segs.length && regions(false).every(Boolean) ? 'plane' : 'wall';
  if (P.mode === 'plane') P.t = 5;
  const preview = () => {
    const g = new THREE.Group();
    if (inPlane()) for (const poly of regions(P.flip)) {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x, p.y))), { depth: P.t, bevelEnabled: false }));
      m.position.z = -P.t / 2; g.add(m);
    }
    else for (const [a, b] of sk.ribs) {
      const L = Math.hypot(b.x - a.x, b.y - a.y), m = new THREE.Mesh(new THREE.BoxGeometry(L, P.t, P.h));
      m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, P.flip ? -P.h / 2 : P.h / 2); m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); g.add(m);
    }
    g.matrixAutoUpdate = false; g.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin);
    d.setPreview(g, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
    hRow.hidden = P.mode === 'plane';
  };
  const tIn = C.input('t', { min: 0 });
  const hRow = row('Hauteur', C.input('h', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' }));
  d.open('NERVURE', [
    row('Chemins', el('span', { className: 'hint', textContent: `${sk.ribs.length} ligne(s) ouverte(s)` })),
    ...(segs.length ? [row('Étendue', choice({ plane: 'Jusqu’à la pièce (dans le plan)', wall: 'Hauteur (mur sur le plan)' }, P.mode, (v) => { P.mode = v; preview(); }))] : []),
    row('Épaisseur', tIn, el('span', { className: 'unit', textContent: 'mm' })),
    hRow,
    row('Côté opposé', Object.assign(el('input', { type: 'checkbox' }), { onchange: (e) => { P.flip = e.target.checked; preview(); } })),
    row('Opération', d.ctx.isEmpty() ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; preview(); })),
  ], {
    key: 'rib', cancel: back,
    ok: () => {
      if (!(P.t > 0 && (P.mode === 'plane' || P.h > 0))) return false;
      if (P.mode === 'plane' && !inPlane()) { d.ctx.notify?.('Nervure : la ligne et la pièce ne ferment pas de région de ce côté.', true); return false; }
      const n = d.ctx.nextIndex(), name = `nervure${n}`, r = (x) => litp(Math.round(x * 100) / 100 + 0);
      const pl = /^[a-z_][\w']*$/.test(sk.planeCode) ? sk.planeCode : `(${sk.planeCode})`;
      if (P.mode === 'plane') {
        const all = d.ctx.resultExpr(), body = /^[a-z_][\w']*$/.test(all) ? all : `(${all})`, ft = bodyFeature(d.ctx);
        // Bouts : coin de la coupe (croisement de deux faces), point coté de l'esquisse, sinon nombres.
        const dimmed = sk.desc?.constraints.some((k) => k.expr), index = (p) => sk.desc.points.findIndex((q) => Math.hypot(q[0] - p.x, q[1] - p.y) < 1e-6);
        let used = false;
        const end = (p) => {
          const m = meetRef(ft, f, p), i = dimmed ? index(p) : -1;
          if (m) return `(Face.meet ${pl} ${ft.name} ${m})`;
          if (i >= 0 && !sk.desc.points[i][2]) { used = true; return `p.(${i})`; }
          return `(Geom.V2.v ${r(p.x)} ${r(p.y)})`;
        };
        const code = sk.ribs.map(([a, b]) => {
          const [from, upto] = ribSide(segs, a, b) * (P.flip ? -1 : 1) > 0 ? [a, b] : [b, a], ends = [end(from), end(upto)]; // la pièce est à gauche
          const extend = touches(segs, a, b) && touches(segs, b, a) && !ends.every((e) => e.startsWith('(Face.meet')) ? '~extend:true ' : '';
          return `rib ${extend}~t:${C.code('t')} ~on:${pl} ~from:${ends[0]} ~upto:${ends[1]} ${body}`;
        });
        // Points fixes de l'esquisse posés sur un coin de la pièce : ils le suivent. S'il n'y a pas d'autre
        // appui, les points libres partent aussi de ce coin (une direction non cotée reste celle du dessin).
        const drawn = () => {
          const pts = sk.desc.points, coins = new Map(pts.flatMap(([x, y, fixed], i) => { const m = fixed && meetRef(ft, f, { x, y }); return m ? [[i, m]] : []; }));
          const base = coins.size && pts.every((q, i) => !q[2] || coins.has(i)) ? [...coins.keys()][0] : -1;
          const put = (c, i, x, y) => c.replace(new RegExp(`(\\bp${i} = Sketch\\.point(?: ~fixed:true)?) \\S+ \\S+`), `$1 ${x} ${y}`);
          const from = (axis, v, v0) => `(coin${base}.Geom.V2.${axis} +. ${r(v - v0)})`;
          const code = pts.reduce((c, [x, y], i) => (coins.has(i) ? put(c, i, `coin${i}.Geom.V2.x`, `coin${i}.Geom.V2.y`)
            : base >= 0 ? put(c, i, from('x', x, pts[base][0]), from('y', y, pts[base][1])) : c), sk.code.trimEnd());
          return { code, coins: [...coins].map(([i, m]) => `    let coin${i} = Face.meet ${pl} ${ft.name} ${m} in\n`).join('') };
        };
        const w = used && drawn();
        const points = used ? `${w.coins}    let p = Sketch.points (\n${w.code}) in\n` : '';
        d.ctx.insert(`  let%feat ${name} =\n${points}    Shape.(${code.length > 1 ? `union [ ${code.join(';\n      ')} ]` : code[0]})\n  in\n`, name, P.op, n);
        return;
      }
      const segs3 = sk.ribs.map(([a, b]) => {
        const L = Math.hypot(b.x - a.x, b.y - a.y), deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
        return `cube (Geom.V3.v ${r(L)} ${C.code('t')} ${C.code('h')}) |> translate (Geom.V3.v 0. ${C.of('t', (t) => -t / 2, (t) => `-. ${t} /. 2.`)} ${P.flip ? C.of('h', (h) => -h, (h) => `-. ${h}`) : '0.'}) |> rotate ~axis:Geom.V3.ez ~deg:${r(deg)} |> translate (Geom.V3.v ${r(a.x)} ${r(a.y)} 0.)`;
      });
      d.ctx.insert(`  let%feat ${name} =\n    Shape.(union [ ${segs3.join(';\n      ')} ] |> place ${pl})\n  in\n`, name, P.op, n);
    },
  });
  preview();
}

// Tuyau (ch. 4, Pipe) le long des lignes ouvertes de l'esquisse (chemin plan) : cylindres sur
// les segments, sphères aux sommets (coudes arrondis) ; creux si une paroi est donnée.
const unit = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / L, y: (b.y - a.y) / L }; };
// Segments d'un seul chemin ouvert (deux bouts, pas d'embranchement) : ses points dans l'ordre, ou null.
function chain(segs) {
  const k = (p) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)}`, adj = new Map();
  for (const [a, b] of segs) for (const [p, q] of [[a, b], [b, a]]) { if (!adj.has(k(p))) adj.set(k(p), []); adj.get(k(p)).push(q); }
  const ends = [...adj.entries()].filter(([, l]) => l.length === 1);
  if (ends.length !== 2 || [...adj.values()].some((l) => l.length > 2)) return null;
  let prev = null, cur = segs.flat().find((p) => k(p) === ends[0][0]); const out = [cur];
  while (out.length <= segs.length) { const nx = adj.get(k(cur)).find((q) => !prev || k(q) !== k(prev)); if (!nx) break; prev = cur; cur = nx; out.push(cur); }
  return out.length === segs.length + 1 ? out : null;
}

// Segments d'un seul contour fermé (chaque nœud relié à deux autres) : ses points dans l'ordre, ou null.
function loopChain(segs) {
  const k = (p) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)}`, adj = new Map();
  for (const [a, b] of segs) for (const [p, q] of [[a, b], [b, a]]) { if (!adj.has(k(p))) adj.set(k(p), []); adj.get(k(p)).push(q); }
  if ([...adj.values()].some((l) => l.length !== 2)) return null;
  let prev = null, cur = segs[0][0]; const out = [];
  for (let i = 0; i < segs.length; i++) { out.push(cur); const nx = adj.get(k(cur)).find((q) => !prev || k(q) !== k(prev)); prev = cur; cur = nx; }
  return k(cur) === k(out[0]) && out.length === segs.length ? out : null;
}
// Contour fermé coupé en deux chemins ouverts, aux milieux de deux côtés opposés.
function halves(cyc) {
  const n = cyc.length, mid = (i) => ({ x: (cyc[i].x + cyc[(i + 1) % n].x) / 2, y: (cyc[i].y + cyc[(i + 1) % n].y) / 2 });
  let i = 0; for (let j = 1; j < n; j++) if (Math.hypot(cyc[(j + 1) % n].x - cyc[j].x, cyc[(j + 1) % n].y - cyc[j].y) > Math.hypot(cyc[(i + 1) % n].x - cyc[i].x, cyc[(i + 1) % n].y - cyc[i].y)) i = j;
  const j = (i + Math.floor(n / 2)) % n, run = (a, b) => { const out = [mid(a)]; for (let t = (a + 1) % n; ; t = (t + 1) % n) { out.push(cyc[t]); if (t === b) break; } out.push(mid(b)); return out; };
  return [run(i, j), run(j, i)];
}

export function pipe(d, sk, back) {
  const P = { r: 3, wall: 0, op: 'join' }, C = dims(P, () => preview());
  const f = sk.frame, key = (p) => `${p.x},${p.y}`, deg = new Map();
  for (const p of sk.ribs.flat()) deg.set(key(p), [p, (deg.get(key(p))?.[1] ?? 0) + 1]);
  // Coudes : sommets partagés par deux segments (les extrémités restent ouvertes).
  const ends = [...deg.values()].filter(([, k]) => k > 1).map(([p]) => p);
  const preview = () => {
    const g = new THREE.Group();
    for (const [a, b] of sk.ribs) {
      const L = Math.hypot(b.x - a.x, b.y - a.y), m = new THREE.Mesh(new THREE.CylinderGeometry(P.r, P.r, L, 24));
      m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, 0); m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2; g.add(m);
    }
    for (const p of ends) { const m = new THREE.Mesh(new THREE.SphereGeometry(P.r, 24, 12)); m.position.set(p.x, p.y, 0); g.add(m); }
    g.matrixAutoUpdate = false; g.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin);
    d.setPreview(g, P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  d.open('TUYAU', [
    row('Chemin', el('span', { className: 'hint', textContent: `${sk.ribs.length} segment(s), ${ends.length} coude(s)` })),
    row('Rayon', C.input('r', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Paroi (0 : plein)', C.input('wall', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Opération', d.ctx.isEmpty() ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; preview(); })),
  ], {
    key: 'pipe', cancel: back,
    ok: () => {
      if (!(P.r > 0) || P.wall >= P.r) return false;
      const n = d.ctx.nextIndex(), name = `tuyau${n}`, r = (x) => litp(Math.round(x * 100) / 100 + 0);
      // Rayons écrits en code : extérieur, et intérieur (rayon moins paroi).
      const R = C.code('r'), Ri = C.any('r', 'wall') ? `(${R} -. ${C.code('wall')})` : r(P.r - P.wall);
      const tube = (rad, ext) => [
        ...sk.ribs.map(([a, b]) => {
          const L = Math.hypot(b.x - a.x, b.y - a.y), deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
          return `cylinder ~r:${rad} ~h:${r(L + 2 * ext)} () |> rotate ~axis:Geom.V3.ey ~deg:90. |> translate (Geom.V3.v ${r(-ext)} 0. 0.) |> rotate ~axis:Geom.V3.ez ~deg:${r(deg)} |> translate (Geom.V3.v ${r(a.x)} ${r(a.y)} 0.)`;
        }),
        ...ends.map((p) => `sphere ~r:${rad} |> translate (Geom.V3.v ${r(p.x)} ${r(p.y)} 0.)`),
      ].join(';\n        ');
      const pl = /^[a-z_][\w']*$/.test(sk.planeCode) ? sk.planeCode : `(${sk.planeCode})`;
      // Chemin d'un seul tenant (lignes et coudes en arc) : balayage du cercle, surface lisse ;
      // sinon réseau de cylindres et de sphères aux nœuds.
      // Contour fermé (maillon) : deux moitiés balayées, qui se recouvrent un peu aux coupures.
      const open1 = chain(sk.ribs), cyc = open1 ? null : loopChain(sk.ribs), paths = open1 ? [open1] : cyc ? halves(cyc) : null, v3 = (p) => `Geom.V3.v ${r(p.x)} ${r(p.y)} 0.`;
      const path = paths && paths[0];
      const sweepOne = (pth, rad, ext) => {
        const q = pth.map((p) => ({ ...p })), n0 = q.length - 1, d0 = unit(q[0], q[1]), d1 = unit(q[n0 - 1], q[n0]);
        q[0] = { x: q[0].x - d0.x * ext, y: q[0].y - d0.y * ext }; q[n0] = { x: q[n0].x + d1.x * ext, y: q[n0].y + d1.y * ext };
        return `sweep (Profile.circle ~r:${rad}) [ ${q.map(v3).join('; ')} ]`;
      };
      const sweep = (rad, ext) => (paths.length === 1 ? sweepOne(paths[0], rad, ext) : `union [ ${paths.map((p) => sweepOne(p, rad, ext + 0.01)).join('; ')} ]`);
      const body = path ? (P.wall > 0 ? `${sweep(R, 0)} - ${sweep(Ri, 0.01)}` : sweep(R, 0))
        : P.wall > 0 ? `union [ ${tube(R, 0)} ] - union [ ${tube(Ri, 0.01)} ]` : `union [ ${tube(R, 0)} ]`;
      d.ctx.insert(`  let%feat ${name} =\n    Shape.((${body}) |> place ${pl})\n  in\n`, name, P.op, n);
    },
  });
  preview();
}

// Perçages aux points (ch. 4, Hole « from sketch points ») : un trou à chaque point isolé de
// l'esquisse, vers l'intérieur de la matière (côté opposé à la normale du plan), Couper.
export function holes(d, sk, back) {
  const P = { dia: 3.4, depth: 10, thru: true };
  const f = sk.frame;
  const preview = () => {
    const g = new THREE.Group(), h = P.thru ? 30 : P.depth;
    for (const p of sk.points) { const m = new THREE.Mesh(new THREE.CylinderGeometry(P.dia / 2, P.dia / 2, h, 24)); m.rotation.x = Math.PI / 2; m.position.set(p.x, p.y, -h / 2); g.add(m); }
    g.matrixAutoUpdate = false; g.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin);
    d.setPreview(g, 0xe74c3c);
  };
  const depth = num(P.depth, (v) => { P.depth = v; preview(); }, { min: 0 }); depth.disabled = true;
  const thru = Object.assign(el('input', { type: 'checkbox', checked: true }), { onchange: (e) => { P.thru = e.target.checked; depth.disabled = P.thru; preview(); } });
  d.open('PERÇAGES AUX POINTS', [
    row('Points', el('span', { className: 'hint', textContent: `${sk.points.length} point(s)` })),
    row('Diamètre', num(P.dia, (v) => { P.dia = v; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    row('Traversant', thru), row('Profondeur', depth, el('span', { className: 'unit', textContent: 'mm' })),
  ], {
    key: 'holes', cancel: back,
    ok: () => {
      if (!(P.dia > 0)) return false;
      const n = d.ctx.nextIndex(), name = `percage${n}`, r = (x) => litp(Math.round(x * 100) / 100 + 0), h = P.thru ? 1000 : P.depth;
      const cyl = sk.points.map((p) => `cylinder ~r:${litp(P.dia / 2)} ~h:${litp(h + 0.01)} () |> translate (Geom.V3.v ${r(p.x)} ${r(p.y)} ${litp(-h)})`);
      const pl = /^[a-z_][\w']*$/.test(sk.planeCode) ? sk.planeCode : `(${sk.planeCode})`;
      d.ctx.insert(`  let%feat ${name} =\n    Shape.(union [ ${cyl.join(';\n      ')} ] |> place ${pl})\n  in\n`, name, 'cut', n);
    },
  });
  preview();
}

// Esquisses du code avec leur plan (« place X » d'une feature, ou « let planN » de esquisseN).
function sketchTargets(d) {
  const code = d.ctx.codeText(), planes = d.ctx.allPlanes();
  return [...code.matchAll(/let%sketch\s+([a-z_][\w']*)/g)].map((m) => m[1]).map((name) => {
    const k = /(\d+)$/.exec(name)?.[1], own = k && new RegExp(`let plan${k} = `).test(code) ? `plan${k}` : null;
    const pl = sketchPlane(code, name, planes)?.code ?? own;
    return pl ? { name, plane: /^[a-z_][\w']*$/.test(pl) ? pl : `(${pl})` } : null;
  }).filter(Boolean);
}
// Esquisse posée seule dans le code (plan compris), sans feature.
const sketchDecl = (sk, n) => `  let plan${n} = ${sk.planeCode} in\n  let%sketch esquisse${n} =\n${sk.code}  in\n`;
export function keep(d, sk) { const n = d.ctx.nextIndex(); d.ctx.insertLets(sketchDecl(sk, n)); d.ctx.showSketch?.(`esquisse${n}`, sk); d.close(); }

// Lissage (ch. 3, Loft) : solide réglé entre le contour de l'esquisse qu'on termine et celui
// d'une esquisse déjà dans le code (Shape.loft), ou esquisse gardée seule pour un lissage à
// venir (dans les deux cas, « let planN = … » la place).
export function loft(d, sk, back) {
  const others = sketchTargets(d);
  const P = { to: others.length ? others[others.length - 1].name : '', op: 'join' };
  const decl = (n) => sketchDecl(sk, n);
  d.open('LISSAGE', [
    others.length
      ? row('Vers l’esquisse', choice(Object.fromEntries(others.map((o) => [o.name, o.name])), P.to, (v) => { P.to = v; }))
      : el('div', { className: 'hint', textContent: 'Aucune autre esquisse : gardez celle-ci, puis dessinez la seconde sur un autre plan.' }),
    row('Opération', d.ctx.isEmpty() ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; })),
    row('Esquisse seule', Object.assign(el('button', { textContent: 'Garder l’esquisse', id: 'loft-keep' }), {
      onclick: () => keep(d, sk),
    })),
  ], {
    key: 'loft', cancel: back,
    ok: () => {
      const o = others.find((x) => x.name === P.to);
      if (!o) return false;
      const n = d.ctx.nextIndex(), name = `lissage${n}`;
      d.ctx.insert(`${decl(n)}  let%feat ${name} = Shape.loft [ (${o.plane}, ${o.name}); (plan${n}, esquisse${n}) ] in\n`, name, P.op, n);
    },
  });
}

// Balayage (ch. 3, Sweep) : le profil d'une esquisse du code suit le chemin formé par les
// lignes et arcs ouverts de l'esquisse qu'on termine (un seul chemin), posé perpendiculaire
// à son départ (Shape.sweep). Le chemin est écrit dans le plan de l'esquisse.
// Segment qui en recouvre un autre (même droite, le contient) : la ligne d'origine d'un congé,
// restée en construction, que l'esquisse relue ne distingue plus du chemin.
const onSeg = (p, [a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / L < 1e-6 && (p.x - a.x) * dx + (p.y - a.y) * dy >= -1e-9 && (p.x - b.x) * -dx + (p.y - b.y) * -dy >= -1e-9; };
const dropCovering = (ribs) => ribs.filter((s, i) => !ribs.some((t, j) => j !== i && onSeg(t[0], s) && onSeg(t[1], s) && Math.hypot(t[1].x - t[0].x, t[1].y - t[0].y) < Math.hypot(s[1].x - s[0].x, s[1].y - s[0].y) - 1e-6));
export function sweep(d, sk, back) {
  const key = (p) => `${Math.round(p.x * 1e6)},${Math.round(p.y * 1e6)}`, adj = new Map(), at = new Map();
  for (const [a, b] of dropCovering(sk.ribs)) for (const [p, q] of [[a, b], [b, a]]) { at.set(key(p), p); adj.set(key(p), [...(adj.get(key(p)) ?? []), key(q)]); }
  const ends = [...adj].filter(([, v]) => v.length === 1).map(([k]) => k);
  if ([...adj.values()].some((v) => v.length > 2) || ends.length !== 2) { d.ctx.notify('Balayage : le chemin doit être d’un seul tenant et ouvert (lignes et arcs bout à bout).', true); back(); return; }
  const path = [ends[0]];
  const nseg = [...adj.values()].reduce((n, v) => n + v.length, 0) / 2;
  while (path.length <= nseg) path.push(adj.get(path[path.length - 1]).find((k) => k !== path[path.length - 2]));
  const pts = path.map((k) => at.get(k));
  const others = sketchTargets(d).filter((o) => o.name !== sk.editing?.name); // pas le chemin lui-même (commande Balayage hors esquisse)
  if (!others.length) { d.ctx.notify('Balayage : gardez d’abord une esquisse de profil (bouton Garder).', true); back(); return; }
  const P = { prof: others[others.length - 1].name, op: 'join', twist: 0, scale: 1, length: null };
  const special = () => P.twist !== 0 || P.scale !== 1 || P.length != null;
  const total = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);
  const f = sk.frame, pts3 = pts.map((p) => f.origin.clone().addScaledVector(f.x, p.x).addScaledVector(f.y, p.y));
  const preview = () => {
    const o = readSketch(d.ctx, P.prof)?.outlines;
    d.setPreview(o?.length !== 1 ? null : special() ? sweptPreview(o[0], pts3, P) : loftPreview(sweepSections(o[0], pts3), false), { join: 0x2ecc71, cut: 0xe74c3c, intersect: 0x3d8bff }[P.op]);
  };
  d.open('BALAYAGE', [
    row('Chemin', el('span', { className: 'hint', textContent: `${pts.length - 1} segment(s)` })),
    row('Profil', choice(Object.fromEntries(others.map((o) => [o.name, o.name])), P.prof, (v) => { P.prof = v; preview(); })),
    el('div', { className: 'hint', textContent: 'Le profil est posé perpendiculairement au départ du chemin.' }),
    el('details', { id: 'sweep-more' }, el('summary', { textContent: 'Plus d’options' }),
      row('Vrillage', num(P.twist, (v) => { P.twist = v; preview(); }), el('span', { className: 'unit', textContent: '°' })),
      row('Échelle à l’arrivée', num(P.scale, (v) => { P.scale = v; preview(); }, { min: 0 })),
      row('Longueur', num(Math.round(total * 100) / 100, (v) => { P.length = v < total - 0.006 ? v : null; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' }))),
    row('Opération', d.ctx.isEmpty() ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; preview(); })),
  ], {
    key: 'sweep', cancel: back,
    ok: () => {
      if (!(P.scale > 0) || (P.length != null && !(P.length > 0))) { d.ctx.notify('Balayage : l’échelle et la longueur doivent être positives.', true); return false; }
      const n = d.ctx.nextIndex(), name = `balayage${n}`;
      const by = special() ? `Cad_parts.Swept.sweep ${P.twist ? `~twist:${litp(P.twist)} ` : ''}${P.scale !== 1 ? `~scale_end:${lit(P.scale)} ` : ''}${P.length != null ? `~length:${lit(P.length)} ` : ''}` : 'Shape.sweep ';
      const list = pts.map((p) => `(${litp(Math.round(p.x * 1000) / 1000 + 0)}, ${litp(Math.round(p.y * 1000) / 1000 + 0)})`).join('; ');
      d.ctx.insert(`  let plan${n} = ${sk.planeCode} in\n  let%feat ${name} =\n    ${by}${P.prof} (List.map (fun (x, y) -> Geom.Frame.apply plan${n} (Geom.V3.v x y 0.)) [ ${list} ])\n  in\n`, name, P.op, n);
    },
  });
  preview();
}

// Balayage hors esquisse (ch. 6) : le chemin est la dernière esquisse sans contour fermé,
// rouverte puis terminée en balayage (edit(nom, 'sweep')) ; le profil se choisit au dialogue.
export function sweepPath(code, planes, params, edit, notify) {
  const n = [...code.matchAll(/let%sketch\s+(\w+)/g)].map((m) => m[1]).reverse().find((k) => {
    const r = prepareEdit(code, k, planes, params);
    return typeof r !== 'string' && !r.data.loops.length && !r.data.circles.length && (r.data.lines.length || r.data.arcs.length);
  });
  if (n) edit(n, 'sweep'); else notify('Balayage : dessinez d’abord le chemin (lignes et arcs ouverts) dans une esquisse, et le profil dans une autre.', true);
}

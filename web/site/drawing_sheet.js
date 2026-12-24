// Mise en plan, la feuille (Black Book ch. 11) : vues posées (de base, projetées et alignées
// sur leur parent en projection européenne, isométriques, coupes), repères de centre, cotes,
// cartouche ; rendu en SVG en mm (A4 ou A3 paysage), à l'échelle de la feuille.
import { viewGeom, ORIENTS, camera, project, center, dot, sub, add, unit } from './drawing_geom.js';
import { snaps, measure, drawDim, rimPoint } from './drawing_dims.js';
import { bomItems, balloonsSVG, tableSVG, esc } from './drawing_bom.js';

export const SCALES = [10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05];
export const scaleText = (s) => (s >= 1 ? `${s}:1` : `1:${Math.round(1 / s)}`);
export const SIZES = { A4: [297, 210], A3: [420, 297] };
const r2 = (x) => Math.round(x * 100) / 100;
const neg = (a) => a.map((x) => -x);

export function newSheet(name) {
  const d = new Date();
  return { size: 'A4', scale: null, views: [], dims: [], next: 1, cuts: 0,
    title: { name, material: 'PLA', author: '', date: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}` } };
}

// Échelle normalisée qui loge la pièce dans environ un tiers de la feuille.
export function autoScale(mesh, size = 'A4') {
  const { size: s } = center(mesh), [W, H] = SIZES[size], big = Math.max(...s);
  return SCALES.find((k) => big * k <= Math.min(W, H) * 0.4) ?? SCALES[SCALES.length - 1];
}

// Vue de base : orientation nommée.
export function baseView(sheet, orient, x, y, style = 'hidden') {
  const o = ORIENTS[orient], v = { id: sheet.next++, orient, eye: o.eye, up: o.up, x, y, style: orient === 'iso' ? 'visible' : style, parent: null, align: null };
  sheet.views.push(v);
  return v;
}

// Vue projetée depuis le parent selon l'endroit visé (feuille : y vers le bas). À droite, la
// vue de gauche (projection européenne) ; en dessous, la vue de dessus ; en diagonale, une
// isométrique tournée vers ce coin.
export function projectedOrient(parent, dx, dy) {
  const c = camera(parent.eye, parent.up), ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax > 2 * ay) return { eye: dx > 0 ? neg(c.r) : c.r, up: c.u, align: 'h' };
  if (ay > 2 * ax) return dy > 0 ? { eye: c.u, up: neg(c.e), align: 'v' } : { eye: neg(c.u), up: c.e, align: 'v' };
  return { eye: unit(add(add(c.e, c.r, Math.sign(dx)), c.u, -Math.sign(dy))), up: c.u, align: null };
}
export function projectedView(sheet, parent, x, y) {
  const o = projectedOrient(parent, x - parent.x, y - parent.y);
  const v = { id: sheet.next++, orient: o.align ? 'projetee' : 'iso', eye: o.eye, up: o.up, x: o.align === 'v' ? parent.x : x, y: o.align === 'h' ? parent.y : y,
    style: o.align ? parent.style : 'visible', parent: parent.id, align: o.align, scale: parent.scale };
  sheet.views.push(v);
  return v;
}

// Coupe : plan passant par le point visé de la vue parent, trait horizontal (vue posée dessous
// ou dessus) ou vertical (à droite ou à gauche) ; la matière côté observateur est ôtée.
export function sectionView(sheet, parent, p3, x, y) {
  const o = projectedOrient(parent, x - parent.x, y - parent.y);
  if (!o.align) return null;
  const label = String.fromCharCode(65 + (sheet.cuts++ % 26));
  const v = { id: sheet.next++, orient: 'coupe', eye: o.eye, up: o.up, x: o.align === 'v' ? parent.x : x, y: o.align === 'h' ? parent.y : y,
    style: 'visible', parent: parent.id, align: o.align, scale: parent.scale, cut: { p0: p3, n: unit(o.eye), label } };
  sheet.views.push(v);
  return v;
}

// Aligne les vues projetées sur leur parent (après un déplacement).
export function align(sheet) {
  for (const v of sheet.views) {
    const p = sheet.views.find((w) => w.id === v.parent);
    if (!p) continue;
    if (v.align === 'h') v.y = p.y;
    if (v.align === 'v') v.x = p.x;
  }
}
export function removeView(sheet, id) {
  const gone = new Set([id]);
  for (let k = 0; k < 3; k++) for (const v of sheet.views) if (gone.has(v.parent)) gone.add(v.id);
  sheet.views = sheet.views.filter((v) => !gone.has(v.id));
  sheet.dims = sheet.dims.filter((d) => !gone.has(d.view));
}

// Géométrie d'une vue, gardée par maillage.
const CACHE = new WeakMap();
export function geomOf(mesh, v) {
  if (!CACHE.has(mesh)) CACHE.set(mesh, new Map());
  const m = CACHE.get(mesh), k = JSON.stringify([v.eye, v.up, v.style, v.cut]);
  if (!m.has(k)) m.set(k, viewGeom(mesh, v.eye, v.up, { hidden: v.style === 'hidden', cut: v.cut }));
  return m.get(k);
}

// Repères de centre : une croix par centre de cercle vu de face ; des centres équidistants
// d'un autre (au moins trois) forment un réseau : cercle primitif en trait mixte et axes.
function centerMarks(g) {
  const cs = g.circles.filter((c) => c.closed || c.sweep > Math.PI), uniq = [];
  for (const c of cs) { const u = uniq.find((o) => Math.hypot(o.c[0] - c.c[0], o.c[1] - c.c[1]) < 1e-3); if (u) u.r = Math.max(u.r, c.r); else uniq.push({ c: c.c, c3: c.c3, r: c.r }); }
  const pattern = [], inPat = new Set();
  for (const O of uniq) {
    const groups = new Map();
    for (const c of uniq) { if (c === O) continue; const d = Math.round(Math.hypot(c.c[0] - O.c[0], c.c[1] - O.c[1]) * 100) / 100; if (!groups.has(d)) groups.set(d, []); groups.get(d).push(c); }
    for (const [d, list] of groups) if (list.length >= 3 && d < O.r) { pattern.push({ O, d, list, c: O.c, c3: O.c3, r: d, closed: true, sweep: 2 * Math.PI, pattern: true }); list.forEach((c) => inPat.add(c)); inPat.add(O); }
  }
  return { uniq, pattern, inPat };
}

// Rendu : SVG de la feuille et, par vue, la géométrie et le passage vue ↔ feuille.
export function render(sheet, mesh, { sel = null, hover = null, preview = '' } = {}) {
  const [W, H] = SIZES[sheet.size], s = sheet.scale ?? autoScale(mesh, sheet.size), C = center(mesh).c;
  align(sheet);
  const out = { views: new Map(), scale: s };
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">\n`;
  svg += `<rect class="paper" x="0" y="0" width="${W}" height="${H}" fill="#fff"/><rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#000" stroke-width="0.5"/>\n`;
  svg += `<defs><pattern id="hach" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2" stroke="#000" stroke-width="0.2"/></pattern></defs>\n`;
  for (const v of sheet.views) {
    const g = geomOf(mesh, v), c0 = project(g.cam, C), vs = v.scale ?? s;
    const toSheet = (x, y) => [v.x + (x - c0[0]) * vs, v.y - (y - c0[1]) * vs];
    const fromSheet = (X, Y) => [(X - v.x) / vs + c0[0], -(Y - v.y) / vs + c0[1]];
    const [a, b] = toSheet(g.box[0], g.box[3]), [c, d] = toSheet(g.box[2], g.box[1]);
    const marks = v.marks ? centerMarks(g) : null;
    if (marks) g.pattern = marks.pattern; else g.pattern = [];
    const info = { v, g, toSheet, fromSheet, rect: [a, b, c, d], S: snaps(g), scale: vs };
    out.views.set(v.id, info);
    const seg = (x) => { const [x1, y1] = toSheet(x[0], x[1]), [x2, y2] = toSheet(x[2], x[3]); return `M${r2(x1)} ${r2(y1)}L${r2(x2)} ${r2(y2)}`; };
    svg += `<g class="view${sel?.view === v.id ? ' sel' : ''}" data-view="${v.id}" data-orient="${v.orient}" fill="none" stroke="#000">`;
    svg += `<rect class="vbox" x="${r2(a - 3)}" y="${r2(b - 3)}" width="${r2(c - a + 6)}" height="${r2(d - b + 6)}" stroke="${sel?.view === v.id ? '#1f6feb' : 'none'}" stroke-width="0.3" stroke-dasharray="2 1"/>`;
    if (g.loops.length) svg += `<path class="hatch" fill="url(#hach)" fill-rule="evenodd" stroke="none" d="${g.loops.map((l) => 'M' + l.map((p) => toSheet(...p).map(r2).join(' ')).join('L') + 'Z').join('')}"/>`;
    if (g.hid.length) svg += `<path class="hidden" stroke-width="0.18" stroke-dasharray="1.5 0.8" d="${g.hid.map(seg).join('')}"/>`;
    if (g.loops.length) svg += `<path class="cutface" stroke-width="0.35" d="${g.loops.map((l) => 'M' + l.map((p) => toSheet(...p).map(r2).join(' ')).join('L') + 'Z').join('')}"/>`;
    svg += `<path class="visible" stroke-width="0.35" stroke-linecap="round" d="${g.vis.map(seg).join('')}"/>`;
    if (marks) svg += marksSVG(marks, toSheet, vs);
    svg += `</g>\n`;
    const lab = [v.cut ? `COUPE ${v.cut.label}-${v.cut.label}` : '', vs !== s ? `ÉCHELLE ${scaleText(vs)}` : ''].filter(Boolean).join(' · ');
    if (lab) svg += `<text class="vlabel" x="${r2((a + c) / 2)}" y="${r2(d + 7)}" font-size="3.5" text-anchor="middle">${lab}</text>\n`;
  }
  // Traits de coupe sur les vues parentes.
  for (const v of sheet.views) {
    if (!v.cut) continue;
    const P = out.views.get(v.parent);
    if (!P) continue;
    const q = project(P.g.cam, v.cut.p0), nd = project(P.g.cam, v.cut.n), t = [-nd[1], nd[0]], [x0, y0, x1, y1] = P.g.box;
    const ts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => (x - q[0]) * t[0] + (y - q[1]) * t[1]), m = 4 / P.scale; // le trait déborde la vue de 4 mm
    const k0 = Math.min(...ts) - m, k1 = Math.max(...ts) + m;
    const e1 = P.toSheet(q[0] + t[0] * k0, q[1] + t[1] * k0), e2 = P.toSheet(q[0] + t[0] * k1, q[1] + t[1] * k1);
    const look = [-nd[0], nd[1]]; // sens du regard, en feuille
    svg += `<g class="cutline" data-cut="${v.cut.label}" stroke="#000" stroke-width="0.25"><line x1="${r2(e1[0])}" y1="${r2(e1[1])}" x2="${r2(e2[0])}" y2="${r2(e2[1])}" stroke-dasharray="6 1 1 1"/>`;
    for (const e of [e1, e2]) svg += `<line x1="${r2(e[0])}" y1="${r2(e[1])}" x2="${r2(e[0] + look[0] * 5)}" y2="${r2(e[1] + look[1] * 5)}" stroke-width="0.35"/>` +
      `<text x="${r2(e[0] + look[0] * 8)}" y="${r2(e[1] + look[1] * 8 + 1.2)}" font-size="3.5" text-anchor="middle" stroke="none">${v.cut.label}</text>`;
    svg += `</g>\n`;
  }
  for (const dim of sheet.dims) {
    const V = out.views.get(dim.view); if (!V) continue;
    const M = measure(dim, V.S, V.g); if (!M) continue;
    dim.value = M.value; dim.text = M.text;
    svg += drawDim(dim, M, V.toSheet, sel?.dim === dim.id) + '\n';
  }
  const BV = sheet.bom && mesh.names && (out.views.get(sheet.bom.view) ?? out.views.values().next().value);
  if (BV) { const rows = bomItems(mesh.names); svg += balloonsSVG(rows, BV) + tableSVG(rows, sheet.bom.x, sheet.bom.y, sheet.title.material); }
  svg += titleBlock(sheet, W, H, s);
  return { svg: svg + preview + (hover ?? '') + `</svg>\n`, ...out };
}

function marksSVG(marks, toSheet, s) {
  let o = `<g class="marks" stroke-width="0.18" stroke-dasharray="4 0.8 0.8 0.8">`;
  const line = (p, q) => { const [x1, y1] = toSheet(...p), [x2, y2] = toSheet(...q); return `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}"/>`; };
  const ext = 2 / s;
  for (const P of marks.pattern) {
    const [cx, cy] = toSheet(...P.c);
    o += `<circle class="pitch" cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(P.d * s)}"/>`;
    for (const c of P.list) { const u = [(c.c[0] - P.c[0]) / P.d, (c.c[1] - P.c[1]) / P.d]; o += line(P.c, [c.c[0] + u[0] * (c.r + ext), c.c[1] + u[1] * (c.r + ext)]); }
  }
  for (const c of marks.uniq) {
    if (marks.inPat.has(c) && !marks.pattern.some((P) => P.O === c)) { // trou du réseau : petite croix
      o += line([c.c[0] - c.r * 0.4, c.c[1]], [c.c[0] + c.r * 0.4, c.c[1]]) + line([c.c[0], c.c[1] - c.r * 0.4], [c.c[0], c.c[1] + c.r * 0.4]);
      continue;
    }
    const R = c.r + ext;
    o += line([c.c[0] - R, c.c[1]], [c.c[0] + R, c.c[1]]) + line([c.c[0], c.c[1] - R], [c.c[0], c.c[1] + R]);
  }
  return o + `</g>`;
}

function titleBlock(sheet, W, H, s) {
  const t = sheet.title, x = W - 10 - 110, y = H - 10 - 28;
  const cell = (cx, cy, w, h, k, v, big) => `<rect x="${cx}" y="${cy}" width="${w}" height="${h}"/><text x="${cx + 1.5}" y="${cy + 3}" font-size="2" stroke="none" fill="#555">${k}</text>` +
    `<text class="tb-${k.toLowerCase()}" x="${cx + 1.5}" y="${cy + h - 2}" font-size="${big ? 5 : 3.2}" stroke="none" fill="#000">${esc(v)}</text>`;
  return `<g class="cartouche" fill="none" stroke="#000" stroke-width="0.35">` + cell(x, y, 110, 12, 'Titre', t.name, true) +
    cell(x, y + 12, 40, 8, 'Matière', t.material) + cell(x + 40, y + 12, 35, 8, 'Échelle', scaleText(s)) + cell(x + 75, y + 12, 35, 8, 'Date', t.date) +
    cell(x, y + 20, 75, 8, 'Auteur', t.author) + cell(x + 75, y + 20, 35, 8, 'Unité', 'mm') +
    // symbole de la projection européenne : tronc de cône vu de face et de gauche
    `<g transform="translate(${x + 93} ${y + 24.5})" stroke-width="0.25"><path d="M-6 -2.2 L-1.5 -1.2 L-1.5 1.2 L-6 2.2 Z"/><circle cx="3" cy="0" r="2.2"/><circle cx="3" cy="0" r="1.1"/></g></g>\n`;
}

// Plan automatique (Fusion : vues de base) : face, dessus, gauche, isométrique, coupe A-A
// par le milieu, cotes d'encombrement ; à l'échelle qui loge le tout.
export function autoSheet(sheet, mesh) {
  const { size: [X, Y, Z] } = center(mesh), [W, H] = SIZES[sheet.size];
  const s = SCALES.find((k) => (X + Y) * k + 60 <= W - 40 && (Z + Y) * k + 50 <= H - 50) ?? SCALES[SCALES.length - 1];
  sheet.scale = s; sheet.views = []; sheet.dims = []; sheet.cuts = 0;
  const gap = 22, fx = 10 + gap + (X * s) / 2, fy = 10 + gap + (Z * s) / 2;
  const f = baseView(sheet, 'face', fx, fy);
  const top = projectedView(sheet, f, fx, fy + (Z * s) / 2 + gap + (Y * s) / 2);
  const left = projectedView(sheet, f, fx + (X * s) / 2 + gap + (Y * s) / 2, fy);
  sectionView(sheet, top, center(mesh).c, left.x, top.y);
  const iso = baseView(sheet, 'iso', W - 10 - 45, H - 10 - 28 - 32), ib = geomOf(mesh, iso).box; // isométrique réduite dans un coin
  iso.scale = SCALES.find((k) => k <= s && (ib[2] - ib[0]) * k <= 80 && (ib[3] - ib[1]) * k <= 50) ?? SCALES[SCALES.length - 1];
  if (iso.scale === s) delete iso.scale;
  const dim = (v, axis) => { // deux sommets extrêmes de la vue, cote sous la vue (largeur) ou à gauche (hauteur)
    const g = geomOf(mesh, v), S = snaps(g); let lo = null, hi = null;
    for (const p of S.all) { const q = project(g.cam, p); if (!lo || q[axis] < lo.q[axis]) lo = { p, q }; if (!hi || q[axis] > hi.q[axis]) hi = { p, q }; }
    if (!lo || hi.q[axis] - lo.q[axis] < 1e-6) return;
    // Bord rond qui atteint l'extrême (à la flèche des facettes près) : la cote va jusqu'au vrai cercle.
    const dir = axis ? g.cam.u : g.cam.r;
    for (const C of S.rims) for (const k of [-1, 1]) {
      const d = dir.map((x) => k * x), p = rimPoint(C, d); if (!p) continue;
      const q = project(g.cam, p), ref = { t: 'x', c3: C.c3, r: C.r, d };
      if (k > 0 && q[axis] > hi.q[axis] - 0.02) hi = { p, q, ref };
      if (k < 0 && q[axis] < lo.q[axis] + 0.02) lo = { p, q, ref };
    }
    const o = 1 - axis, m = (lo.q[o] + hi.q[o]) / 2;
    sheet.dims.push({ id: sheet.next++, view: v.id, refs: [lo.ref ?? { t: 'p', p3: lo.p }, hi.ref ?? { t: 'p', p3: hi.p }], mode: axis ? 'v' : 'h',
      off: axis ? [-((hi.q[0] + lo.q[0]) / 2 - g.box[0]) * s - 9, 0] : [0, (m - g.box[1]) * s + 9] });
  };
  dim(f, 0); dim(f, 1); dim(left, 0);
  return s;
}
export { ORIENTS, dot, sub };

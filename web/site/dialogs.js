// Boîtes de dialogue de commande (à droite de la vue, comme dans un modeleur
// paramétrique) : extrusion, boîte, cylindre, sphère, modification d'une feature,
// paramètres. Un OK écrit le code ; l'aperçu est dessiné par three.js en attendant.
import * as THREE from 'three';
import { el, digits, KIND } from './timeline.js';
import { faceSketch, openAt } from './planes.js';
import { distanceHandle } from './gizmo.js'; import { dimInput, dims } from './dim_input.js'; import { draggable } from './dialog_drag.js';
import { paramName } from './params.js'; import { extrudeMore } from './extrude_more.js'; import { coteLabels, stepKind } from './cote_labels.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(12)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
export const dimCode = (x, v) => (x ? `(${x})` : lit(v)); // cote : expression de paramètres, sinon nombre
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
const v3 = (x, y, z) => `(Geom.V3.v ${litp(x)} ${litp(y)} ${litp(z)})`;

// Plan d'une esquisse : un plan déjà nommé dans le code (plan de construction) est repris tel quel.
const named = (code) => /^[a-z_][\w']*$/.test(code);
const planDecl = (plan, code) => (named(code) ? '' : `  let ${plan} = ${code} in\n`);

export const OPS = { join: 'Joindre', cut: 'Couper', intersect: 'Intersection' };
export const BODY_OPS = { ...OPS, new: 'Nouveau corps' }; // new : pièce à part (couvercle…), voir components.js
// « esquisse (2 contours, 1 cercle) » ; les ellipses seulement s'il y en a.
const contents = (sk) => { const n = (k, w) => `${k} ${w}${k > 1 ? 's' : ''}`, e = sk.ellipses?.length; return `esquisse (${n(sk.loops.length, 'contour')}, ${n(sk.circles.length, 'cercle')}${e ? `, ${n(e, 'ellipse')}` : ''})`; };
const OP_COLOR = { join: 0x2ecc71, cut: 0xe74c3c, intersect: 0x3d8bff, new: 0xe67e22 };

// ---------- Contrôles ----------
export function num(value, onchange, { step = 'any', min } = {}) {
  const i = el('input', { type: 'number', value: digits(value), step });
  if (min != null) i.min = min;
  if (i.value !== '') i.classList.add('numfield'); // vidé ou illisible : OK refusé (il écrirait l'ancienne valeur)
  i.oninput = () => { const v = Number(i.value); if (i.value !== '' && Number.isFinite(v)) onchange(v); };
  return i;
}
export function choice(options, value, onchange) {
  const s = el('select');
  for (const [k, label] of Object.entries(options)) s.append(new Option(label, k));
  s.value = value; s.onchange = () => onchange(s.value);
  return s;
}
export const row = (label, ...ctrl) => el('div', { className: 'drow' }, el('label', { textContent: label }), el('div', { className: 'dctrl' }, ...ctrl));
// Position : trois cotes ; C = dims(position, aperçu).
export const xyz = (C) => el('span', { className: 'xyz' }, ...['x', 'y', 'z'].map((k) => C.input(k)));

// ---------- Cadre de dialogue ----------
export class Dialogs {
  // ctx : scene, insert(code, feat, op), nextIndex(), run(msg, done), edit(msg), journal(), onClose()
  constructor(ctx) {
    this.ctx = ctx; this.box = document.getElementById('dialog'); this.place = draggable(this.box); this.preview = null; this.current = null;
    document.addEventListener('keydown', (e) => {
      if (this.box.hidden || e.target.closest('.cm-editor')) return;
      if (e.key === 'Escape') this.cancel();
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && !e.target.closest('.noenter')) { e.preventDefault(); this.ok(); }
    });
  }
  open(title, rows, { ok, cancel, okLabel = 'OK', cancelLabel = 'Annuler', key } = {}) {
    this.close(true);
    this.current = { ok, cancel, key };
    const okB = el('button', { className: 'primary', textContent: okLabel }); okB.onclick = () => this.ok();
    const ca = el('button', { textContent: cancelLabel }); ca.onclick = () => this.cancel();
    const head = el('div', { className: 'dhead', title: 'Glisser pour déplacer, double-clic pour remettre à sa place' }, el('span', { textContent: title }));
    this.box.replaceChildren(head, el('div', { className: 'dbody' }, ...rows), el('div', { className: 'dfoot' }, ...(cancel === false ? [] : [ca]), okB));
    this.box.hidden = false; this.place();
    const first = this.box.querySelector('input,select');
    first?.focus(); first?.select?.(); // la frappe remplace la valeur proposée
  }
  get key() { return this.box.hidden ? null : this.current?.key; }
  ok() {
    const c = this.current, fields = [...this.box.querySelectorAll('.dimfield, .numfield')].filter((i) => !i.disabled && i.offsetParent);
    const show = (i) => { i.focus(); i.select(); };
    const bad = fields.find((i) => i.classList.contains('bad') || (i.classList.contains('numfield') && i.value === ''));
    if (bad) { show(bad); this.ctx.notify(bad.classList.contains('dimfield') ? bad.value.trim() === '' ? 'Champ vide ou illisible : tapez un nombre ou une expression de paramètres.' : 'Cote illisible : un nombre, un calcul ou une expression de paramètres.' : 'Champ vide ou illisible : tapez un nombre.', true); return; }
    // Refus sans message du dialogue : on dit au moins pourquoi rien ne se passe.
    const say = this.ctx.notify; let said = false, r;
    this.ctx.notify = (...a) => { said = true; say(...a); };
    try { r = c?.ok?.(); } finally { this.ctx.notify = say; }
    if (r !== false) { this.close(); return; }
    if (!said) { const z = fields.find((i) => Number(i.value) <= 0); if (z) show(z); say('Rien à créer avec ces valeurs : une cote est nulle, négative ou hors limites, ou rien n’est choisi.', true); }
  }
  cancel() { const c = this.current; if (typeof c?.cancel === 'function') c.cancel(); this.close(); }
  close(silent) {
    this.setPreview(null);
    if (this.gizmo) { this.gizmo.dispose(); this.gizmo = null; }
    this.canvasClick = this.planePick = this.sketchPick = null;
    if (!this.box.hidden) {
      this.box.hidden = true; this.box.replaceChildren(); this.current = null;
      const x = this.ctx.onCloseExtra; this.ctx.onCloseExtra = null; x?.(); // nettoyage propre au dialogue (mesure, coupe…)
      if (!silent) this.ctx.onClose?.();
    }
  }
  setPreview(obj, color = 0x2ecc71) {
    if (this.preview) { this.ctx.scene.remove(this.preview); this.preview.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
    this.preview = obj;
    if (!obj) return;
    obj.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, flatShading: true }); });
    // Matière retirée : visible à travers la pièce (un perçage était caché dedans jusqu'à OK).
    if (color === OP_COLOR.cut) obj.traverse((o) => { if (o.isMesh) { o.material.depthTest = false; o.renderOrder = 2; } });
    this.ctx.scene.add(obj);
  }

  // ---------- Primitives ----------
  primitive(kind) {
    const P = { op: 'join', axis: 'z', pos: { x: 0, y: 0, z: 0 }, l: 20, w: 20, h: 10, r: 10, R: 15, rt: 3 }, X = {}, code = (k) => dimCode(X[k], P[k]), C = dims(P.pos, () => preview());
    const preview = () => {
      let g;
      if (kind === 'box') { g = new THREE.BoxGeometry(P.l, P.w, P.h); g.translate(P.l / 2, P.w / 2, P.h / 2); }
      else if (kind === 'cylinder') { g = new THREE.CylinderGeometry(P.r, P.r, P.h, 48); g.rotateX(Math.PI / 2); g.translate(0, 0, P.h / 2); }
      else if (kind === 'torus') g = new THREE.TorusGeometry(P.R, P.rt, 16, 48);
      else g = new THREE.SphereGeometry(P.r, 32, 16);
      if (P.axis === 'x') g.rotateY(Math.PI / 2); else if (P.axis === 'y') g.rotateX(-Math.PI / 2);
      g.translate(P.pos.x, P.pos.y, P.pos.z);
      this.setPreview(new THREE.Mesh(g), OP_COLOR[P.op]);
    };
    const fields = {
      box: [row('Longueur (x)', dimInput(P.l, (v, x) => { P.l = v; X.l = x; preview(); }, { min: 0 })), row('Largeur (y)', dimInput(P.w, (v, x) => { P.w = v; X.w = x; preview(); }, { min: 0 })), row('Hauteur (z)', dimInput(P.h, (v, x) => { P.h = v; X.h = x; preview(); }, { min: 0 }))],
      cylinder: [row('Rayon', dimInput(P.r, (v, x) => { P.r = v; X.r = x; preview(); }, { min: 0 })), row('Hauteur', dimInput(P.h, (v, x) => { P.h = v; X.h = x; preview(); }, { min: 0 }))],
      sphere: [row('Rayon', dimInput(P.r, (v, x) => { P.r = v; X.r = x; preview(); }, { min: 0 }))],
      torus: [row('Rayon (axe)', dimInput(P.R, (v, x) => { P.R = v; X.R = x; preview(); }, { min: 0 })), row('Rayon du tube', dimInput(P.rt, (v, x) => { P.rt = v; X.rt = x; preview(); }, { min: 0 }))],
    }[kind];
    const title = { box: 'BOÎTE', cylinder: 'CYLINDRE', sphere: 'SPHÈRE', torus: 'TORE' }[kind];
    const empty = this.ctx.isEmpty();
    this.open(title, [
      ...fields,
      ...(['cylinder', 'torus'].includes(kind) ? [row('Axe', choice({ z: 'Z', x: 'X', y: 'Y' }, P.axis, (v) => { P.axis = v; preview(); }))] : []),
      row(kind === 'sphere' || kind === 'torus' ? 'Centre' : 'Position', xyz(C)),
      row('Opération', empty ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; preview(); })),
    ], {
      key: kind,
      ok: () => {
        if ({ box: ['l', 'w', 'h'], cylinder: ['r', 'h'], sphere: ['r'], torus: ['R', 'rt'] }[kind].some((k) => !(P[k] > 0)) || (kind === 'torus' && P.rt >= P.R)) { this.ctx.notify(kind === 'torus' && P.rt >= P.R ? 'Tore : le tube doit être plus fin que le rayon de l’axe.' : 'Dimensions : des valeurs strictement positives (une boîte plate ne donne pas de solide).', true); return false; }
        const n = this.ctx.nextIndex(), name = { box: 'boite', cylinder: 'cylindre', sphere: 'sphere', torus: 'tore' }[kind] + n;
        const turn = { z: '', x: ' |> rotate ~axis:Geom.V3.ey ~deg:90.', y: ' |> rotate ~axis:Geom.V3.ex ~deg:(-90.)' }[P.axis]; // l'axe z amené sur x ou y
        const at = P.pos.x || P.pos.y || P.pos.z || C.any('x', 'y', 'z') ? ` |> translate (Geom.V3.v ${C.code('x')} ${C.code('y')} ${C.code('z')})` : '';
        const shape = {
          box: `cube (Geom.V3.v ${code('l')} ${code('w')} ${code('h')})`, cylinder: `cylinder ~r:${code('r')} ~h:${code('h')} ()`, sphere: `sphere ~r:${code('r')}`,
          torus: `revolve (Profile.translate (Geom.V2.v ${code('R')} 0.) (Profile.circle ~r:${code('rt')}))`,
        }[kind];
        this.ctx.insert(`  let%feat ${name} = Shape.(${shape}${turn}${at}) in\n`, name, P.op, n);
      },
    });
    preview();
  }

  // ---------- Extrusion d'une esquisse ----------
  // sk : { frame, planeCode, code, loops: [[{x,y}]], circles: [{x,y,r}] } ; cancel() rouvre l'esquisse.
  extrude(sk0, back) {
    let sk = sk0;
    const empty = this.ctx.isEmpty();
    const P = { h: 10, dir: 'one', op: 'join', taper: 0 };
    // Régions comme Cad.Profile.regions : chaque contour ou cercle moins ceux qu'il contient
    // directement, par profondeur d'imbrication puis ordre (contours, puis cercles). Cochées par
    // défaut : profondeur paire (le profil de l'esquisse) ; on en choisit d'autres comme on
    // clique des régions dans un modeleur (l'anneau entre deux cercles, par exemple).
    const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
    // Point témoin d'un contour : juste à l'intérieur, au milieu de son premier côté (deux faces
    // voisines partagent des sommets ; un sommet ne dirait pas laquelle contient l'autre).
    const probe = (l) => { const a = l[0], b = l.find((p) => Math.hypot(p.x - a.x, p.y - a.y) > 1e-6) ?? a, ar = l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p.x * q.y - q.x * p.y; }, 0), d = Math.hypot(b.x - a.x, b.y - a.y) || 1, e = Math.min(1e-3, d * 1e-3) * Math.sign(ar || 1); return { x: (a.x + b.x) / 2 - ((b.y - a.y) / d) * e, y: (a.y + b.y) / 2 + ((b.x - a.x) / d) * e }; };
    const regs = [...sk.loops.map((l) => ({ l, probe: probe(l), has: (p) => inside(p, l) })),
      ...sk.circles.map((c) => ({ c, probe: { x: c.x + c.r, y: c.y }, has: (p) => Math.hypot(p.x - c.x, p.y - c.y) < c.r - 1e-6 }))];
    for (const g of regs) g.depth = regs.filter((m) => m !== g && m.has(g.probe)).length;
    regs.sort((u, v) => u.depth - v.depth); // tri stable, comme Profile.regions
    const sel = regs.map((g) => g.depth % 2 === 0), dflt = sel.slice(), choosable = regs.length > 1 && !(sk.ellipses?.length);
    const boxes = regs.map((g, i) => Object.assign(el('input', { type: 'checkbox', checked: sel[i] }), { onchange: (e) => { sel[i] = e.target.checked; preview(); } }));
    // Comme dans Fusion : un clic dans la vue choisit la région sous le curseur (le premier clic
    // remplace le choix d'office, les suivants ajoutent ou retirent).
    let picked = false;
    const regionClick = choosable && this.ctx.viewport ? (e) => {
      const r = this.ctx.viewport.ray(e).ray, f = sk.frame, den = r.direction.dot(f.z);
      if (Math.abs(den) < 1e-9) return false;
      const P = r.origin.clone().addScaledVector(r.direction, f.origin.clone().sub(r.origin).dot(f.z) / den).sub(f.origin), q = { x: P.dot(f.x), y: P.dot(f.y) };
      let k = -1; regs.forEach((g, i) => { if (g.has(q) && (k < 0 || g.depth > regs[k].depth)) k = i; });
      if (k < 0) return false;
      if (!picked) { sel.fill(false); picked = true; }
      sel[k] = !sel[k]; boxes.forEach((b, i) => { b.checked = sel[i]; }); preview();
      this.gizmo?.focus(); return true;
    } : null;
    const shapes = () => {
      const path = (g, P) => { const s = new P(); if (g.c) s.absarc(g.c.x, g.c.y, g.c.r, 0, 2 * Math.PI, P === THREE.Path); else { s.moveTo(g.l[0].x, g.l[0].y); for (const p of g.l.slice(1)) s.lineTo(p.x, p.y); } return s; };
      const out = [];
      regs.forEach((g, i) => {
        if (!sel[i]) return;
        const s = path(g, THREE.Shape);
        for (const h of regs) if (h.depth === g.depth + 1 && g.has(h.probe)) s.holes.push(path(h, THREE.Path));
        out.push(s);
      });
      for (const e of sk.ellipses ?? []) { const v = e.map((p) => new THREE.Vector2(p.x, p.y)); if (out.length) out.forEach((sh) => sh.holes.push(new THREE.Path(v))); else out.push(new THREE.Shape(v)); }
      return out;
    };
    const preview = () => {
      more.refresh(); if (origin) { origin.copy(origin0).addScaledVector(sk.frame.z, more.M.start); this.gizmo?.set(P.dir === 'flip' ? -P.h : P.h); }
      const span = more.span(60), h = Math.max(0.01, span[1]), g = new THREE.ExtrudeGeometry(more.shapes(shapes()), { depth: h, bevelEnabled: false, curveSegments: 32 });
      // Dépouille (aperçu) : sommets du haut rapprochés du centre de h·tan(α) (le code fait l'onglet exact).
      if (P.taper) {
        g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), p = g.attributes.position, t = Math.tan((P.taper * Math.PI) / 180);
        for (let i = 0; i < p.count; i++) { const z = p.getZ(i), dx = p.getX(i) - c.x, dy = p.getY(i) - c.y, r = Math.hypot(dx, dy) || 1, k = Math.max(0, 1 - (z * t) / r); p.setXY(i, c.x + dx * k, c.y + dy * k); }
      }
      g.translate(0, 0, span[0]);
      const m = new THREE.Mesh(g), f = sk.frame;
      m.matrixAutoUpdate = false; m.matrix.makeBasis(f.x, f.y, f.z).setPosition(f.origin);
      this.setPreview(m, OP_COLOR[P.op]);
    };
    const DIRS = { one: 'Un côté', flip: 'Côté opposé', sym: 'Symétrique', two: 'Deux côtés' };
    let dirSel, origin = null, origin0 = null;
    const more = extrudeMore(this, sk, P, () => preview()); // départ, second côté, traversant, paroi mince
    const opSel = choice(BODY_OPS, P.op, (v) => {
      P.op = v;
      // Couper part en général d'une face, vers l'intérieur de la matière.
      if (v === 'cut' && P.dir === 'one') { P.dir = 'flip'; dirSel.value = 'flip'; P.inward = true; }
      preview();
    });
    dirSel = choice(DIRS, P.dir, (v) => { P.dir = v; preview(); });
    const hIn = dimInput(P.h, (v, x) => { P.h = v; P.hx = x; preview(); this.gizmo?.set(P.dir === 'flip' ? -v : v); }, { min: 0 });
    this.open('EXTRUSION', [
      row('Profil', el('span', { className: 'hint', textContent: contents(sk) })),
      ...(choosable ? [row('Régions', el('span', { className: 'profiles', title: 'Régions à extruder : cliquez-les dans la vue, ou cochez-les (1 : la plus extérieure)' }, ...boxes.map((b, i) => el('label', {}, b, ` ${i + 1} `))))] : []),
      row('Direction', dirSel),
      row('Distance', hIn, el('span', { className: 'unit', textContent: 'mm' }),
        // Jusqu'à une face (ch. 3, Extent « To ») : la distance au plan d'une face plane parallèle.
        ...(this.ctx.pickFace && !empty ? [Object.assign(el('button', { textContent: 'Jusqu’à…', id: 'extrude-to', title: 'Jusqu’à une face plane parallèle (cliquez-la)' }), { onclick: () => this.ctx.pickFace('Cliquez la face plane où s’arrête l’extrusion', (hit, f) => {
          const n = sk.frame.z, z = f.frame.z.clone().normalize();
          if (Math.abs(Math.abs(z.dot(n)) - 1) > 1e-6) { this.ctx.notify('Jusqu’à : la face doit être parallèle au plan de l’esquisse.', true); return; }
          const dist = f.frame.origin.clone().sub(sk.frame.origin).dot(n);
          if (Math.abs(dist) < 1e-6) return;
          P.dir = dist > 0 ? 'one' : 'flip'; dirSel.value = P.dir; P.h = Math.round(Math.abs(dist) * 1e4) / 1e4; P.hx = null; hIn.value = String(P.h);
          const { upto } = faceSketch(this.ctx.journal?.(), f); P.to = upto ? { upto, h: P.h } : null; // face de la pièce : hauteur écrite Face.upto, qui la suit
          this.gizmo?.set(dist); preview();
        }) })] : [])),
      more.rows[0],
      row('Dépouille', dimInput(P.taper, (v, x) => { P.taper = v; P.tx = x; preview(); }), el('span', { className: 'unit', textContent: '°' })),
      row('Opération', empty ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : opSel),
      more.rows[1],
    ], {
      key: 'extrude',
      cancel: back,
      ok: () => {
        if (!(P.h > 0) || (regs.length && !sel.some(Boolean))) return false; // ellipses seules : pas de région à choisir
        if (P.taper && sk.loops.length + sk.circles.length + (sk.ellipses?.length ?? 0) > 1) { this.ctx.notify('Dépouille : un seul contour simple (sans trou).', true); return false; }
        const bad = more.error(); if (bad) { this.ctx.notify(bad, true); return false; }
        // Esquisse déjà dans le code (sk.existing) : réutilisée, pas réécrite.
        const n = this.ctx.nextIndex(), plan = `plan${n}`, sname = sk.existing ?? `esquisse${n}`;
        const esq = sel.every((x, i) => x === dflt[i]) ? sname
          : sel.map((x, i) => (x ? `(Profile.region ${i} ${sname})` : null)).filter(Boolean).reduce((u, v) => `(Profile.union ${u} ${v})`);
        const name = (P.op === 'cut' ? 'poche' : 'extrusion') + n;
        const eps = P.op === 'cut' && P.dir !== 'sym' && openAt(this.ctx.mesh?.(), sk.frame, P.dir === 'flip' ? 1 : -1); // l'outil dépasse d'une face, jamais d'un plan dans la matière
        let shape; const PL = named(sk.planeCode) ? sk.planeCode : plan;
        const hc = P.to && P.h === P.to.h ? `(Float.abs (${P.to.upto(PL)}))` : dimCode(P.hx, P.h);
        const tp = P.taper ? `~taper:${P.tx ? `(${P.tx})` : litp(P.taper)} ` : '';
        if (more.active()) shape = more.code({ hc, esq, tp, PL, eps });
        else if (P.dir === 'one' && !eps) shape = `Shape.(extrude ${tp}~h:${hc} ${esq} |> place ${PL})`;
        else {
          const off = P.dir === 'sym' ? '(-. h /. 2.)' : P.dir === 'flip' ? '(-. h)' : eps ? '(-0.01)' : '0.';
          shape = `let h = ${hc} in\n    Shape.(extrude ${tp}~h:${eps ? '(h +. 0.01)' : 'h'} ${esq} |> translate (Geom.V3.v 0. 0. ${off}) |> place ${PL})`;
        }
        const code = `${planDecl(plan, sk.planeCode)}${sk.existing ? '' : `  let%sketch ${sname} =\n${sk.code}  in\n`}  let%feat ${name} =\n    ${shape}\n  in\n`;
        this.ctx.insert(code, name, P.op, n);
      },
    });
    preview();
    this.canvasClick = regionClick;
    // Esquisse déjà utilisée (reprise depuis le navigateur) : dessinée pendant le dialogue, pour
    // y voir et cliquer ses régions (Fusion : œil de l'esquisse, puis Répéter l'extrusion).
    if (sk.existing && this.ctx.showSketch) { this.ctx.showSketch(sk.existing, sk); this.ctx.onCloseExtra = () => this.ctx.hideSketch?.(sk.existing); }
    // Flèche de distance au centre du profil, à tirer dans la vue (négatif : côté opposé).
    if (this.ctx.viewport) {
      const pts = sk.loops.length ? sk.loops.flat() : sk.circles, f = sk.frame;
      const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 });
      origin0 = f.origin.clone().addScaledVector(f.x, c.x).addScaledVector(f.y, c.y); origin = origin0.clone();
      this.gizmo = distanceHandle(this.ctx.viewport, { origin, dir: f.z, value: P.h, drawing: sk.drawing, onClick: (e) => regionClick?.(e), onChange: (v) => {
        if (v < 0 && P.dir === 'one') { P.dir = 'flip'; dirSel.value = 'flip'; } else if (v > 0 && P.dir === 'flip') { P.dir = 'one'; dirSel.value = 'one'; }
        P.h = Math.abs(v); P.hx = null; hIn.value = String(P.h); preview();
      }, onType: (x, ex, text) => {
        if (x < 0 && P.dir === 'one') { P.dir = 'flip'; dirSel.value = 'flip'; } else if (x > 0 && P.dir === 'flip' && !P.inward) { P.dir = 'one'; dirSel.value = 'one'; } // négatif : de l'autre côté ; « 30 » tapé après Couper reste vers la matière
        P.h = Math.abs(x); P.hx = ex && x < 0 ? `-. (${ex})` : ex; hIn.value = ex && x > 0 ? text : String(P.h); this.gizmo?.set(P.dir === 'flip' ? -P.h : P.h); preview(); } });
      window.camlcadGizmo = this.gizmo; // inspection (tests)
    }
  }

  // ---------- Révolution d'une esquisse ----------
  // Axe : y ou x de l'esquisse, ou une de ses lignes. Le noyau tourne autour du y local
  // (rayon = x) et rend l'axe selon z : le profil est d'abord ramené sur l'axe, puis
  // le solide est replacé dans le plan d'esquisse.
  revolve(sk, back) {
    const empty = this.ctx.isEmpty();
    const axes = { Y: { name: 'Axe y de l’esquisse', a: { x: 0, y: 0 }, b: { x: 0, y: 1 } }, X: { name: 'Axe x de l’esquisse', a: { x: 0, y: 0 }, b: { x: 1, y: 0 } } };
    for (const l of sk.lines) axes[l.name] = { name: `Ligne ${l.name}`, a: l.a, b: l.b };
    const P = { axis: 'Y', deg: 360, op: 'join', sym: false };
    const geom = () => {
      const { a, b } = axes[P.axis], t = Math.atan2(b.y - a.y, b.x - a.x);
      // Rotation qui amène l'axe sur +y, le profil du côté x > 0 (le noyau coupe x < 0).
      let rot = 90 - (t * 180) / Math.PI;
      const r = (rot * Math.PI) / 180, pts = [...sk.loops.flat(), ...sk.circles];
      const side = pts.reduce((acc, p) => acc + Math.cos(r) * (p.x - a.x) - Math.sin(r) * (p.y - a.y), 0);
      if (side < 0) rot += 180;
      return { a, rot: ((rot % 360) + 360) % 360 };
    };
    const preview = () => {
      const { a, rot } = geom(), r = (rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
      const to = (p) => new THREE.Vector2(Math.abs(c * (p.x - a.x) - s * (p.y - a.y)), s * (p.x - a.x) + c * (p.y - a.y));
      const g = new THREE.Group();
      const outlines = [...sk.loops, ...sk.circles.map((k) => Array.from({ length: 33 }, (_, i) => ({ x: k.x + k.r * Math.cos((i / 32) * 2 * Math.PI), y: k.y + k.r * Math.sin((i / 32) * 2 * Math.PI) })))];
      for (const l of outlines) {
        const pts = [...l, l[0]].map(to);
        const phi = (Math.max(1, P.deg) * Math.PI) / 180;
        g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 48, P.sym ? -phi / 2 : 0, phi)));
      }
      // Lathe : axe y, rayon x ; ramené dans le plan d'esquisse (inverse de la mise sur l'axe).
      const m = new THREE.Matrix4().makeRotationZ(-r).premultiply(new THREE.Matrix4().makeTranslation(a.x, a.y, 0));
      const f = sk.frame, w = new THREE.Matrix4().makeBasis(f.x, f.y, f.z).setPosition(f.origin);
      g.matrixAutoUpdate = false; g.matrix.copy(w.multiply(m));
      this.setPreview(g, OP_COLOR[P.op]);
    };
    this.open('RÉVOLUTION', [
      row('Profil', el('span', { className: 'hint', textContent: contents(sk) })),
      row('Axe', choice(Object.fromEntries(Object.entries(axes).map(([k, v]) => [k, v.name])), P.axis, (v) => { P.axis = v; preview(); })),
      row('Angle', num(P.deg, (v) => { P.deg = v; preview(); }, { min: 0 }), el('span', { className: 'unit', textContent: '°' })),
      row('Symétrique', Object.assign(el('input', { type: 'checkbox', id: 'revolve-sym' }), { onchange: (e) => { P.sym = e.target.checked; preview(); } })),
      row('Opération', empty ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; preview(); })),
    ], {
      key: 'revolve', cancel: back,
      ok: () => {
        if (!(P.deg > 0 && P.deg <= 360)) return false;
        const { a, rot } = geom(), n = this.ctx.nextIndex(), plan = `plan${n}`, esq = sk.existing ?? `esquisse${n}`, name = `revolution${n}`;
        const r = Math.round(rot * 1e4) / 1e4;
        const prof = `${esq}${a.x || a.y ? ` |> Profile.translate (Geom.V2.v ${litp(-a.x)} ${litp(-a.y)})` : ''}${r ? ` |> Profile.rotate ~deg:${litp(r)}` : ''}`;
        const back3 = `${r ? ` |> rotate ~axis:Geom.V3.ez ~deg:${litp(-r)}` : ''}${a.x || a.y ? ` |> translate ${v3(a.x, a.y, 0)}` : ''}`;
        const deg = P.deg === 360 ? '' : ` ~deg:${lit(P.deg)}`, half = P.sym && P.deg < 360 ? ` |> rotate ~axis:Geom.V3.ez ~deg:${litp(-P.deg / 2)}` : '';
        const code = `${planDecl(plan, sk.planeCode)}${sk.existing ? '' : `  let%sketch ${esq} =\n${sk.code}  in\n`}  let%feat ${name} =\n    Shape.(revolve${deg} (${prof})${half} |> rotate ~axis:Geom.V3.ex ~deg:(-90.)${back3} |> place ${named(sk.planeCode) ? sk.planeCode : plan})\n  in\n`;
        this.ctx.insert(code, name, P.op, n);
      },
    });
    preview();
  }

  // ---------- Modifier une feature (cotes littérales, nom, suppression) ----------
  async feature(fid, focusName) {
    const f = this.ctx.journal()?.features[fid];
    if (!f) return;
    let r;
    try { r = await this.ctx.edit({ op: 'literals', fid }); } catch (e) { this.ctx.notify(e.message, true); return; }
    if (!r.ok) { this.ctx.notify(r.error, true); return; }
    const name = el('input', { value: f.name, spellcheck: false, className: 'noenter' });
    // Nom tapé librement (« trous de fixation ») : ramené à un identifiant OCaml, comme un paramètre.
    let last = f.name; const rename = () => { if (name.value === last) return; const n = paramName(name.value, this.ctx.codeText()); if (n.error) { this.ctx.notify(n.error, true); return; } name.value = n.name; if (n.name !== last) { last = n.name; this.ctx.run({ op: 'rename', fid, name: n.name }); } };
    name.onkeydown = (e) => { if (e.key === 'Enter') rename(); }; name.onchange = rename;
    const sup = el('input', { type: 'checkbox', checked: f.suppressed });
    sup.onchange = () => this.ctx.run({ op: 'suppress', fid, on: sup.checked });
    const labels = coteLabels(r.literals, KIND[f.op] ?? f.op);
    const all = r.literals.map((l, i) => {
      const input = num(l.value, () => {}, { step: l.int ? 1 : 'any' });
      input.oninput = null;
      input.onchange = () => { const v = Number(input.value); if (input.value !== '' && Number.isFinite(v) && v !== l.value) this.ctx.run({ op: 'set_literal', fid, index: i, value: v }); };
      const { name: label, tech } = labels[i];
      const ctx = el('code', { className: 'ctx', title: l.before + l.text + l.after });
      ctx.append('…' + l.before, el('b', { textContent: l.text }), l.after + '…');
      const promote = el('button', { textContent: 'ƒx', title: 'Remplacer cette cote par un paramètre (let%param)' });
      promote.onclick = () => {
        // Nom d'un paramètre existant (proposé) : la cote s'y lie ; sinon, nouveau paramètre.
        const params = (this.ctx.journal()?.params ?? []).map((p) => p.name), list = el('datalist', { id: `params-${i}` }, ...params.map((n) => new Option(n)));
        const pn = el('input', { value: `${f.name}_${(l.label ?? '').replace(/[~?]/g, '') || 'cote' + (i + 1)}`, spellcheck: false, className: 'noenter', title: 'Nom d’un paramètre existant, ou d’un nouveau' });
        pn.setAttribute('list', list.id);
        const go = () => {
          if (params.includes(pn.value.trim())) { this.ctx.run({ op: 'use_param', fid, index: i, name: pn.value.trim() }, `cote liée à « ${pn.value.trim()} »`); return; }
          const r = paramName(pn.value, this.ctx.codeText());
          if (r.error) { this.ctx.notify(r.error, true); return; }
          this.ctx.run({ op: 'promote', fid, index: i, name: r.name }, `paramètre « ${r.name} » créé`);
        };
        pn.onkeydown = (e) => { if (e.key === 'Enter') go(); };
        const ok = el('button', { textContent: 'créer' }); ok.onclick = go;
        promote.replaceWith(el('span', { className: 'promote' }, pn, list, ok)); pn.select();
      };
      return el('div', { className: tech ? 'lit tech' : 'lit' }, row(label, input, promote), ctx);
    });
    const rows = all.filter((_, i) => !labels[i].tech), tech = all.filter((_, i) => labels[i].tech);
    this.open(`MODIFIER · ${stepKind(f).toUpperCase()}`, [
      ...(rows.length ? rows : [el('div', { className: 'hint', textContent: 'Aucune cote littérale : cette étape dépend seulement de paramètres et d’autres étapes.' })]),
      ...(tech.length ? [el('details', {}, el('summary', { textContent: `Valeurs techniques (${tech.length})` }), ...tech)] : []),
      row('Nom', name), row('Désactivée', sup),
    ], { key: 'edit:' + f.name, okLabel: 'Fermer', cancel: false, ok: () => { document.activeElement?.blur(); } }); // Entrée : la cote en cours de frappe est prise
    if (focusName) name.select();
  }

  // ---------- Paramètres (tableau) ----------
  // overrides : Map nom → valeur (essais sans recompilation) ; commit() écrit dans le code.
  // Panneau libre (mouvement d'un mécanisme…).
  panel(title, rows, key) { this.open(title, rows, { key, okLabel: 'Fermer', cancel: false }); }
}

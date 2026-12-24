// Dialogue d'extrusion d'une esquisse : régions, direction, distance, opération.
// Complète la classe Dialogs (dialogs.js).
import * as THREE from 'three';
import { el } from './timeline.js';
import { faceSketch, openAt, overFace } from './planes.js';
import { distanceHandle } from './gizmo.js'; import { dimInput } from './dim_input.js';
import { extrudeMore } from './extrude_more.js';
import { dimCode, litp, named, planDecl, BODY_OPS, contents, OP_COLOR, choice, row } from './dialog_controls.js';

export const withExtrude = (Base) => class extends Base {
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
      P.op = v; P.auto = false;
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
      // Tirée dans la matière depuis une face, l'extrusion devient une coupe (comme Fusion), tant que
      // l'opération n'a pas été choisie ; ressortie, elle redevient un ajout.
      const into = () => {
        if (P.auto === false || (P.op !== 'join' && !P.auto)) return; // opération choisie : on n'y touche plus
        const inside = P.dir === 'flip' && !empty && overFace(this.ctx.mesh?.(), sk.frame, origin0); // le profil posé sur la face
        if (inside && !P.auto) { P.op = 'cut'; P.auto = true; opSel.value = 'cut'; } else if (!inside && P.auto) { P.op = 'join'; P.auto = undefined; opSel.value = 'join'; }
      };
      this.gizmo = distanceHandle(this.ctx.viewport, { origin, dir: f.z, value: P.h, drawing: sk.drawing, onClick: (e) => regionClick?.(e), onChange: (v) => {
        if (v < 0 && P.dir === 'one') { P.dir = 'flip'; dirSel.value = 'flip'; } else if (v > 0 && P.dir === 'flip') { P.dir = 'one'; dirSel.value = 'one'; }
        into();
        P.h = Math.abs(v); P.hx = null; hIn.value = String(P.h); preview();
      }, onType: (x, ex, text) => {
        if (x < 0 && P.dir === 'one') { P.dir = 'flip'; dirSel.value = 'flip'; } else if (x > 0 && P.dir === 'flip' && !P.inward) { P.dir = 'one'; dirSel.value = 'one'; } // négatif : de l'autre côté ; « 30 » tapé après Couper reste vers la matière
        into();
        P.h = Math.abs(x); P.hx = ex && x < 0 ? `-. (${ex})` : ex; hIn.value = ex && x > 0 ? text : String(P.h); this.gizmo?.set(P.dir === 'flip' ? -P.h : P.h); preview(); } });
      window.camlcadGizmo = this.gizmo; // inspection (tests)
    }
  }
};

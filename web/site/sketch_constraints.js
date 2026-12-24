// Contraintes et cotes proposées pour la sélection d'une esquisse, et leur pose.
// Complète la classe SketchEditor (sketch.js).
import { orientAngle } from './sketch_tools.js';
import { mirror, patternX, patternCirc, offsetLoop, scaleSketch } from './sketch_copy.js';
import { arcRadius } from './sketch_arcs.js'; import { filletApply } from './sketch_fillet.js'; import { rayFlip, drawnAngle } from './sketch_angle.js'; import { releaseAuto } from './sketch_auto.js';
import { curveCandidates, addCurveConstraint } from './sketch_curve_cons.js';

export const withConstraints = (Base) => class extends Base {
  // Contraintes applicables à la sélection courante.
  candidates() {
    const s = this.sel, kinds = s.map((x) => x.kind).join('');
    const L = (k) => s.filter((x) => x.kind === k).map((x) => x.i);
    const len = (i) => { const [a, b] = this.lines[i], A = this.pts[a], B = this.pts[b]; return Math.hypot(B.x - A.x, B.y - A.y); };
    const out = [];
    if (kinds === 'l') {
      out.push(['horizontal', 'Horizontale', L('l')], ['vertical', 'Verticale', L('l')], ['length', 'Longueur', L('l'), len(L('l')[0])]);
    }
    if (kinds === 'll') {
      out.push(['parallel', 'Parallèles', L('l')], ['perpendicular', 'Perpendiculaires', L('l')], ['equal_length', 'Même longueur', L('l')], ['angle', 'Angle', L('l'), drawnAngle(this, L('l'))]);
    }
    if (kinds === 'pp') {
      const [a, b] = L('p'), A = this.pts[a], B = this.pts[b];
      out.push(['coincident', 'Confondus', [a, b]], ['distance', 'Distance', [a, b], Math.hypot(B.x - A.x, B.y - A.y)],
        ['hdistance', 'Écart x', [a, b], B.x - A.x], ['vdistance', 'Écart y', [a, b], B.y - A.y]);
    }
    if (kinds === 'p') out.push(['fix', this.pts[L('p')[0]].fixed ? 'Libérer' : 'Fixer', L('p')]);
    // Cercle : coté au diamètre, comme dans un modeleur (la contrainte reste un rayon).
    if (kinds === 'c') out.push(['radius', 'Diamètre', L('c'), 2 * this.circles[L('c')[0]].r]);
    if (kinds === 'a' && this.arcs[L('a')[0]].e == null) out.push(['arc_radius', 'Rayon', L('a'), arcRadius(this, L('a')[0])]);
    if (kinds === 'la' || kinds === 'al') out.push(['tangent_arc', 'Tangente', [L('l')[0], L('a')[0]]]);
    if (kinds === 'cc') out.push(['equal_radius', 'Même rayon', L('c')], ['concentric', 'Concentriques', L('c')]);
    if (kinds === 'lc' || kinds === 'cl') out.push(['tangent', 'Tangente', [L('l')[0], L('c')[0]]]);
    if (kinds === 'pl' || kinds === 'lp') out.push(['on_line', 'Sur la droite', [L('p')[0], L('l')[0]]], ['midpoint', 'Milieu', [L('p')[0], L('l')[0]]], ['point_line_distance', 'Distance au côté', [L('p')[0], L('l')[0]], this.pointLine(L('p')[0], L('l')[0])]);
    // Copies : réseau des éléments choisis, symétrie (la dernière ligne choisie est l'axe).
    if (s.length >= 1) out.push(['patternx', 'Réseau x', s.slice(), 3]);
    // Réseau circulaire : le dernier élément choisi est le centre (un point).
    if (s.length >= 2 && s[s.length - 1].kind === 'p') out.push(['patternc', 'Réseau circulaire', s.slice(), 6]);
    if (s.length >= 2 && s[s.length - 1].kind === 'l') out.push(['mirror', `Symétrie / L${s[s.length - 1].i + 1}`, s.slice()]);
    if (kinds === 'pc' || kinds === 'cp') out.push(['on_circle', 'Sur le cercle', [L('p')[0], L('c')[0]]]);
    return out.concat(curveCandidates(this)); // alignés, concentriques, tangents (sketch_curve_cons.js)
  }

  addConstraint([kind, label, refs, dflt]) {
    if (addCurveConstraint(this, kind, refs)) { this.sel = []; this.changed(); return; }
    if (kind === 'mirror') { this.sel = []; const err = mirror(this, refs.slice(0, -1), refs[refs.length - 1].i); if (err) { this.toolError = err; this.redraw(); } else this.changed(); return; }
    if (kind === 'patternc' && this.asking) {
      const n = Math.round(this.asking.value); this.asking = null; this.sel = [];
      const err = patternCirc(this, refs.slice(0, -1), refs[refs.length - 1].i, n);
      if (err) { this.toolError = err; this.redraw(); } else this.changed();
      return;
    }
    if (kind === 'patternx' && this.asking) { const n = Math.round(this.asking.value); this.asking = { kind: 'patternx_d', label: `Pas (${n} exemplaires)`, refs, value: 10, n }; this.redraw(); return; }
    if (kind === 'patternx_d' && this.asking) {
      const { n, value } = this.asking; this.asking = null; this.sel = [];
      const err = patternX(this, refs, n, value); if (err) { this.toolError = err; this.redraw(); } else this.changed();
      return;
    }
    if (kind === 'offset' && this.asking) {
      const d = this.asking.value; this.asking = null; this.sel = [];
      const err = Number.isFinite(d) && d !== 0 ? offsetLoop(this, refs[0], d) : 'Décalage : distance nulle.';
      if (err) { this.toolError = err; this.redraw(); } else this.changed();
      return;
    }
    if (kind === 'scale' && this.asking) { const k = this.asking.value; this.asking = null; if (k > 0) { scaleSketch(this, k); this.changed(); } else this.redraw(); return; }
    if ((kind === 'fillet' || kind === 'chamfer') && this.asking) {
      const err = filletApply(this, this.asking, kind === 'chamfer'); this.asking = null; this.sel = [];
      if (err) { this.toolError = err; this.redraw(); } else this.changed();
      return;
    }
    if (kind === 'fix') { const p = this.pts[refs[0]]; p.fixed = !p.fixed; this.sel = []; this.changed(); return; }
    // Cote : valeur demandée dans la palette (pas de boîte modale).
    if (dflt !== undefined && this.asking == null) { this.asking = { kind, label, refs, value: dflt }; this.redraw(); return; }
    const value = dflt === undefined ? undefined : this.asking?.value;
    this.asking = null;
    if (dflt !== undefined && !Number.isFinite(value)) { this.redraw(); return; }
    const ex = this.asked?.expr; this.asked = null; // cote en expression (paramètres)
    const ray = kind === 'angle' && rayFlip(this.lines, refs); // angle dessiné entre demi-droites : supplément pour le solveur
    if (kind === 'angle' && value != null) refs = orientAngle(this, refs, ray ? 180 - value : value); // angle orienté : du côté où il est déjà
    if (value !== undefined) releaseAuto(this, kind, refs); // premier point, tenu faute de mieux : la cote à l'origine le place
    this.cons.push(this.userCons = value === undefined ? { kind, refs } : { kind, refs, value: kind === 'radius' ? value / 2 : value, ...(ray ? { ray } : {}), ...(ex ? { expr: kind === 'radius' ? `(${ex}) /. 2.` : ex } : {}) });
    this.sel = []; this.changed();
  }
};

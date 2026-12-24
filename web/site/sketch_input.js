// Cotes tapées pendant le tracé (la boîte flottante d'un modeleur) : après le premier clic
// d'un rectangle, d'un rectangle par le centre, d'un cercle, d'un oblong ou d'un polygone, taper un chiffre (ou un paramètre) ouvre les
// champs de cote à côté du curseur (Tab : champ suivant, Entrée : tracer, Échap : annuler).
// La forme est tracée à ces cotes, du côté du curseur, et cotée (contraintes de longueur,
// de diamètre) : plus besoin de Sélection, élément, cote, valeur. Ligne (Contour) : longueur et
// angle, mesuré depuis la ligne qui part du point de départ (la plus proche du curseur), sinon
// depuis l'horizontale.
import { TWO_CLICK, polyClick, typedEllipse } from './sketch_tools.js';
import { tangentArc } from './sketch_tangent.js';
import { parseDim } from './expr.js';

export const TYPED = { rect: ['Largeur', 'Hauteur'], crect: ['Largeur', 'Hauteur'], circle: ['Ø'], slot: ['Entraxe', 'Largeur'], cslot: ['Entraxe', 'Largeur'], ellipse: ['Grand axe', 'Petit axe'], polygon: ['Ø'], cpolygon: ['Sur plats'], poly: ['Longueur', 'Angle'], tarc: ['Rayon'] };

const deg = (r) => (r * 180) / Math.PI, norm = (a) => ((a % 360) + 540) % 360 - 180; // ]-180, 180]
// Ligne de référence de l'angle au départ s : celle des lignes qui en partent dont la demi-droite
// est la plus proche de la direction phi (degrés). Rend { l, dir } (dir : degrés, vers l'extérieur) ou null.
export function lineRef(ed, s, phi) {
  let best = null;
  ed.lines.forEach(([a, b], l) => {
    if (a !== s && b !== s) return;
    const o = ed.pts[a === s ? b : a], S = ed.pts[s], dir = deg(Math.atan2(o.y - S.y, o.x - S.x)), d = Math.abs(norm(phi - dir));
    if (!best || d < best.d) best = { l, dir, d };
  });
  return best;
}


// La touche commence-t-elle une cote du tracé en cours ? Un chiffre, une parenthèse, ou l'initiale
// d'un paramètre (« aile/2 ») : elle passe alors avant les raccourcis d'outils.
export function startsDim(ed, e) {
  if (!TYPED[ed.tool] || (ed.pending == null && !(ed.tool === 'poly' && ed.chain)) || e.ctrlKey || e.metaKey || e.altKey || document.getElementById('sketch-type')) return false;
  if (e.target.closest?.('input:not([type=checkbox]),select,textarea,.cm-editor')) return false; // une case de la palette cochée garde le clavier : la cote tapée doit passer
  return /^[0-9.(]$/.test(e.key) || (/^[a-z_]$/i.test(e.key) && (ed.ctx.params?.() ?? []).some((p) => p.name[0].toLowerCase() === e.key.toLowerCase()));
}

// Touche pendant l'esquisse : rend vrai si elle ouvre la saisie.
export function typedDims(ed, e) {
  if (!startsDim(ed, e)) return false;
  const f = TYPED[ed.tool], poly = ed.tool === 'poly' && ed.chain;
  e.preventDefault();
  const live = document.getElementById('sketch-live'), a = poly ? ed.chain[ed.chain.length - 1] : ed.pending, A = ed.pts[a];
  const box = Object.assign(document.createElement('form'), { id: 'sketch-type' });
  box.style.left = live?.style.left ?? '50%'; box.style.top = live?.style.top ?? '50%';
  const ins = f.map((label, i) => {
    const inp = Object.assign(document.createElement('input'), { value: i ? '' : e.key, placeholder: label, title: label, spellcheck: false });
    box.append(Object.assign(document.createElement('label'), { textContent: label }), inp);
    return inp;
  });
  box.append(Object.assign(document.createElement('button'), { type: 'submit', hidden: true })); // Entrée valide le formulaire
  const close = () => { box.remove(); ed.redraw(); };
  box.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') close(); };
  box.onsubmit = (ev) => {
    ev.preventDefault();
    const params = ed.ctx.params?.() ?? [];
    const dims = ins.map((x) => parseDim(x.value, params)), val = dims.map((d) => d?.value ?? null);
    if (poly) { if (val[0] > 0) { box.remove(); typedLine(ed, a, val[0], val[1], dims.map((d) => d?.expr ?? null)); } else ins[0].select(); return; }
    if (!(val[0] > 0) || (ins[1]?.value.trim() && !(val[1] > 0))) { ins[val[0] > 0 ? 1 : 0].select(); return; }
    if (ed.tool === 'ellipse') { if (!(val[1] > 0)) { ins[1].select(); return; } box.remove(); typedEllipse(ed, val[0], val[1], ed.hover ?? { x: A.x + 1, y: A.y }, dims[0]?.expr); ed.changed(); return; }
    const q = ed.hover ?? { x: A.x + 1, y: A.y + 1 }, sx = Math.sign(q.x - A.x) || 1, sy = Math.sign(q.y - A.y) || 1;
    const h = val[1] ?? (Math.abs(q.y - A.y) * (ed.tool === 'crect' ? 2 : 1) || val[0]);
    const exprs = dims.map((d) => d?.expr ?? null);
    const l = ed.lines.length, c = ed.circles.length;
    const at = ed.tool === 'rect' ? { x: A.x + sx * val[0], y: A.y + sy * h }
      : ed.tool === 'crect' ? { x: A.x + (sx * val[0]) / 2, y: A.y + (sy * h) / 2 }
        : ed.tool === 'circle' || ed.tool === 'polygon' || ed.tool === 'cpolygon' ? { x: A.x + val[0] / 2, y: A.y } // polygone : Ø circonscrit, ou sur plats (apothème)
          : (() => { // oblong : direction du curseur, calée sur l'horizontale ou la verticale à moins de 6°
            const f = ed.tool === 'cslot' ? val[0] / 2 : val[0], ph = (Math.atan2(q.y - A.y, q.x - A.x) * 180) / Math.PI, th = ([0, 90, 180, -90, -180].find((a) => Math.abs(ph - a) < 6) ?? ph) * Math.PI / 180;
            return { x: A.x + Math.cos(th) * f, y: A.y + Math.sin(th) * f }; })();
    const k = ed.arcs.length;
    ed.pending = null; box.remove();
    if (ed.tool === 'tarc') { if (tangentArc(ed, a, q, val[0]) >= 0) { if (exprs[0]) ed.cons[ed.cons.length - 1].expr = exprs[0]; ed.changed(); } else ed.redraw(); return; } // rayon tapé, fin du côté du curseur
    // Le second coin vient des cotes tapées : il ne s'accroche pas aux sommets voisins (vue de loin,
    // un sommet de la pièce à quelques dixièmes le rendrait fixe et les cotes incompatibles).
    ed.exact = true; const made = TWO_CLICK[ed.tool][0](ed, a, at, ed.sides()); ed.exact = false;
    if (!made) { ed.redraw(); return; }
    const dim = (kind, refs, v, ex) => ed.cons.push({ kind, refs, value: v, ...(ex ? { expr: kind === 'radius' ? `(${ex}) /. 2.` : ex } : {}) });
    if (ed.tool === 'polygon' || ed.tool === 'cpolygon') { const last = ed.cons[ed.cons.length - 1]; if (exprs[0]) last.expr = `(${exprs[0]}) /. 2.`; } // la cote du polygone est déjà posée
    else if (ed.tool === 'circle') dim('radius', [c], val[0] / 2, exprs[0]);
    else if (ed.tool === 'slot' || ed.tool === 'cslot') {
      // Oblong : entraxe (distance des centres) et largeur (rayon des bouts = largeur / 2).
      dim('distance', [ed.arcs[k].c, ed.arcs[k + 1].c], val[0], exprs[0]);
      if (val[1] != null) { ed.cons = ed.cons.filter((x) => !(x.kind === 'arc_radius' && x.refs[0] === k)); ed.cons.push({ kind: 'arc_radius', refs: [k], value: val[1] / 2, ...(exprs[1] ? { expr: `(${exprs[1]}) /. 2.` } : {}) }); }
    }
    else { dim('length', [l], val[0], exprs[0]); if (val[1] != null) dim('length', [l + 1], val[1], exprs[1]); }
    ed.changed();
  };
  document.getElementById('sketch-live')?.after(box);
  ins[0].focus(); ins[0].setSelectionRange(1, 1);
  return true;
}

// Segment de longueur L depuis le point s, à l'angle ang (degrés, ou null : direction du curseur)
// de la ligne de référence ; posé, puis coté (longueur, angle entre les deux lignes).
function typedLine(ed, s, L, ang, [eL, eA]) {
  const A = ed.pts[s], q = ed.hover ?? { x: A.x + 1, y: A.y }, phi = deg(Math.atan2(q.y - A.y, q.x - A.x));
  const ref = ang != null ? lineRef(ed, s, phi) : null, base = ref ? ref.dir : 0;
  const near = (a) => Math.abs(norm(phi - a)) < 6; // sans angle tapé : la direction du curseur, calée sur l'horizontale ou la verticale si elle en est à moins de 6°
  const th = ang == null ? ([0, 90, 180, -90].find(near) ?? phi) : [base + ang, base - ang].sort((u, v) => Math.abs(norm(u - phi)) - Math.abs(norm(v - phi)))[0];
  const i = ed.pts.push({ x: A.x + L * Math.cos((th * Math.PI) / 180), y: A.y + L * Math.sin((th * Math.PI) / 180) }) - 1, l = ed.lines.length;
  polyClick(ed, null, i);
  if (ed.lines.length === l) { ed.redraw(); return; }
  if (ang != null && Math.abs(norm(4 * th)) > 0.04) ed.cons = ed.cons.filter((c) => !(['horizontal', 'vertical'].includes(c.kind) && c.refs[0] === l)); // 1,5° tapé n'est pas « horizontale »
  ed.cons.push({ kind: 'length', refs: [l], value: L, ...(eL ? { expr: eL } : {}) });
  if (ref && ang > 0.5 && ang < 179.5) {
    // Sketch.angle : de la direction de la première ligne à celle de la seconde, telles que stockées.
    const dir = (k) => { const [a, b] = ed.lines[k]; return deg(Math.atan2(ed.pts[b].y - ed.pts[a].y, ed.pts[b].x - ed.pts[a].x)); };
    const t = norm(dir(l) - dir(ref.l)), refs = t >= 0 ? [ref.l, l] : [l, ref.l], v = Math.abs(t), same = Math.abs(v - ang) < 1e-6;
    ed.cons.push({ kind: 'angle', refs, value: same ? v : ang, ...(same ? {} : { ray: true }), ...(eA ? { expr: eA } : {}) }); // angle dessiné (sketch_angle.js)
  } // sans ligne au départ : angle depuis l'horizontale, tenu par la position seule
  ed.changed();
}

// Congé ou chanfrein sur une arête circulaire : le bord d'une face plane en disque (bout d'un
// tuyau ou d'un balayage, dessus d'un bossage ; Black Book ch. 6, crochet). L'outil est la
// révolution du coin à retirer autour de l'axe du disque, ôtée de la pièce ; la surface voisine
// est prise perpendiculaire à la face (cylindre), ce qui est le cas au bout d'un tuyau.
import { el, fmt } from './timeline.js';
import { num, row } from './dialogs.js';
import { frameCode } from './planes.js';

// Cercle du contour extérieur d'une face (repère de la face), ou null s'il n'est pas un cercle.
export function faceCircle(loops) {
  const area = (l) => Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
  const outer = loops.reduce((a, l) => (!a || area(l) > area(a) ? l : a), null);
  if (!outer || outer.length < 12) return null;
  const c = outer.reduce((s, p) => ({ x: s.x + p.x / outer.length, y: s.y + p.y / outer.length }), { x: 0, y: 0 });
  const d = outer.map((p) => Math.hypot(p.x - c.x, p.y - c.y)), R = d.reduce((a, b) => a + b, 0) / d.length;
  return Math.max(...d) - Math.min(...d) < 0.03 * R ? { x: c.x, y: c.y, R } : null;
}

const lit0 = (x) => { const s = Number(Number(Math.round(x * 1e4) / 1e4 + 0).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const lit = (x) => (x < 0 ? `(${lit0(x)})` : lit0(x));

export function roundCircularEdge(d, kind, f, circle) {
  const fillet = kind === 'fillet', P = { r: Math.min(2, circle.R / 2) };
  d.open(fillet ? 'CONGÉ D’ARÊTE' : 'CHANFREIN', [
    row('Arête', el('span', { className: 'hint', textContent: `cercle Ø${fmt(Math.round(circle.R * 200) / 100)}, bord de la face` })),
    row(fillet ? 'Rayon' : 'Distance', num(P.r, (v) => { P.r = v; }, { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
  ], {
    key: kind,
    ok: () => {
      if (!(P.r > 0)) return false;
      if (P.r >= circle.R) { d.ctx.notify(`${fillet ? 'Rayon' : 'Distance'} trop grand : moins de ${fmt(Math.round(circle.R * 100) / 100)} mm sur ce bord.`, true); return false; }
      const n = d.ctx.nextIndex(), name = `${fillet ? 'conge' : 'chanfrein'}${n}`, R = circle.R, r = P.r, a = R - r, W = R + r; // jusqu'à R + r : au bout d'un tuyau courbé, la surface s'écarte de l'axe du disque
      const v2 = (x, y) => `Geom.V2.v ${lit(x)} ${lit(y)}`, F = f.frame;
      const O = F.origin.clone().addScaledVector(F.x, circle.x).addScaledVector(F.y, circle.y);
      // Coin (rayon, hauteur) : de (R − r, −r) à (W, r), au-delà de la face aussi (le disque du bout
      // d'un balayage n'est plan qu'à un demi-millimètre près), moins le quart de cercle (congé) ou le triangle gardé (chanfrein).
      const prof = fillet
        ? `Profile.difference (Profile.polygon [ ${v2(a, -r)}; ${v2(W, -r)}; ${v2(W, r)}; ${v2(a, r)} ]) (Profile.translate (${v2(a, -r)}) (Profile.circle ~r:${lit(r)}))`
        : `Profile.polygon [ ${v2(R, -r)}; ${v2(W, -r)}; ${v2(W, r)}; ${v2(a, r)}; ${v2(a, 0)} ]`;
      d.ctx.insert(`  let%feat ${name} =\n    Shape.(revolve (${prof}) |> place (${frameCode({ ...F, origin: O })}))\n  in\n`, name, 'cut', n);
    },
  });
}

// Options avancées de l'extrusion (Black Book ch. 3, Extrude) : départ décalé (distance ou
// face), second côté, traversant, contour élargi ou réduit (jeu d'emboîtement), paroi mince. Repliées sous « Plus d'options » : le dialogue
// courant reste court.
import * as THREE from 'three';
import { el } from './timeline.js';
import { choice, row, mm } from './dialogs.js';
import { dims } from './dim_input.js';
import { faceSketch } from './planes.js';
import { lit, litp } from './code_text.js';

const FAR = 1000; // « traversant » : bien plus loin que toute pièce imprimable

// Contour décalé de k vers l'extérieur, coins en onglet (aperçu seulement ; le code passe par Profile.offset).
export function offsetOutline(pts, k) {
  const l = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p.x - q.x, p.y - q.y) > 1e-9; }), n = l.length;
  const area = l.reduce((s, p, i) => { const q = l[(i + 1) % n]; return s + p.x * q.y - q.x * p.y; }, 0), o = Math.sign(area) || 1;
  const nor = l.map((p, i) => { const q = l[(i + 1) % n], L = Math.hypot(q.x - p.x, q.y - p.y); return { x: (o * (q.y - p.y)) / L, y: (-o * (q.x - p.x)) / L }; });
  return l.map((p, i) => { const a = nor[(i + n - 1) % n], b = nor[i], c = Math.max(0.1, 1 + a.x * b.x + a.y * b.y); return { x: p.x + (k * (a.x + b.x)) / c, y: p.y + (k * (a.y + b.y)) / c }; });
}

// Rayon du plus grand disque qui tient dans une région three.js (trous compris) : un contour réduit
// d'autant disparaît. Grille, puis affinée autour du meilleur point ; au millième près.
export function inradius(shape) {
  const { shape: out, holes } = shape.extractPoints(32), rings = [out, ...holes], xs = out.map((p) => p.x), ys = out.map((p) => p.y);
  const inside = (x, y, l) => { let k = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i].y > y) !== (l[j].y > y) && x < ((l[j].x - l[i].x) * (y - l[i].y)) / (l[j].y - l[i].y) + l[i].x) k = !k; return k; };
  const dist = (x, y) => { let d = Infinity; for (const l of rings) for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    const a = l[j], b = l[i], ex = b.x - a.x, ey = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(a.x + t * ex - x, a.y + t * ey - y)); } return d; };
  const value = (x, y) => (inside(x, y, out) && !holes.some((h) => inside(x, y, h)) ? dist(x, y) : 0);
  let x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, best = { r: 0, x: x0, y: y0 };
  for (let pass = 0, n = 40; pass < 6 && w > 1e-4; pass++, n = 10) {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const x = x0 + (w * i) / n, y = y0 + (h * j) / n, r = value(x, y); if (r > best.r) best = { r, x, y }; }
    w = (4 * w) / n; h = (4 * h) / n; x0 = best.x - w / 2; y0 = best.y - h / 2;
  }
  return best.r;
}

// P : état du dialogue d'extrusion (h, dir, op, taper) ; changed() : aperçu à refaire.
export function extrudeMore(d, sk, P, changed) {
  const M = { h2: 5, start: 0, from: null, all: false, thin: 0, side: 'in', off: 0 }, C = dims(M, (k) => { if (k === 'start') M.from = null; if (k === 'thin') sideRow.hidden = !(M.thin > 0); changed(); });
  const side2 = row('Second côté', C.input('h2', { min: 0 }), mm()); side2.id = 'extrude-h2'; side2.hidden = true;
  const startIn = C.input('start'); startIn.id = 'extrude-start';
  // Jeu : le même dessin, creusé tel quel puis réduit de 0,2 mm, donne une pièce qui entre dans son logement.
  const offIn = C.input('off'); offIn.id = 'extrude-offset';
  const pick = Object.assign(el('button', { textContent: 'Depuis…', id: 'extrude-from', title: 'Partir d’une face plane parallèle (cliquez-la)' }), { onclick: () => d.ctx.pickFace('Cliquez la face plane d’où part l’extrusion', (hit, f) => {
    if (Math.abs(Math.abs(f.frame.z.dot(sk.frame.z)) - 1) > 1e-6) { d.ctx.notify('Départ : la face doit être parallèle au plan de l’esquisse.', true); return; }
    C.set('start', Math.round(f.frame.origin.clone().sub(sk.frame.origin).dot(sk.frame.z) * 1e4) / 1e4 + 0);
    M.from = faceSketch(d.ctx.journal?.(), f).upto; startIn.value = String(M.start); changed(); // face de la pièce : départ écrit Face.upto, qui la suit
  }) });
  const all = Object.assign(el('input', { type: 'checkbox', id: 'extrude-all' }), { onchange: () => { M.all = all.checked; changed(); } });
  const sideRow = row('Côté de la paroi', choice({ in: 'Intérieur', out: 'Extérieur', mid: 'Centrée' }, M.side, (v) => { M.side = v; changed(); })); sideRow.hidden = true;
  const box = el('details', { id: 'extrude-more' }, el('summary', { textContent: 'Plus d’options' }),
    row('Départ', startIn, mm(), ...(d.ctx.pickFace && !d.ctx.isEmpty() ? [pick] : [])),
    ...(d.ctx.isEmpty() ? [] : [row('Traversant', all)]),
    Object.assign(row('Décalage du contour', offIn, mm()), { title: 'Contour élargi (positif) ou réduit (négatif), trous compris : −0.2 pour qu’une pièce entre dans son logement avec 0,2 mm de jeu' }),
    row('Paroi mince', C.input('thin', { min: 0 }), mm()), sideRow);
  const walls = () => (M.side === 'in' ? [0, -M.thin] : M.side === 'out' ? [M.thin, 0] : [M.thin / 2, -M.thin / 2]);
  const active = () => M.start !== 0 || C.any('start') || M.all || M.thin > 0 || M.off !== 0 || C.any('off') || P.dir === 'two';
  return {
    rows: [side2, box], M, active,
    refresh() { side2.hidden = P.dir !== 'two' || M.all; },
    // Étendue le long de la normale, en mm : [bas, hauteur].
    span(far = FAR) {
      if (M.all) return P.dir === 'one' ? [M.start, far] : P.dir === 'flip' ? [M.start - far, far] : [M.start - far, 2 * far];
      return { one: [M.start, P.h], flip: [M.start - P.h, P.h], sym: [M.start - P.h / 2, P.h], two: [M.start - M.h2, P.h + M.h2] }[P.dir];
    },
    // Régions three.js de l'aperçu, décalées, puis creusées en paroi mince.
    shapes(list) {
      const shape = (pts, P) => new P(pts.map((p) => new THREE.Vector2(p.x, p.y)));
      if (M.off) list = list.map((s) => { const { shape: out, holes } = s.extractPoints(32), t = shape(offsetOutline(out, M.off), THREE.Shape); t.holes = holes.map((h) => shape(offsetOutline(h, -M.off), THREE.Path)); return t; });
      if (!(M.thin > 0)) return list;
      const [o, i] = walls();
      return list.flatMap((s) => { const { shape: out, holes } = s.extractPoints(32); return [[out, 1], ...holes.map((h) => [h, -1])].map(([c, k]) => { // un trou s'épaissit dans l'autre sens
        const w = shape(offsetOutline(c, k > 0 ? o : -i), THREE.Shape); w.holes.push(shape(offsetOutline(c, k > 0 ? i : -o), THREE.Path)); return w; }); });
    },
    // list : les régions choisies (aperçu, avant décalage).
    error(list = []) {
      if (M.off < 0 && list.length) {
        const r = Math.min(...list.map(inradius));
        if (-M.off >= r - 1e-3) return `Décalage du contour : réduit de ${String(-M.off).replace('.', ',')} mm, le contour disparaît. Réduisez-le de moins de ${String(Math.round(r * 100) / 100).replace('.', ',')} mm.`;
      }
      if (P.dir === 'two' && !(M.h2 > 0) && !M.all) return 'Deux côtés : la seconde distance doit être positive.';
      if (M.all && (P.op === 'join' || P.op === 'new')) return 'Traversant : choisissez Couper ou Intersection.';
      if (P.taper && (M.all || M.thin > 0 || P.dir === 'two')) return 'Dépouille : seulement d’un côté, à une distance donnée, sans paroi mince.';
      if (P.taper && (M.off || C.any('off'))) return 'Dépouille et décalage du contour : l’un ou l’autre.';
      if (M.thin < 0) return 'Paroi mince : une épaisseur positive.';
      return null;
    },
    // Code du solide : hc hauteur, esq profil, tp dépouille, PL plan, eps : dépasser de la face de départ.
    code({ hc, esq, tx, tp, PL, eps }) {
      // Cotes liées à des paramètres : nommées avec h dans un même « let … and … », où un
      // paramètre appelé h garde sa valeur.
      const lets = [...(M.all ? [] : [`h = ${hc}`]), ...(tx ? [`depouille = ${tx}`] : [])], use = (k, name) => { if (!C.any(k)) return C.code(k); if (!lets.some((l) => l.startsWith(`${name} =`))) lets.push(`${name} = ${C.code(k)}`); return name; };
      if (M.off || C.any('off')) esq = `(Profile.offset ${use('off', 'decalage')} ${esq})`;
      const zero = !M.from && !M.start && !C.any('start'), s = M.from ? `(${M.from(PL)})` : use('start', 'depart'), e = eps && zero ? 0.01 : 0;
      const plus = (a, b) => (zero ? b : `${a} ${b}`);
      let lo, h;
      if (M.all) { h = lit((P.dir === 'one' || P.dir === 'flip' ? FAR : 2 * FAR) + e); lo = P.dir === 'one' ? (zero ? litp(-e) : s) : zero ? lit(-FAR) : `${s} -. ${lit(FAR)}`; }
      else if (P.dir === 'two') { const h2 = use('h2', 'h2'); h = `(h +. ${h2})`; lo = plus(s, `-. ${h2}`); }
      else { h = e ? `(h +. ${lit(e)})` : 'h'; lo = { one: zero ? litp(-e) : s, flip: plus(s, '-. h'), sym: plus(s, '-. h /. 2.') }[P.dir]; }
      const linked = C.any('thin'), t = M.thin > 0 ? use('thin', 'paroi') : '', off = (k, text) => (k ? `(offset ${linked ? text : litp(k)} ${esq})` : esq);
      const [o, i] = walls(), prof = M.thin > 0 ? `Profile.(difference ${off(o, M.side === 'mid' ? `(${t} /. 2.)` : t)} ${off(i, M.side === 'mid' ? `(-. ${t} /. 2.)` : `(-. ${t})`)})` : esq;
      return `${lets.length ? `let ${lets.join(' and ')} in\n    ` : ''}Shape.(extrude ${tp}~h:${h} ${/ /.test(prof) && !prof.startsWith('(') ? `(${prof})` : prof} |> translate (Geom.V3.v 0. 0. (${lo})) |> place ${PL})`;
    },
  };
}

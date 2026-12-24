// Engrenages (Cad_parts.Gear) : roue droite, ou roue conique pour un renvoi d'angle à 90°.
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { num, choice, row, BODY_OPS } from './dialogs.js';
import { lit } from './dialogs_features.js';
import { placing, placed } from './dialogs_thread.js';

const unit = (t) => el('span', { className: 'unit', textContent: t });

// Cotes calculées, comme Cad_parts.Gear : rayon primitif, et pour une conique l'angle du cône et
// la plus petite distance de montage (base → sommet du cône).
export function gearSizes(P) {
  const rp = (P.m * P.z) / 2; if (P.kind === 'spur') return { rp, h: P.w + P.hubL };
  const d = Math.atan2(P.z, P.mate), least = rp / Math.tan(d) + 1.25 * P.m * Math.sin(d), mount = P.mount || least;
  return { rp, d, least, mount, h: mount - rp / Math.tan(d) + P.w * Math.cos(d) };
}

export function gear(d) {
  const P = { kind: 'spur', m: 2, z: 20, mate: 20, w: 8, bore: 5, hubD: 0, hubL: 0, mount: 0, gap: 0.15, axis: 'Z', pos: { x: 0, y: 0, z: 0 }, op: 'join' };
  const empty = d.ctx.isEmpty(), hint = el('div', { className: 'hint', id: 'gear-hint' });
  const cyl = (r0, r1, h, z) => { const g = new THREE.CylinderGeometry(r1, r0, h, 48); g.rotateX(Math.PI / 2); g.translate(0, 0, z + h / 2); return new THREE.Mesh(g); };
  const bad = () => {
    if (!(P.m > 0 && P.w > 0 && P.gap >= 0 && P.bore >= 0) || !Number.isInteger(P.z) || P.z < 4) return 'module et largeur positifs, au moins 4 dents';
    const g = gearSizes(P), root = g.rp - 1.25 * P.m * (P.kind === 'bevel' ? Math.cos(g.d) : 1);
    if (P.kind === 'bevel') {
      if (!Number.isInteger(P.mate) || P.mate < 4) return 'la roue conjuguée a au moins 4 dents';
      if (P.mount && P.mount < g.least - 1e-9) return `distance de montage d’au moins ${fmt(Math.ceil(g.least * 100) / 100)} mm`;
      if (P.w * Math.cos(g.d) >= (0.9 * g.rp) / Math.tan(g.d)) return 'largeur trop grande : les dents atteindraient le sommet du cône';
    } else if (P.hubL && !(P.hubD > 0)) return 'moyeu : donnez aussi son diamètre';
    const least = P.kind === 'bevel' ? root * (1 - (P.w * Math.cos(g.d) * Math.tan(g.d)) / g.rp) : root;
    if (P.bore && (P.bore / 2 >= least || (P.hubD && P.bore >= P.hubD))) return 'alésage trop gros pour le moyeu ou le pied des dents';
    return null;
  };
  const preview = () => {
    const b = bad(), g = gearSizes(P);
    hint.textContent = b ? `Impossible : ${b}.` : P.kind === 'spur'
      ? `Diamètre primitif ${fmt(2 * g.rp)} mm ; entraxe de deux roues : ${fmt(P.m)} × (z1 + z2) / 2. Une dent est sur l’axe x.`
      : `Sommet du cône à ${fmt(g.mount)} mm de la base (au moins ${fmt(Math.ceil(g.least * 100) / 100)}) : les deux roues engrènent quand leurs sommets coïncident, une dent (axe x) face à un creux (angle : ${fmt(180 / P.z)}°).`;
    if (b) { d.setPreview(null); return; }
    const o = new THREE.Group();
    if (P.kind === 'spur') { if (P.hubL) o.add(cyl(P.hubD / 2, P.hubD / 2, P.hubL, 0)); o.add(cyl(g.rp + P.m, g.rp + P.m, P.w, P.hubL)); }
    else { const h = P.w * Math.cos(g.d), z = g.h - h, r = (P.hubD || 2 * (g.rp - P.m)) / 2; if (z > 0) o.add(cyl(r, r, z, 0)); o.add(cyl(g.rp + P.m * Math.cos(g.d), (g.rp + P.m * Math.cos(g.d)) * (1 - (h * Math.tan(g.d)) / g.rp), h, z)); }
    d.setPreview(placed(P, o), P.op === 'cut' ? 0xe74c3c : 0x2ecc71);
  };
  const n = (k, o) => num(P[k], (v) => { P[k] = v; preview(); }, o);
  const mate = row('Dents de l’autre', n('mate', { min: 4, step: 1 })), mount = row('Montage', n('mount', { min: 0 }), unit('mm (0 : au plus court)')), hubL = row('Longueur du moyeu', n('hubL', { min: 0 }), unit('mm'));
  const sync = () => { mate.hidden = mount.hidden = P.kind !== 'bevel'; hubL.hidden = P.kind === 'bevel'; preview(); };
  const xyz = el('span', { className: 'xyz' }, ...['x', 'y', 'z'].map((k) => num(P.pos[k], (v) => { P.pos[k] = v; preview(); })));
  d.open('ENGRENAGE', [
    row('Type', choice({ spur: 'Droit', bevel: 'Conique (axes à 90°)' }, P.kind, (v) => { P.kind = v; sync(); })),
    row('Module', n('m', { min: 0, step: 0.25 }), unit('mm')), row('Nombre de dents', n('z', { min: 4, step: 1 })), mate,
    row('Largeur', n('w', { min: 0 }), unit('mm')), row('Alésage', n('bore', { min: 0 }), unit('mm')), row('Diamètre du moyeu', n('hubD', { min: 0 }), unit('mm')), hubL, mount,
    row('Jeu', n('gap', { min: 0, step: 0.05 }), unit('mm')),
    row('Axe', choice({ X: 'X', Y: 'Y', Z: 'Z' }, P.axis, (v) => { P.axis = v; preview(); })), row('Position', xyz),
    row('Opération', empty ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, (v) => { P.op = v; preview(); })), hint,
  ], {
    key: 'gear',
    ok: () => {
      const b = bad(); if (b) { d.ctx.notify(`Engrenage : ${b}.`, true); return false; }
      const i = d.ctx.nextIndex(), name = `engrenage${i}`, common = `${P.gap ? ` ~backlash:${lit(P.gap)}` : ''}${P.bore ? ` ~bore:${lit(P.bore)}` : ''}`;
      const call = P.kind === 'spur' ? `wheel ~module_:${lit(P.m)} ~teeth:${P.z} ~width:${lit(P.w)}${common}${P.hubL ? ` ~hub:(${lit(P.hubD)}, ${lit(P.hubL)})` : ''}`
        : `bevel ~module_:${lit(P.m)} ~teeth:${P.z} ~mate:${P.mate} ~width:${lit(P.w)}${common}${P.hubD ? ` ~hub:${lit(P.hubD)}` : ''}${P.mount ? ` ~mount:${lit(P.mount)}` : ''}`;
      d.ctx.insert(`  let%feat ${name} = Shape.(Cad_parts.Gear.${call} ()${placing(P)}) in\n`, name, P.op, i);
    },
  });
  sync();
}

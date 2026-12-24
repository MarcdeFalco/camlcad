// Ressort (Black Book ch. 3, Coil) : fil rond ou carré, à droite ou à gauche, cylindrique ou
// conique, donné par ses tours ou sa hauteur (Cad_parts.Swept.spring).
import * as THREE from 'three';
import { el } from './timeline.js';
import { num, choice, row, BODY_OPS } from './dialogs.js';

const lit = (x) => { const s = Number(Number(x).toPrecision(10)).toString(); return /[.e]/.test(s) ? s : s + '.'; };
const litp = (x) => (Number(x) < 0 ? `(${lit(x)})` : lit(x));
const COLOR = { join: 0x2ecc71, cut: 0xe74c3c, intersect: 0x3d8bff };
const mm = () => el('span', { className: 'unit', textContent: 'mm' });
class Helix extends THREE.Curve {
  constructor(P) { super(); this.P = P; }
  getPoint(t, out = new THREE.Vector3()) { const { P } = this, a = (P.left ? -1 : 1) * 2 * Math.PI * P.turns * t, r = P.R + (P.R1 - P.R) * t; return out.set(r * Math.cos(a), r * Math.sin(a), P.pitch * P.turns * t); }
}

export function springDialog(d) {
  const P = { R: 15, R1: 15, rt: 3, pitch: 8, turns: 4, wire: 'Round', left: false, axis: 'z', pos: { x: 0, y: 0, z: 0 }, op: 'join' };
  const r4 = (x) => Math.round(x * 1e4) / 1e4;
  const preview = () => {
    if (![P.R, P.R1, P.rt, P.pitch, P.turns].every((x) => x > 0)) { d.setPreview(null); return; }
    const g = new THREE.TubeGeometry(new Helix(P), Math.min(1500, Math.ceil(32 * P.turns)), P.rt, 8);
    if (P.axis === 'x') g.rotateY(Math.PI / 2); else if (P.axis === 'y') g.rotateX(-Math.PI / 2);
    g.translate(P.pos.x, P.pos.y, P.pos.z); d.setPreview(new THREE.Mesh(g), COLOR[P.op]);
  };
  const set = (k) => (v) => { P[k] = v; preview(); };
  // Tours et hauteur : la même grandeur ; celle qu'on tape corrige l'autre.
  const turns = num(P.turns, (v) => { P.turns = v; height.value = String(r4(v * P.pitch)); preview(); }, { min: 0 });
  const height = num(P.turns * P.pitch, (v) => { P.turns = v / P.pitch; turns.value = String(r4(P.turns)); preview(); }, { min: 0 });
  const pitch = num(P.pitch, (v) => { P.pitch = v; height.value = String(r4(v * P.turns)); preview(); }, { min: 0 });
  let cone = false; // rayon du haut touché : il ne suit plus celui du bas
  const top = num(P.R1, (v) => { cone = true; P.R1 = v; preview(); }, { min: 0 });
  const empty = d.ctx.isEmpty();
  d.open('RESSORT (HÉLICE)', [
    row('Rayon (axe)', num(P.R, (v) => { P.R = v; if (!cone) { P.R1 = v; top.value = String(v); } preview(); }, { min: 0 }), mm()),
    row('Rayon du haut', top, mm()),
    row('Rayon du fil', num(P.rt, set('rt'), { min: 0 }), mm()),
    row('Section', choice({ Round: 'Ronde', Square: 'Carrée' }, P.wire, set('wire'))),
    row('Pas', pitch, mm()), row('Tours', turns), row('Hauteur', height, mm()),
    row('Sens', choice({ right: 'À droite', left: 'À gauche' }, 'right', (v) => { P.left = v === 'left'; preview(); })),
    row('Axe', choice({ z: 'Z', x: 'X', y: 'Y' }, P.axis, set('axis'))),
    row('Position', el('span', { className: 'xyz' }, ...['x', 'y', 'z'].map((k) => num(P.pos[k], (v) => { P.pos[k] = v; preview(); })))),
    row('Opération', empty ? el('span', { className: 'hint', textContent: 'Nouveau corps' }) : choice(BODY_OPS, P.op, set('op'))),
  ], {
    key: 'coil',
    ok: () => {
      const no = (m) => { d.ctx.notify(`Ressort : ${m}.`, true); return false; };
      if (![P.R, P.R1, P.rt, P.pitch, P.turns].every((x) => x > 0)) return no('toutes les cotes doivent être positives');
      if (!(P.pitch > 2 * P.rt)) return no('le pas doit dépasser le diamètre du fil');
      if (Math.min(P.R, P.R1) <= P.rt) return no('le fil touche l’axe, agrandissez le rayon');
      const n = d.ctx.nextIndex(), name = `ressort${n}`;
      const opts = `${P.wire === 'Square' ? '~wire:Square ' : ''}${P.left ? '~left:true ' : ''}${P.R1 !== P.R ? `~r_end:${lit(P.R1)} ` : ''}`;
      const turn = { z: '', x: ' |> rotate ~axis:Geom.V3.ey ~deg:90.', y: ' |> rotate ~axis:Geom.V3.ex ~deg:(-90.)' }[P.axis];
      const at = P.pos.x || P.pos.y || P.pos.z ? ` |> translate (Geom.V3.v ${litp(P.pos.x)} ${litp(P.pos.y)} ${litp(P.pos.z)})` : '';
      d.ctx.insert(`  let%feat ${name} =\n    Shape.(Cad_parts.Swept.(spring ${opts}~r:${lit(P.R)} ~d:${lit(2 * P.rt)} ~pitch:${lit(P.pitch)} ~h:${lit(r4(P.pitch * P.turns))} ())${turn}${at})\n  in\n`, name, P.op, n);
    },
  });
  preview();
}

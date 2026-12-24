// Dialogues boîte, cylindre, sphère et tore.
// Complète la classe Dialogs (dialogs.js).
import * as THREE from 'three';
import { el } from './timeline.js';
import { dimInput, dims } from './dim_input.js';
import { dimCode, BODY_OPS, OP_COLOR, choice, row, xyz } from './dialog_controls.js';

export const withPrimitives = (Base) => class extends Base {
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
        if ({ box: ['l', 'w', 'h'], cylinder: ['r', 'h'], sphere: ['r'], torus: ['R', 'rt'] }[kind].some((k) => !(P[k] > 0)) || (kind === 'torus' && P.rt >= P.R)) { this.ctx.notify(kind === 'torus' && P.rt >= P.R ? 'Tore : le tube doit être plus fin que le rayon de l’axe.' : `Dimensions : des valeurs strictement positives (${kind === 'box' ? 'une boîte plate' : 'une cote nulle'} ne donne pas de solide).`, true); return false; }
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
};

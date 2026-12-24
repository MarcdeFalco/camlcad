// Dialogue de révolution d'une esquisse.
// Complète la classe Dialogs (dialogs.js).
import * as THREE from 'three';
import { el } from './timeline.js';
import { lit, litp, v3, named, planDecl, BODY_OPS, contents, OP_COLOR, num, choice, row } from './dialog_controls.js';

export const withRevolve = (Base) => class extends Base {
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
};

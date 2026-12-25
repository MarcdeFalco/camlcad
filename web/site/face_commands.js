// Commandes qui commencent par un clic sur une face plane de la pièce (Black Book ch. 4 et 6) :
// perçage, pousser/tirer, congé et chanfrein (une arête, ou ses deux faces).
import * as THREE from 'three';
import * as feats from './dialogs_features.js';
import { faceLoops, frameCode, faceSketch, loopCircle } from './planes.js';
import { hole } from './dialogs_hole.js';
import { threadRod, threadFace } from './dialogs_thread.js';
import { cylinderFace } from './cylinder_face.js';
import { edgeFinish, edgeUnder, edgeMark, sharedEdge } from './dialogs_edge.js';
import { roundEdge, roundFinish, roundMark } from './dialogs_edge_round.js';
import { loopEdge, loopFinish, loopMark } from './dialogs_edge_loop.js';
import { textDialog, cylinderText } from './dialogs_text.js';
import { bossDialog, snapDialog } from './dialogs_fasten.js';
import { gridDialog } from './dialogs_grid.js';

// Centre de gravité d'un contour (coordonnées de la face), au centième.
function centre(l) {
  let A = 0, x = 0, y = 0;
  l.forEach((p, i) => { const q = l[(i + 1) % l.length], c = p.x * q.y - q.x * p.y; A += c; x += (p.x + q.x) * c; y += (p.y + q.y) * c; });
  return { x: Math.round((x / (3 * A)) * 100) / 100, y: Math.round((y / (3 * A)) * 100) / 100 };
}

export class FaceCommands {
  // ctx : mesh() (maillage évalué), hint(texte|null), notify(texte, erreur?), dialogs
  constructor(ctx) {
    this.ctx = ctx; this.act = null;
    const { dialogs } = ctx, mesh = () => ctx.mesh(), sketchOf = (f) => faceSketch(dialogs.ctx.journal(), f);
    // « Traversant » : jusqu'au point de la pièce le plus loin sous la face, plus 1 mm.
    const through = (p, n) => { const V = mesh().vertices; let d = 0; for (let i = 0; i < V.length; i += 3) d = Math.max(d, (p.x - V[i]) * n.x + (p.y - V[i + 1]) * n.y + (p.z - V[i + 2]) * n.z); return Math.ceil(Math.round((d + 1) * 1e3) / 1e3); }; // arrondi : le point cliqué est à 1e-6 près sur la face
    // Congé, chanfrein : un clic sur l'arête ; sinon une face, puis l'autre.
    const edge = (kind) => {
      const finish = (f1, f2, picked) => {
        const l1 = faceLoops(mesh(), f1), e = sharedEdge(f1, l1, f2), mid = e && e.p0.clone().addScaledVector(e.e, e.len / 2);
        const round = picked?.round ?? (!picked && e && roundEdge(mesh(), f1, f2, mid));
        if (round) { roundFinish(dialogs, kind, round); return; }
        // Le tour entier de la face : d'office s'il n'a pas de coin vif, ou sur un arc ; sinon au choix.
        const loop = picked?.loop ?? (e && loopEdge(mesh(), f1, f2, mid));
        const whole = loop && (() => loopFinish(dialogs, kind, loop, picked?.curved ? null : single));
        const single = () => edgeFinish(dialogs, kind, f1, l1, f2, faceLoops(mesh(), f2), mesh(), whole);
        if (loop?.smooth || picked?.curved) whole(); else single();
      };
      this.start('Cliquez une arête, ou l’une de ses deux faces', (h1, f1) => setTimeout(() => {
        ctx.showFace?.(f1);
        this.start('Cliquez la seconde face de l’arête', (h2, f2) => { ctx.showFace?.(null); finish(f1, f2); });
      }));
      if (this.act) this.edge = finish;
    };
    // Clic près du centre d'un bord rond, ou du centre de la face : perçage centré (accroche de 12 pixels).
    // rims : aussi au bord d'un trou rond (son centre est dans le vide, on clique la face à côté) :
    // lamer ou agrandir un trou déjà percé, comme en désignant son arête dans Fusion.
    const centred = (hit, f, rims = false) => {
      const { camera, renderer } = dialogs.ctx.viewport, mm = (12 * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * hit.distance) / renderer.domElement.clientHeight, W = (c) => f.frame.origin.clone().addScaledVector(f.frame.x, c.x).addScaledVector(f.frame.y, c.y);
      const loops = faceLoops(mesh(), f), circles = loops.map(loopCircle), cs = [...circles.filter(Boolean).map(({ c }) => c), ...(loops.length === 1 ? [centre(loops[0])] : [])].map(W).sort((a, b) => a.distanceTo(hit.point) - b.distanceTo(hit.point));
      if (cs.length && cs[0].distanceTo(hit.point) < mm) return cs[0];
      const area = (l) => { const X = l.map((p) => p.x), Y = l.map((p) => p.y); return (Math.max(...X) - Math.min(...X)) * (Math.max(...Y) - Math.min(...Y)); }, outer = loops.reduce((m, l, i) => (area(l) > area(loops[m]) ? i : m), 0);
      const holes = rims ? circles.map((k, i) => (k && i !== outer ? { at: W(k.c), r: k.r } : null)).filter(Boolean) : [];
      const rim = holes.map((h) => ({ ...h, d: h.at.distanceTo(hit.point) - h.r })).filter((h) => h.d >= -1e-6 && h.d < Math.max(mm, 0.3 * h.r)).sort((a, b) => a.d - b.d)[0];
      return rim ? rim.at : hit.point.clone();
    };
    this.commands = {
      hole: () => this.start('Cliquez sur une face plane, à l’endroit du perçage', (hit, f) => { const p = centred(hit, f, true); hole(dialogs, p, f.frame, through(p, f.frame.z), faceLoops(mesh(), f), sketchOf(f), !p.equals(hit.point)); }),
      // Face d'un cylindre : ses facettes ne sont pas des faces ; en tirer une ferait une ailette.
      presspull: () => this.start('Cliquez la face plane à pousser ou tirer', (hit, f) => (cylinderFace(mesh(), hit.faceIndex) ? ctx.notify('Pousser/tirer : cette face est courbe (cylindre). Pour changer son rayon, modifiez l’étape qui la crée (double-clic dans la frise).', true) : feats.pressPull(dialogs, f, faceLoops(mesh(), f), false, faceSketch(dialogs.ctx.journal(), f, true)))),
      fillet: () => edge('fillet'), chamfer: () => edge('chamfer'),
      // Filetage d'une face cylindrique (arbre ou trou) ; tige seule : « Tige filetée ».
      thread: () => this.start('Cliquez la face cylindrique à fileter (arbre ou trou)', (hit) => {
        const c = cylinderFace(mesh(), hit.faceIndex);
        if (c) threadFace(dialogs, c, hit.point.clone()); else ctx.notify('Filetage : cette face n’est pas un cylindre. Pour une vis seule, « Tige filetée ».', true);
      }),
      rod: () => threadRod(dialogs),
      text: () => this.start('Cliquez où écrire, au centre du texte : face plane ou flanc d’un arbre', (hit, f) => { const c = cylinderFace(mesh(), hit.faceIndex); if (c) cylinderText(dialogs, hit.point.clone(), c); else textDialog(dialogs, centred(hit, f), f.frame, sketchOf(f)); }),
      boss: () => this.start('Cliquez la face plane où poser le bossage', (hit, f) => bossDialog(dialogs, hit.point.clone(), f, faceLoops(mesh(), f))),
      snap: () => this.start('Cliquez la face plane où poser le clip', (hit, f) => snapDialog(dialogs, hit.point.clone(), f, faceLoops(mesh(), f))),
      grid: () => this.start('Cliquez la face plane à ajourer', (hit, f) => gridDialog(dialogs, hit.point.clone(), f, faceLoops(mesh(), f), mesh())),
      // Plan milieu (ch. 3, Midplane) : entre deux faces planes parallèles.
      midplane: () => this.start('Cliquez la première face', (h1, f1) => setTimeout(() => this.start('Cliquez la seconde face (parallèle)', (h2, f2) => {
        const n = f1.frame.z;
        if (Math.abs(Math.abs(n.dot(f2.frame.z)) - 1) > 1e-6) { ctx.notify('Plan milieu : les faces ne sont pas parallèles.', true); return; }
        const d = f2.frame.origin.clone().sub(f1.frame.origin).dot(n);
        ctx.insertPlane(`(* construction *) ${frameCode({ ...f1.frame, origin: f1.frame.origin.clone().addScaledVector(n, d / 2) })}`);
      }))),
      // Plan par trois points (ch. 3) : trois clics sur la pièce, accrochés aux sommets proches.
      plane3: () => {
        const pts = [];
        const snap = (hit) => {
          const V = mesh().vertices, T = mesh().triangles, t = hit.faceIndex;
          let best = hit.point.clone(), d0 = 2;
          for (let k = 0; k < 3; k++) { const i = T[3 * t + k], v = new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]); const d = v.distanceTo(hit.point); if (d < d0) { d0 = d; best = v; } }
          return best;
        };
        const ask = () => this.start(`Point ${pts.length + 1} sur 3 du plan`, (hit) => {
          pts.push(snap(hit));
          if (pts.length < 3) { setTimeout(ask); return; }
          const [a, b, c] = pts, x = b.clone().sub(a), z = x.clone().cross(c.clone().sub(a));
          if (x.length() < 1e-6 || z.length() < 1e-6) { ctx.notify('Plan : trois points alignés ou confondus.', true); return; }
          x.normalize(); z.normalize();
          ctx.insertPlane(`(* construction *) ${frameCode({ origin: a, x, y: z.clone().cross(x), z })}`);
        });
        ask();
      },
    };
  }
  // Extrusion d'une face plane (sans esquisse), même dialogue que Pousser/tirer.
  extrude(f) { this.ctx.clearFace?.(); feats.pressPull(this.ctx.dialogs, f, faceLoops(this.ctx.mesh(), f), true, faceSketch(this.ctx.dialogs.ctx.journal(), f, true)); }
  get active() { return this.act != null; }
  // Arête survolée pendant Congé ou Chanfrein : montrée avant le clic.
  hover(e) {
    if (!this.edge) return;
    const { viewport: vp } = this.ctx, u = e.buttons ? null : edgeUnder(vp, this.ctx.mesh(), e, (this.cache ??= {}));
    this.unmark();
    const { round, loop } = u ? this.contourOf(u) : {};
    if (round) vp.scene.add((this.mark = roundMark(vp, round)));
    else if (loop && (loop.smooth || u.curved)) vp.scene.add((this.mark = loopMark(loop)));
    else if (u && !u.curved) vp.scene.add((this.mark = edgeMark(vp, u.a, u.b)));
  }
  // Bord rond entier, ou tour de face, sous la souris (gardé tant qu'on reste sur la même facette).
  contourOf(u) {
    const k = this.cache, { mid } = u;
    if (k.at?.f1 !== u.f1 || k.at.mid.distanceTo(mid) > 1e-6) {
      const round = u.curved ? roundEdge(this.ctx.mesh(), u.f1, u.f2, mid) : null;
      k.at = { f1: u.f1, mid, round, loop: round ? null : loopEdge(this.ctx.mesh(), u.f1, u.f2, mid) };
    }
    return k.at;
  }
  unmark() { if (this.mark) { this.ctx.viewport.scene.remove(this.mark); this.mark.geometry.dispose(); this.mark = null; } }
  // Clic pendant Congé ou Chanfrein : vrai s'il a pris une arête.
  pickEdge(e) {
    const u = this.edge && edgeUnder(this.ctx.viewport, this.ctx.mesh(), e, (this.cache ??= {}));
    if (!u) return false;
    const { round, loop } = this.contourOf(u);
    if (u.curved && !round && !loop) { this.ctx.notify('Congé et chanfrein : arêtes droites, bords ronds et tours de faces planes seulement.', true); return true; }
    const finish = this.edge; this.cancel(); finish(u.f1, u.f2, { round, loop, curved: u.curved });
    return true;
  }
  start(text, act) {
    const m = this.ctx.mesh();
    if (!m || !m.triangles.length) { this.ctx.notify('Pas de pièce.', true); return; }
    this.act = act; document.body.classList.add('pick-face'); this.ctx.hint(`${text} (Échap pour annuler).`);
  }
  cancel() { this.act = this.edge = null; this.unmark(); document.body.classList.remove('pick-face'); this.ctx.showFace?.(null); this.ctx.hint(null); }
  onFace(hit, f) { const a = this.act; this.cancel(); a(hit, f); }
}

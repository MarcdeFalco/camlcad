// Accroches d'une liaison dans la vue (Black Book ch. 7, Joint Origin) : sous le curseur, le
// centre d'un cercle ou d'une sphère (Cad.Rim), d'une face plane, un sommet ou un milieu d'arête. Chaque accroche
// est un repère (z : axe de la liaison) et le code qui le retrouve quand les paramètres changent.
import * as THREE from 'three';
import { planarFace, faceLoops, frameOfPlane, faceRef, loopCircle } from './planes.js';
import { atCode } from './components.js';
import { num } from './assembly_code.js';

const NEAR = 14; // pixels
const toMatrix = (f, o = f.origin) => new THREE.Matrix4().makeBasis(f.x, f.y, f.z).setPosition(o);
const vec = (a) => new THREE.Vector3(...a);
export const flipCode = (c) => (/^Geom\.Frame\.flip \(([\s\S]*)\)$/.exec(c)?.[1] ?? `Geom.Frame.flip (${c})`);
export const flipMatrix = (m) => m.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI));

// Facette d'une surface courbe : un voisin de taille comparable fait avec elle un petit angle. (Une
// plaque prolongée par un arrondi touche aussi une facette presque parallèle, mais bien plus petite.)
function curved(mesh, f) {
  const V = mesh.vertices, T = mesh.triangles, p = (i) => new THREE.Vector3(V[3 * i], V[3 * i + 1], V[3 * i + 2]), own = new Set(f.tris);
  const area = (tris) => tris.reduce((w, t) => { const a = p(T[3 * t]); return w + p(T[3 * t + 1]).sub(a).cross(p(T[3 * t + 2]).sub(a)).length(); }, 0), size = area(f.tris);
  for (const t of f.tris) for (let k = 0; k < 3; k++) {
    const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)];
    for (const u of mesh.edges.get(i < j ? `${i},${j}` : `${j},${i}`)) if (!own.has(u)) {
      const a = p(T[3 * u]), n = p(T[3 * u + 1]).sub(a).cross(p(T[3 * u + 2]).sub(a)).normalize(), c = n.dot(f.plane.n);
      if (c > Math.cos((25 * Math.PI) / 180) && c < 1 - 1e-6 && area(planarFace(mesh, u).tris) > 0.2 * size) return true;
    }
  }
  return false;
}

export class JointSnap {
  // ctx : mech, viewport, requestRims(), features(nom de pièce) (étapes du journal de cette pièce)
  constructor(ctx) { this.ctx = ctx; this.rims = null; this.onPick = null; this.glyph = null; this.marks = []; this.skip = null; }
  get active() { return this.onPick != null; }
  // Attend un clic ; onPick({ part, code, matrix, label }). skip : rang de la pièce déjà choisie,
  // qui ne peut pas être la seconde (l'alésage autour du piston qu'on vise).
  start(onPick, skip = null) { this.onPick = onPick; this.skip = skip; if (!this.rims) this.ctx.requestRims(); }
  pause() { this.onPick = null; this.show(null); }
  stop() { this.whole = null; this.pause(); this.clearMarks(); }
  reset() { this.rims = null; if (this.active) this.ctx.requestRims(); }
  onRims(m) { this.rims = m.parts.map((l) => l.map((c) => ({ ...c, center: vec(c.center), normal: vec(c.normal) }))); this.kept = new Map(); }

  // Cercles vraiment présents sur la pièce finie : au moins trois sommets du maillage dessus.
  // dz : écart du bord fini au cercle de l'outil (une poche dépasse de 0,01 de sa face).
  circles(i) {
    if (!this.rims?.[i]) return [];
    if (!this.kept.has(i)) {
      const { vertices: V, triangles: T } = this.ctx.mech.state.parts[i], d = new THREE.Vector3();
      this.kept.set(i, this.rims[i].filter((c) => !c.ball).filter((c) => {
        let n = 0, sum = 0;
        for (let k = 0; k < V.length && n < 3; k += 3) { d.set(V[k], V[k + 1], V[k + 2]).sub(c.center); const h = d.dot(c.normal); if (Math.abs(h) < 0.015 && Math.abs(Math.sqrt(Math.max(0, d.lengthSq() - h * h)) - c.r) < 0.02) { n++; sum += h; } }
        c.dz = Math.round((sum / n) * 1e3) / 1e3; if (n >= 3 && c.dz) c.center.addScaledVector(c.normal, c.dz);
        return n >= 3;
      }));
      // Sens « hors de la matière » : celui de la face plane qui borde le cercle, s'il y en a une.
      const at = (k) => new THREE.Vector3(V[3 * k], V[3 * k + 1], V[3 * k + 2]);
      for (const c of this.kept.get(i)) for (let t = 0; t < T.length; t += 3) {
        const [a, b, e] = [at(T[t]), at(T[t + 1]), at(T[t + 2])]; if ([a, b, e].some((p) => Math.abs(d.copy(p).sub(c.center).dot(c.normal)) > 0.002) || ![a, b, e].some((p) => Math.abs(p.distanceTo(c.center) - c.r) < 0.02)) continue;
        const w = b.sub(a).cross(e.sub(a)).dot(c.normal); if (Math.abs(w) > 1e-9) { c.flip = w < 0; break; }
      }
    }
    return this.kept.get(i);
  }

  // Juste à côté de la matière (bord d'un trou, d'un axe fin) : on vise à quelques pixels près.
  find(e) {
    const q = this.front(e); if (q) return q;
    for (const [dx, dy] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [4, 4], [-4, 4], [4, -4], [-4, -4]]) { const p = this.under({ clientX: e.clientX + dx, clientY: e.clientY + dy }); if (p) return p; }
    return null;
  }
  // Bord rond d'une pièce de devant, à moins de 4 pixels, quand le rayon la manque de peu et finit
  // sur une pièce de derrière : c'est le bord de devant qu'on voit et qu'on montre.
  front(e) {
    const { mech, viewport: vp } = this.ctx, s = mech.state; if (!s) return null;
    const ray = vp.ray(e), seen = s.meshes.filter((o) => o.visible), hit = ray.intersectObjects(seen, false)[0]; if (!hit) return null;
    const eye = vp.camera.position, box = vp.renderer.domElement.getBoundingClientRect(), dir = ray.ray.direction; let best = null;
    const screen = (X) => { const v = X.clone().project(vp.camera); return { clientX: box.left + ((v.x + 1) / 2) * box.width, clientY: box.top + ((1 - v.y) / 2) * box.height }; };
    for (const o of seen) if (o !== hit.object && o.userData.part !== this.skip) for (const c of this.circles(o.userData.part)) {
      const C = o.localToWorld(c.center.clone()), n = c.normal.clone().transformDirection(o.matrixWorld), slope = dir.dot(n); if (Math.abs(slope) < 0.05) continue;
      const w = eye.clone().addScaledVector(dir, C.clone().sub(eye).dot(n) / slope).sub(C), r = w.length(); if (r < 1e-6) continue;
      const X = C.clone().addScaledVector(w, c.r / r), far = X.distanceTo(eye); if (far > hit.distance - 0.5) continue;
      const at = screen(X), px = Math.hypot(at.clientX - e.clientX, at.clientY - e.clientY); if (px > 4 || (best && px >= best.px)) continue;
      // Visible : la matière est juste d'un côté ou de l'autre du bord.
      const step = (3 * far * 2 * Math.tan(THREE.MathUtils.degToRad(vp.camera.fov / 2))) / box.height;
      for (const k of [-1, 1]) {
        const p = screen(X.clone().addScaledVector(w, (k * step) / r)), h = vp.ray(p).intersectObjects(seen, false)[0];
        if (h?.object === o && Math.abs(h.distance - far) < 0.5 + 2 * step) { const u = this.under(p); if (u?.r && u.part === o.userData.part) { best = { px, pick: u }; break; } }
      }
    }
    return best?.pick ?? null;
  }
  under(e) {
    const { mech, viewport: vp } = this.ctx, s = mech.state; if (!s) return null;
    const hit = vp.ray(e).intersectObjects(s.meshes.filter((o) => o.visible), false)[0]; if (!hit) return null;
    const o = hit.object, i = o.userData.part, mesh = s.parts[i]; if (i === this.skip) return null; const P = o.worldToLocal(hit.point.clone());
    const h = vp.renderer.domElement.clientHeight, pxmm = h / (2 * Math.tan(THREE.MathUtils.degToRad(vp.camera.fov / 2)) * hit.distance);
    const f = planarFace(mesh, hit.faceIndex), n = f.plane.n;
    let best = null; const offer = (score, make) => { if (!best || score < best.score) best = { score, make }; };
    const rim = (c) => () => {
      const m = toMatrix(frameOfPlane(c.normal, c.center), c.center), code = `Rim.frame ${c.feature} ${c.index}${c.dz ? ` |> Geom.Frame.shift ~z:${num(c.dz)}` : ''}`, back = Math.abs(c.normal.dot(n)) > 0.9 && Math.abs(P.clone().sub(c.center).dot(c.normal)) < 0.02 ? c.normal.dot(n) < 0 : c.flip;
      return { code: back ? flipCode(code) : code, matrix: back ? flipMatrix(m) : m, r: c.r, label: `cercle ⌀${num(2 * c.r).replace(/\.$/, '')} de ${c.feature}` };
    };
    const at = (X, label, dir) => () => {
      const ref = faceRef(this.ctx.features(mesh.name), f.plane), fr = ref?.frame ?? frameOfPlane(n, f.plane.p), d = X.clone().sub(fr.origin), x = d.dot(fr.x), y = d.dot(fr.y), m = toMatrix(fr, X.clone());
      const sh = [['x', x], ['y', y]].filter(([, v]) => Math.abs(v) > 5e-5).map(([k, v]) => ` ~${k}:${num(v)}`).join('');
      const code = ref ? ref.code + (sh ? ` |> Geom.Frame.shift${sh}` : '') : atCode(m).slice(1, -1);
      return { code, matrix: m, label, edge: dir && along(fr, X, dir, code) };
    };
    // Bord rond plus près de la caméra que le point visé (bouche d'un alésage vu en enfilade) :
    // c'est lui qu'on montre, à l'écran, même si le rayon finit au fond du trou.
    const eye = vp.camera.position, L = o.worldToLocal(eye.clone()), dir = P.clone().sub(L).normalize(), px = (X) => { const r = vp.renderer.domElement.getBoundingClientRect(), v = X.clone().project(vp.camera); return Math.hypot(r.left + ((v.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - v.y) / 2) * r.height - e.clientY); };
    for (const c of this.circles(i)) {
      const d = P.clone().sub(c.center), hz = d.dot(c.normal), q = d.clone().addScaledVector(c.normal, -hz), rad = q.length();
      const dist = Math.hypot(rad - c.r, hz), wall = Math.abs(rad - c.r) < 0.05 + 0.02 * c.r && Math.abs(n.dot(c.normal)) < 0.2;
      const slope = dir.dot(c.normal);
      if (Math.abs(slope) > 0.05) { // là où le rayon traverse le plan du cercle
        const w = L.clone().addScaledVector(dir, c.center.clone().sub(L).dot(c.normal) / slope).sub(c.center); if (w.lengthSq() < 1e-12) w.set(1, 0, 0);
        const X = o.localToWorld(c.center.clone().addScaledVector(w, c.r / w.length())), s = px(X);
        if (s < NEAR && X.distanceTo(eye) < hit.distance - 0.01 && dist * pxmm > 3) offer(s * 0.4 - 3, rim(c));
      }
      if (dist * pxmm < NEAR / 0.7) offer(dist * pxmm * 0.7, rim(c));
      else if (wall) offer(1e3 + Math.abs(hz), rim(c)); // flanc d'un cylindre : son bord le plus proche
      else if (d.length() * pxmm < NEAR && Math.abs(hz) < 0.02) offer(d.length() * pxmm, rim(c));
    }
    // Sphère : la facette visée est sur elle et lui tourne sa normale ; son centre fait la rotule.
    const orb = (this.rims?.[i] ?? []).find((c) => { const d = P.clone().sub(c.center), l = d.length(); return c.ball && Math.abs(l - c.r) < 0.02 + 0.01 * c.r && Math.abs(d.dot(n)) > 0.97 * l; });
    if (orb && (!best || best.score >= 1e3)) return { part: i, object: o, code: `Rim.ball ${orb.feature} ${orb.index}`, matrix: toMatrix(frameOfPlane(orb.normal, orb.center), orb.center), r: orb.r, ball: true, label: `centre de sphère ⌀${num(2 * orb.r).replace(/\.$/, '')} de ${orb.feature}` };
    if (!best || best.score < 1e3) {
      const flat = !curved(mesh, f);
      if (flat) {
        const loops = faceLoops(mesh, f), W = (p) => f.frame.origin.clone().addScaledVector(f.frame.x, p.x).addScaledVector(f.frame.y, p.y), round = loops.map(loopCircle);
        loops.forEach((l, k) => { if (!round[k]) for (const { a, m, d } of corners(l.map(W))) { if (a) offer(1 + P.distanceTo(a) * pxmm, at(a, 'sommet')); if (m) offer(1 + P.distanceTo(m) * pxmm, at(m, 'milieu d’arête', d)); } });
        if (best && best.score > NEAR) best = null;
        // Ailleurs sur la face : son centre (celui du cercle si elle est ronde).
        if (!best && loops.length) {
          const c0 = round[0], C = tidy(c0 ? W(c0.c) : centroid(loops[0], W)), same = c0 && this.circles(i).find((c) => c.center.distanceTo(C) < 0.02 && Math.abs(Math.abs(c.normal.dot(n)) - 1) < 1e-4);
          offer(NEAR, same ? rim(same) : at(C, 'centre de la face'));
        }
      }
    }
    return best && { part: i, object: o, ...best.make() };
  }

  move(e) { if (this.active) this.show(this.find(e)); }
  // whole() vrai : un clic qui n'accroche rien désigne quand même la pièce, où qu'on la touche.
  touched(e) {
    const s = this.ctx.mech.state, i = s && this.ctx.viewport.ray(e).intersectObjects(s.meshes.filter((o) => o.visible), false)[0]?.object.userData.part;
    return i == null || i === this.skip ? null : { part: i };
  }
  click(e) { const p = this.find(e) ?? (this.whole?.() ? this.touched(e) : null); if (!p) return false; this.show(null); this.onPick(p); return true; }

  // Repère dessiné : cercle, flèche z, trait x ; de taille constante à l'écran.
  draw(p, color) {
    const { viewport: vp } = this.ctx, M = p.object.matrixWorld.clone().multiply(p.matrix), o = new THREE.Vector3().setFromMatrixPosition(M);
    const k = (o.distanceTo(vp.camera.position) * 2 * Math.tan(THREE.MathUtils.degToRad(vp.camera.fov / 2)) * 14) / vp.renderer.domElement.clientHeight;
    const pts = [], seg = (a, b) => pts.push(...a, ...b), ring = (r) => { for (let i = 0; i < 48; i++) { const a = (i * Math.PI) / 24, b = ((i + 1) * Math.PI) / 24; seg([r * Math.cos(a), r * Math.sin(a), 0], [r * Math.cos(b), r * Math.sin(b), 0]); } };
    ring(k); if (p.r) ring(p.r); seg([0, 0, 0], [0, 0, 3 * k]); seg([0, 0, 3 * k], [0.4 * k, 0, 2.3 * k]); seg([0, 0, 3 * k], [-0.4 * k, 0, 2.3 * k]); seg([0, 0, 0], [1.6 * k, 0, 0]);
    const g = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
    g.matrixAutoUpdate = false; g.matrix.copy(M); g.renderOrder = 6; vp.scene.add(g); return g;
  }
  drop(g) { if (g) { this.ctx.viewport.scene.remove(g); g.geometry.dispose(); g.material.dispose(); } }
  show(p) { this.drop(this.glyph); this.glyph = p ? this.draw(p, 0xff7a00) : null; this.hover = p; }
  clearMarks() { this.marks.forEach((g) => this.drop(g)); this.marks = []; }
  mark(ps) { this.clearMarks(); this.marks = ps.filter(Boolean).map((p) => this.draw(p, 0x1f6feb)); }
}
// Vrais sommets d'un contour (il y tourne de plus de 35°) et milieux de ses vraies arêtes : les
// petits segments qui suivent une courbe (filet coupé, arrondi) n'en sont pas. Les éclats de
// moins de 1 % du tour, dont la direction ne veut rien dire, sont d'abord fondus.
function corners(all) {
  const tour = all.reduce((s, p, i) => s + p.distanceTo(all[(i + 1) % all.length]), 0), l = all.filter((p, i) => p.distanceTo(all[(i + all.length - 1) % all.length]) > tour / 100); if (l.length < 3) return [];
  const n = l.length, e = l.map((p, i) => l[(i + 1) % n].clone().sub(p)), len = e.map((v) => v.length());
  const sharp = l.map((_, i) => e[i].angleTo(e[(i + n - 1) % n]) > (35 * Math.PI) / 180);
  return l.map((p, i) => { const real = (sharp[i] && sharp[(i + 1) % n]) || len[i] > 3 * Math.max(len[(i + 1) % n], len[(i + n - 1) % n]); return { a: sharp[i] && p, m: real && p.clone().addScaledVector(e[i], 0.5), d: e[i].clone().normalize() }; });
}
// Milieu d'arête vu comme axe de charnière (Fusion : « Rotate » autour de l'arête) : même origine,
// z le long de l'arête, x sur la normale de la face. Écrit avec Frame.make sur le repère de la face,
// pour qu'il suive les paramètres.
function along(fr, X, dir, code) {
  const t = Math.round((Math.atan2(dir.dot(fr.y), dir.dot(fr.x)) * 180) / Math.PI * 1000) / 1000 + 0, r = (t * Math.PI) / 180;
  const z = fr.x.clone().multiplyScalar(Math.cos(r)).addScaledVector(fr.y, Math.sin(r)).normalize(), x = fr.z.clone(), y = z.clone().cross(x);
  const f = t ? `${code} |> shift ~deg:${num(t)}` : code;
  return { code: `Geom.Frame.(let f = ${f} in make ~origin:(origin f) ~x:(z_axis f) ~z:(x_axis f))`, matrix: new THREE.Matrix4().makeBasis(x, y, z).setPosition(X), label: 'arête (axe)' };
}
// Centre calculé sur des facettes : au centième, sans poussière dans le code.
const tidy = (p) => p.set(...p.toArray().map((x) => Math.round(x * 100) / 100 + 0));
function centroid(l, W) {
  let A = 0, x = 0, y = 0;
  l.forEach((p, i) => { const q = l[(i + 1) % l.length], c = p.x * q.y - q.x * p.y; A += c; x += (p.x + q.x) * c; y += (p.y + q.y) * c; });
  return W({ x: x / (3 * A), y: y / (3 * A) });
}

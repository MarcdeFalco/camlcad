// Congé et chanfrein d'une arête droite (Black Book ch. 6) : choix de l'arête d'un clic, dialogue,
// aperçu et code.
import * as THREE from 'three';
import { el, fmt } from './timeline.js';
import { row } from './dialogs.js';
import { dims } from './dim_input.js';
import { lit, litp, v3, v3n } from './dialogs_features.js';
import { planarFace, faceLoops } from './planes.js';
import { designation } from './face_names.js';
import { RayBvh } from './ray_bvh.js';
import { extent } from './dialogs_edge_loop.js';

// ---------- Congé et chanfrein d'arête (ch. 6, Fillet / Chamfer) ----------
// Arête droite commune à deux faces planes cliquées (fa, fb : planarFace ; la, lb : leurs
// contours faceLoops). Outil : coin entre les deux faces, moins le disque tangent (congé) ou
// triangle (chanfrein) ; arête vive (convexe) : Couper ; arête rentrante : Joindre.
export function sharedEdge(fa, la, fb) {
  const w = (f, p) => f.frame.origin.clone().addScaledVector(f.frame.x, p.x).addScaledVector(f.frame.y, p.y);
  const onB = (q) => Math.abs(q.clone().sub(fb.frame.origin).dot(fb.frame.z)) < 1e-3;
  const pts = la.flat().map((p) => w(fa, p)).filter(onB);
  if (pts.length < 2) return null;
  let best = [pts[0], pts[1]], len = 0;
  for (const p of pts) for (const q of pts) if (p.distanceTo(q) > len) { len = p.distanceTo(q); best = [p, q]; }
  if (len < 1e-6) return null;
  const e = best[1].clone().sub(best[0]).normalize();
  // Direction dans chaque face, perpendiculaire à l'arête, vers la matière de la face : le côté où un
  // point tout près de l'arête est dans le contour (le centre d'une face en L peut être de l'autre).
  const mid = best[0].clone().lerp(best[1], 0.5);
  const inside = (f, loops, q) => {
    const r = q.clone().sub(f.frame.origin), x = r.dot(f.frame.x), y = r.dot(f.frame.y); let c = false;
    for (const l of loops) l.forEach((a, i) => { const b = l[(i + 1) % l.length]; if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; });
    return c;
  };
  const inward = (f, loops) => {
    const d = e.clone().cross(f.frame.z).normalize(), h = Math.min(0.01, len / 100);
    return inside(f, loops, mid.clone().addScaledVector(d, h)) ? d : d.negate();
  };
  return { p0: best[0], len, e, inward };
}

// Longueur dont l'outil dépasse un bout de l'arête, en q vers dir : de quoi traverser l'arrondi d'une
// arête voisine, dont il reste de la matière à prendre (sinon le congé s'arrêterait à la face
// raccourcie). Rien si la pièce continue hors d'une des deux faces (plaque sous un bloc, coin rentrant) ; jamais jusqu'à
// une autre partie de la pièce. b1, b2 : directions des deux faces ; t : matière prise sur chacune.
export function overrun(bvh, q, dir, b1, b2, t) {
  const crossings = (u, v) => { // surfaces franchies depuis le point (u, v) de la section, juste après le bout
    const o = q.clone().addScaledVector(b1, u).addScaledVector(b2, v).addScaledVector(dir, 0.02).toArray(), d = dir.toArray(), out = [];
    for (let h, min = 1e-4; out.length < 200 && (h = bvh.hit(o, d, min)); min = h.t + 1e-4) out.push(h.t);
    return out;
  };
  if ([[-0.03, -0.03], [-0.03, 0.03], [0.03, -0.03]].some(([u, v]) => crossings(u, v).length % 2)) return 0;
  let exit = 0, next = Infinity;
  for (const [u, v] of [[0.03, 0.03], [0.9 * t, 0.02], [0.02, 0.9 * t], [0.25 * t, 0.25 * t]]) {
    const c = crossings(u, v), within = c.length % 2;
    if (within) exit = Math.max(exit, c[0]);
    next = Math.min(next, c[within] ?? Infinity);
  }
  return !exit || exit > Math.max(10, 4 * t) ? 0 : Math.min(exit + 1, Math.max(0, next - 0.05));
}

// Géométrie d'une arête droite entre les faces fa et fb (contours la, lb), ou null.
function edgeGeom(fa, la, fb, lb) {
  const edge = sharedEdge(fa, la, fb);
  if (!edge) return null;
  const d1 = edge.inward(fa, la), d2 = edge.inward(fb, lb);
  let e = edge.e.clone(), p0 = edge.p0.clone();
  const y = e.clone().cross(d1);
  if (y.dot(d2) < 0) { e.negate(); p0 = p0.addScaledVector(edge.e, edge.len); } // d2 du côté y > 0
  const theta = Math.acos(Math.max(-1, Math.min(1, d1.dot(d2)))), convex = d2.dot(fa.frame.z) < 0;
  // Largeur de chaque face depuis l'arête : un congé plus grand mangerait toute la face (pièce vide, sans message).
  const width = (f, l, dir) => Math.max(...l.flat().map((q) => f.frame.origin.clone().addScaledVector(f.frame.x, q.x).addScaledVector(f.frame.y, q.y).sub(p0).dot(dir)));
  return { fa, fb, len: edge.len, d1, d2, e, p0, theta, convex, wmax: Math.min(width(fa, la, d1), width(fb, lb, d2)) };
}

// whole : passer au tour entier de la face (dialogs_edge_loop.js), ou null.
// D'autres arêtes de même sorte (vives, ou rentrantes) se cliquent dans la vue tant que le dialogue
// est ouvert : même rayon, une seule étape (comme la sélection multiple de Fusion).
export function edgeFinish(d, kind, fa, la, fb, lb, mesh, whole = null) {
  const g0 = edgeGeom(fa, la, fb, lb);
  if (!g0) { d.ctx.notify('Ces deux faces n’ont pas d’arête droite commune.', true); return; }
  const fillet = kind === 'fillet', P = { r: 2 }, C = dims(P, () => preview()), edges = [g0], convex = g0.convex;
  const cutOf = (g) => (fillet ? P.r / Math.tan(g.theta / 2) : P.r), rmaxOf = (g) => (fillet ? g.wmax * Math.tan(g.theta / 2) : g.wmax); // cutOf : matière prise sur chaque face
  const rmax = () => Math.min(...edges.map(rmaxOf));
  if (P.r > rmax()) P.r = Math.round(rmax() * 50) / 100; // petite arête : une valeur proposée qui tient
  const flat = (g) => g.theta < 1e-3 || g.theta > Math.PI - 1e-3;
  // Aperçu : les arêtes en orange, et la matière retirée (rouge) ou ajoutée (vert).
  const preview = () => {
    const root = new THREE.Group(); let over = false;
    for (const ed of edges) {
      const g = new THREE.Group(), t = cutOf(ed); over ||= t > ed.wmax + 1e-6;
      if (P.r > 0 && !flat(ed)) {
        const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(t, 0);
        if (fillet) s.absarc(t, P.r, P.r, -Math.PI / 2, ed.theta + Math.PI / 2, true); // du côté de l'arête
        s.lineTo(t * Math.cos(ed.theta), t * Math.sin(ed.theta));
        g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: ed.len, bevelEnabled: false, curveSegments: 16 })));
        g.matrixAutoUpdate = false; g.matrix.makeBasis(ed.d1, ed.e.clone().cross(ed.d1), ed.e).setPosition(ed.p0);
      }
      root.add(g);
    }
    d.setPreview(root, over ? 0x888888 : convex ? 0xe74c3c : 0x2ecc71);
  };
  const info = el('span', { className: 'hint' });
  const describe = () => {
    info.textContent = edges.length > 1 ? `${edges.length} arêtes ${convex ? 'vives' : 'rentrantes'} (cliquez-en d’autres dans la vue)`
      : `${fmt(Math.round(g0.len * 100) / 100)} mm, ${fmt(Math.round((g0.theta * 180) / Math.PI))}°, ${convex ? 'vive' : 'rentrante'} · cliquez d’autres arêtes pour les ajouter`;
  };
  describe();
  // Clic sur une autre arête droite : ajoutée (même rayon) ; sur une arête déjà prise : retirée.
  const cache = {};
  const pick = (ev) => {
    const vp = d.ctx.viewport, u = vp && edgeUnder(vp, mesh, ev, cache);
    if (!u) return false;
    const g = edgeGeom(u.f1, faceLoops(mesh, u.f1), u.f2, faceLoops(mesh, u.f2));
    // « Courbe » : arête qui touche un arrondi ; gardée si ses deux faces sont de vraies faces (pas des facettes d'arrondi).
    if (!g || (u.curved && !(g.wmax >= 1 && g.len >= 1))) return false;
    const k = edges.findIndex((x) => x.p0.distanceTo(g.p0) + x.e.distanceTo(g.e) < 1e-4 || x.p0.distanceTo(g.p0.clone().addScaledVector(g.e, g.len)) + x.e.distanceTo(g.e.clone().negate()) < 1e-4);
    if (k > 0) edges.splice(k, 1);
    else if (k < 0) {
      if (g.convex !== convex) { d.ctx.notify(`Arête ${g.convex ? 'vive' : 'rentrante'} : une même étape arrondit des arêtes ${convex ? 'vives' : 'rentrantes'} ; faites-en une seconde.`, true); return true; }
      edges.push(g);
    }
    describe(); preview(); return true;
  };
  d.open(fillet ? 'CONGÉ D’ARÊTE' : 'CHANFREIN', [
    row(edges.length > 1 ? 'Arêtes' : 'Arête', info),
    row(fillet ? 'Rayon' : 'Distance', C.input('r', { min: 0 }), el('span', { className: 'unit', textContent: 'mm' })),
    ...(whole ? [extent('one', whole)] : []),
  ], {
    key: kind,
    ok: () => {
      if (!(P.r > 0) || edges.some(flat)) return false;
      const n = d.ctx.nextIndex(), name = `${fillet ? 'conge' : 'chanfrein'}${n}`;
      if (edges.some((g) => cutOf(g) > g.wmax + 1e-6)) { d.ctx.notify(`${fillet ? 'Rayon trop grand' : 'Distance trop grande'} : au plus ${fmt(Math.round(rmax() * 100) / 100)} mm sur ${edges.length > 1 ? 'ces arêtes' : 'cette arête'}.`, true); return false; }
      // Le rayon (ou la distance) n'est écrit qu'une fois, sous son nom : « Modifier » le change.
      const dim = fillet ? 'rayon' : 'distance', bvh = convex && mesh ? new RayBvh(Float64Array.from({ length: 3 * mesh.triangles.length }, (_, i) => mesh.vertices[3 * mesh.triangles[(i / 3) | 0] + (i % 3)])) : null;
      const tools = edges.map((g) => edgeTool(g, fillet, dim, cutOf(g), bvh, d.ctx.journal?.()));
      const body = tools.length === 1 ? `${tools[0].replace(/^/gm, '    ')}\n`
        : `    Shape.union [\n${tools.map((t) => `      (${t.replace(/\n/g, '\n       ')})`).join(';\n')}\n    ]\n`;
      const code = `  let%feat ${name} =\n    let ${dim} = ${C.code('r')} in\n${body}  in\n`;
      d.ctx.insert(code, name, convex ? 'cut' : 'join', n);
    },
  });
  d.canvasClick = pick; // après open, qui l'efface
  preview();
}

// Outil d'une arête (code sans retrait) : « let t = … in let repere = … in Shape.(…) ». t : matière
// prise sur chaque face ; coin et côtés un peu poussés hors de la matière (pas de faces confondues avec la pièce).
function edgeTool(g, fillet, dim, t, bvh, journal) {
  const { theta, d1, d2, e, p0, len, convex, fa, fb } = g, eps = 0.01;
  const num4 = (x) => litp(Math.round(x * 1e4) / 1e4 + 0), v2 = (x, y) => `Geom.V2.v ${num4(x)} ${num4(y)}`;
  const k = fillet ? 1 / Math.tan(theta / 2) : 1, c = Math.cos(theta), sn = Math.sin(theta);
  const right = Math.abs(theta - Math.PI / 2) < 1e-6, k6 = (x) => litp(Math.round(x * 1e7) / 1e7 + 0);
  const B = right ? `Geom.V2.v ${num4(-eps)} t` : `Geom.V2.v (t *. ${k6(c)} +. ${num4(-eps * sn)}) (t *. ${k6(sn)} +. ${num4(eps * c)})`;
  const O = v2(-2 * eps * Math.cos(theta / 2), -2 * eps * Math.sin(theta / 2)), A = `Geom.V2.v t ${num4(-eps)}`;
  const prof = fillet
    ? `Profile.difference (Profile.polygon [ ${O}; ${A}; Geom.V2.v t rayon; ${B} ]) (Profile.translate (Geom.V2.v t rayon) (Profile.circle ~r:rayon))`
    : `Profile.polygon [ ${O}; ${A}; ${B} ]`;
  // Arête vive : l'outil traverse l'arrondi d'une arête voisine, au lieu de s'arrêter à la face raccourcie.
  let back = 0, ahead = 0;
  if (bvh) { back = overrun(bvh, p0, e.clone().negate(), d1, d2, t); ahead = overrun(bvh, p0.clone().addScaledVector(e, len), e, d1, d2, t); }
  // Arête connue par ses deux faces : l'outil la suit quand un paramètre la déplace ou l'allonge.
  const E = namedEdge(journal, fa, fb, p0, e, len, back, ahead);
  // Matière au-delà de l'arête nommée (l'outil dépasse de 1 mm la dernière qu'il doit prendre).
  const more = (x) => (x > 1.02 ? x : 0), b0 = E ? more(back + E.start) : back, a0 = E ? more(ahead + len - E.end) : ahead;
  const r2 = (x) => Math.round(x * 100) / 100, over = r2(b0 + a0 + 2 * eps);
  const repere = E ? `Edge.between ${convex ? '' : '~concave:true '}${E.args}` : `Geom.Frame.make ~origin:${v3(p0)} ~x:${v3n(d1)} ~z:${v3n(e)}`;
  const h = E ? `(Edge.length ${E.args} +. ${lit(over)})` : lit(r2(len + over));
  return `let t = ${Math.abs(k - 1) < 1e-6 ? dim : `${dim} *. ${k6(k)}`} in\nlet repere = ${repere} in\nShape.(extrude ~h:${h} (${prof}) |> translate (Geom.V3.v 0. 0. ${litp(r2(-b0 - eps))}) |> place repere)`;
}

// L'arête des faces fa et fb, par leurs noms, si une étape du journal les porte et que leurs sommets
// donnent une arête qui couvre celle du maillage (p0, len, le long de e) sans dépasser l'outil, de
// -back à len + ahead (Cad.Edge : rien n'y est découpé). Rend { args, start, end }, bouts comptés depuis p0.
export function namedEdge(journal, fa, fb, p0, e, len, back, ahead) {
  if (fa.far || fb.far || !fa.plane || !fb.plane) return null;
  const at = (a, i) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
  const same = (a, n, p, eps) => at(a, 0).distanceTo(n) < 1e-4 && Math.abs(at(a, 3).sub(p).dot(n)) < eps;
  const on = (a, q) => Math.abs(q.clone().sub(at(a, 3)).dot(at(a, 0))) < 1e-5;
  for (const ft of journal?.features ?? []) {
    if (ft.suppressed || !ft.faces) continue;
    const find = (f) => ft.faces.findIndex((a, k) => same(a, f.plane.n, f.plane.p, 1e-3) && designation(ft, k)?.on === 'on');
    const ka = find(fa), kb = ka < 0 ? -1 : find(fb); if (kb < 0) continue;
    const A = ft.faces[ka], B = ft.faces[kb], a = designation(ft, ka).arg, b = designation(ft, kb).arg;
    const ts = ft.faces.filter((x) => [A, B].some((y) => same(x, at(y, 0), at(y, 3), 1e-5))).flatMap((x) => {
      const out = []; for (let i = 6; i < x.length; i += 3) { const q = at(x, i); if (on(A, q) && on(B, q)) out.push(q.sub(p0).dot(e)); } return out;
    });
    const start = Math.min(...ts), end = Math.max(...ts), tol = 1e-3;
    if (start < tol && end > len - tol && start > -back - 0.02 && end < len + ahead + 0.02) return { args: `${ft.name} ${a} ${b}`, start, end };
  }
  return null;
}

// ---------- Choix de l'arête dans la vue ----------
const REACH = 9; // pixels : une arête se clique « à peu près »
const vertex = (mesh, i) => new THREE.Vector3(...mesh.vertices.slice(3 * i, 3 * i + 3));

// Bord d'une face plane : côtés de triangles dont le voisin n'est pas dans la face.
function border(mesh, f) {
  const T = mesh.triangles, own = new Set(f.tris), out = [];
  for (const t of f.tris) for (let k = 0; k < 3; k++) {
    const i = T[3 * t + k], j = T[3 * t + ((k + 1) % 3)];
    const u = mesh.edges.get(i < j ? `${i},${j}` : `${j},${i}`).find((x) => !own.has(x));
    if (u != null) out.push({ i, j, u, a: vertex(mesh, i), b: vertex(mesh, j) });
  }
  return out;
}
// Facette d'un bord courbe (cercle, congé) : le bord continue en tournant un peu, d'un côté de même longueur.
function curved(sides, s) {
  const d = s.b.clone().sub(s.a), len = d.length();
  return sides.some((o) => {
    if (o === s || (o.i !== s.j && o.j !== s.i)) return false;
    const e = o.b.clone().sub(o.a), turn = d.angleTo(e);
    return turn > 1e-3 && turn < 0.55 && Math.abs(e.length() / len - 1) < 0.05;
  });
}

// Arête sous la souris : { f1, f2, a, b, mid, curved } ou null ; mid : milieu du côté de facette visé. Le clic peut tomber juste à côté de la
// pièce (arête de silhouette) : on cherche aussi autour.
export function edgeUnder(vp, mesh, ev, cache = {}) {
  if (!vp.part || !mesh?.triangles.length) return null;
  const r = vp.renderer.domElement.getBoundingClientRect(), m = new THREE.Vector2(ev.clientX - r.left, ev.clientY - r.top);
  const px = (p) => { const v = p.clone().project(vp.camera); return new THREE.Vector2(((v.x + 1) / 2) * r.width, ((1 - v.y) / 2) * r.height); };
  let hit = null;
  for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) {
    hit = vp.ray({ clientX: ev.clientX + dx, clientY: ev.clientY + dy }).intersectObject(vp.part)[0];
    if (hit) break;
  }
  if (!hit) return null;
  if (cache.mesh !== mesh || !cache.f?.tris.includes(hit.faceIndex)) { cache.mesh = mesh; cache.f = planarFace(mesh, hit.faceIndex); cache.sides = border(mesh, cache.f); }
  let best = null, d0 = REACH;
  for (const s of cache.sides) {
    const a = px(s.a), b = px(s.b), ab = b.clone().sub(a), t = Math.max(0, Math.min(1, m.clone().sub(a).dot(ab) / (ab.lengthSq() || 1)));
    const d = a.addScaledVector(ab, t).distanceTo(m);
    if (d < d0) { d0 = d; best = s; }
  }
  if (!best) return null;
  const f2 = planarFace(mesh, best.u), shared = sharedEdge(cache.f, faceLoops(mesh, cache.f), f2);
  const other = border(mesh, f2), b = shared && shared.p0.clone().addScaledVector(shared.e, shared.len);
  return { f1: cache.f, f2, mid: best.a.clone().lerp(best.b, 0.5), a: shared?.p0 ?? best.a, b: b ?? best.b, curved: !shared || curved(cache.sides, best) || other.some((s) => s.i === best.j && s.j === best.i && curved(other, s)) };
}

// Trait épais (quelques pixels à l'écran), visible à travers la pièce.
export function edgeMark(vp, a, b) {
  const len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), w = vp.camera.position.distanceTo(mid) * 0.004;
  const o = new THREE.Mesh(new THREE.CylinderGeometry(w, w, len, 8), new THREE.MeshBasicMaterial({ color: 0xff8a3d, depthTest: false }));
  o.position.copy(mid); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); o.renderOrder = 3;
  return o;
}

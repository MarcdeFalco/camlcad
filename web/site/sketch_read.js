// Géométrie d'une esquisse du code, sans la rouvrir : contours, cercles et ellipses dans son
// plan (lissage à plusieurs profils, choix d'une esquisse dans la vue).
import * as THREE from 'three';
import { prepareEdit } from './sketch_parse.js';
import { loopOutline } from './sketch_arcs.js';
import { ellipseOutline } from './sketch_tools.js';
import { freeOvals } from './sketch_curves.js';

const circle = (x, y, r) => Array.from({ length: 72 }, (_, i) => ({ x: x + r * Math.cos((i / 36) * Math.PI), y: y + r * Math.sin((i / 36) * Math.PI) }));

// { name, frame, plane (code du plan), outlines: [[{x, y}]] }, ou null si l'esquisse n'est pas lisible.
export function readSketch(ctx, name) {
  const r = prepareEdit(ctx.codeText(), name, ctx.allPlanes(), ctx.journal()?.params ?? []);
  if (typeof r === 'string') return null;
  const s = r.data;
  const outlines = [...s.loops.map((l) => loopOutline(s, l)), ...s.circles.map((c) => circle(s.pts[c.c].x, s.pts[c.c].y, c.r)), ...freeOvals(s).map((i) => ellipseOutline(s, s.ellipses[i]))];
  return { name, frame: r.frame, plane: r.planeCode, outlines, sk: { frame: r.frame, loops: outlines, circles: [], lines: [] } };
}

const inside = (p, l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };

// Esquisse visée par un clic : celle dont un contour passe à moins de 8 pixels du curseur (la
// plus proche) ; à défaut, la région la plus proche de la caméra sous le curseur.
export function pickSketch(vp, e, sketches) {
  const box = vp.renderer.domElement.getBoundingClientRect(), cam = vp.camera; cam.updateMatrixWorld();
  const px = (f, p) => { const v = f.origin.clone().addScaledVector(f.x, p.x).addScaledVector(f.y, p.y).project(cam); return [box.left + ((v.x + 1) / 2) * box.width, box.top + ((1 - v.y) / 2) * box.height]; };
  let best = null, d = 8;
  for (const s of sketches) for (const l of s.outlines) {
    const q = l.map((p) => px(s.frame, p));
    q.forEach(([ax, ay], i) => {
      const [bx, by] = q[(i + 1) % q.length], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((e.clientX - ax) * dx + (e.clientY - ay) * dy) / (dx * dx + dy * dy || 1)));
      const dd = Math.hypot(ax + t * dx - e.clientX, ay + t * dy - e.clientY); if (dd < d) { d = dd; best = s; }
    });
  }
  if (best) return best;
  const ray = vp.ray(e).ray; let near = Infinity;
  for (const s of sketches) {
    const f = s.frame, w = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(f.z, f.origin), new THREE.Vector3());
    if (!w) continue;
    const t = w.distanceTo(ray.origin); w.sub(f.origin);
    if (t < near && s.outlines.some((l) => inside({ x: w.dot(f.x), y: w.dot(f.y) }, l))) { near = t; best = s; }
  }
  return best;
}

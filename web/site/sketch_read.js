// Géométrie d'une esquisse du code, sans la rouvrir : contours, cercles et ellipses dans son
// plan (lissage à plusieurs profils, choix d'une esquisse dans la vue).
import * as THREE from 'three';
import { prepareEdit } from './sketch_parse.js';
import { loopOutline, arcPoints } from './sketch_arcs.js';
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

// Lignes et arcs bout à bout, sans embranchement : les points d'un chemin ouvert, ou null.
function openChain(s) {
  const segs = [...s.lines.map(([a, b]) => ({ a, b, ps: [s.pts[a], s.pts[b]] })), ...s.arcs.map(({ a, b }, k) => ({ a, b, ps: arcPoints(s, k) }))];
  const deg = new Map(); for (const { a, b } of segs) for (const i of [a, b]) deg.set(i, (deg.get(i) ?? 0) + 1);
  const ends = [...deg].filter(([, n]) => n === 1).map(([i]) => i);
  if (ends.length !== 2 || [...deg.values()].some((n) => n > 2)) return null;
  const left = new Set(segs), out = []; let cur = ends[0];
  while (left.size) {
    const g = [...left].find((x) => x.a === cur || x.b === cur);
    if (!g) return null; // deux morceaux séparés
    left.delete(g); out.push(...(g.a === cur ? g.ps : [...g.ps].reverse()).slice(out.length ? 1 : 0)); cur = g.a === cur ? g.b : g.a;
  }
  return out.map(({ x, y }) => ({ x, y }));
}

// Esquisses du code qui peuvent servir de chemin : un seul contour fermé (relu par
// Cad_parts.Repeat.outline, il suit l'esquisse), ou une seule ligne ouverte (points littéraux).
export function readPaths(ctx) {
  return [...ctx.codeText().matchAll(/let%sketch\s+([a-z_][\w']*)/g)].flatMap(([, name]) => {
    const r = prepareEdit(ctx.codeText(), name, ctx.allPlanes(), ctx.journal()?.params ?? []);
    if (typeof r === 'string') return [];
    const s = r.data, k = s.loops.length + s.circles.length, base = { name, label: name, frame: r.frame, plane: r.planeCode };
    if (k === 1 && !freeOvals(s).length) return [{ ...base, sketch: name, closed: true, path: s.loops.length ? loopOutline(s, s.loops[0]) : circle(s.pts[s.circles[0].c].x, s.pts[s.circles[0].c].y, s.circles[0].r) }];
    const path = k ? null : openChain(s);
    return path ? [{ ...base, closed: false, path }] : [];
  });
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

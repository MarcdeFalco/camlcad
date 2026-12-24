// Sélection par fenêtre (Black Book ch. 2 : « sélectionnez toutes les entités ») : outil
// Sélection, glisser depuis un endroit vide. De gauche à droite, les éléments entièrement dans
// le cadre ; de droite à gauche, ceux qu'il touche (comme un modeleur). Maj : ajoute.
import { arcPoints, splinePoints } from './sketch_arcs.js';
import { splines } from './sketch_splines.js';

export function boxSelect(ed) {
  const canvas = ed.ctx.renderer.domElement;
  let start = null, box = null;
  const inRect = (r, p) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
  const pick = (a, b, cross, add) => {
    const r = { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) };
    const test = (ps) => (cross ? ps.some((p) => inRect(r, p)) : ps.every((p) => inRect(r, p)));
    const seg = (A, B) => Array.from({ length: 9 }, (_, k) => ({ x: A.x + ((B.x - A.x) * k) / 8, y: A.y + ((B.y - A.y) * k) / 8 }));
    const out = [];
    ed.lines.forEach(([i, j], k) => { if (test(seg(ed.pts[i], ed.pts[j]))) out.push({ kind: 'l', i: k }); });
    ed.arcs.forEach((_, k) => { if (test(arcPoints(ed, k))) out.push({ kind: 'a', i: k }); });
    splines(ed).forEach((s, k) => { if (test(splinePoints(ed, s))) out.push({ kind: 's', i: k }); });
    ed.circles.forEach((c, k) => { const C = ed.pts[c.c]; if (test(Array.from({ length: 16 }, (_, t) => ({ x: C.x + c.r * Math.cos((t * Math.PI) / 8), y: C.y + c.r * Math.sin((t * Math.PI) / 8) })))) out.push({ kind: 'c', i: k }); });
    const sel = add ? ed.sel.slice() : [];
    for (const s of out) if (!sel.some((x) => x.kind === s.kind && x.i === s.i)) sel.push(s);
    ed.sel = sel;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!ed.active || ed.tool !== 'select' || e.button !== 0) return;
    const q = ed.local(e);
    if (!q || ed.nearest(q, true)) return; // sur un élément : clic ordinaire
    start = { e: [e.clientX, e.clientY], q, shift: e.shiftKey };
    ed.ctx.controls.enabled = false;
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!start) return;
    const [x0, y0] = start.e;
    if (!box && Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return;
    if (!box) { box = Object.assign(document.createElement('div'), { id: 'sketch-box' }); canvas.parentElement.append(box); }
    const r = canvas.parentElement.getBoundingClientRect(), cross = e.clientX < x0;
    Object.assign(box.style, { left: `${Math.min(x0, e.clientX) - r.left}px`, top: `${Math.min(y0, e.clientY) - r.top}px`, width: `${Math.abs(e.clientX - x0)}px`, height: `${Math.abs(e.clientY - y0)}px` });
    box.classList.toggle('cross', cross);
  });
  addEventListener('pointerup', (e) => {
    if (!start) return;
    const s = start; start = null; ed.ctx.controls.enabled = true;
    if (!box) return;
    box.remove(); box = null;
    const q = ed.local(e);
    if (q) { pick(s.q, q, e.clientX < s.e[0], s.shift || e.shiftKey); ed.redraw(); }
  });
}

// Supprimer des éléments d'esquisse (sélection + Suppr, comme dans un modeleur) : un point
// emporte ce qui s'appuie dessus, une ligne ou un arc ouvre les boucles qui le contiennent
// (leurs autres lignes et arcs restent du profil, ouvert : retracer le côté manquant referme le
// contour), les contraintes concernées partent, et tout est renuméroté.
import { SketchMarks } from './sketch_marks.js';
import { loopPoints } from './sketch_arcs.js';

export function deleteSelection(ed) {
  const del = { p: new Set(), l: new Set(), c: new Set(), a: new Set(), e: new Set() }, ovals = ed.ellipses ?? [];
  for (const { kind, i } of ed.sel) del[kind].add(i);
  // Un point supprimé emporte les éléments qui l'utilisent.
  ed.lines.forEach(([a, b], i) => { if (del.p.has(a) || del.p.has(b)) del.l.add(i); });
  ed.circles.forEach((c, i) => { if (del.p.has(c.c)) del.c.add(i); });
  ed.arcs.forEach((x, i) => { if ([x.c, x.a, x.b].some((p) => del.p.has(p))) del.a.add(i); });
  ovals.forEach((e, i) => { if (del.p.has(e.c) || del.p.has(e.a)) del.e.add(i); });
  ed.arcs.forEach((x, i) => { if (del.e.has(x.e)) del.a.add(i); });
  // Une ellipse dont le dernier arc part ne redevient pas entière : elle part avec lui.
  ovals.forEach((_, i) => { const on = ed.arcs.map((x, k) => [x, k]).filter(([x]) => x.e === i); if (on.length && on.every(([, k]) => del.a.has(k))) del.e.add(i); });
  if (![...Object.values(del)].some((s) => s.size)) return false;
  // Boucles qui passent par une ligne ou un arc supprimés : retirées.
  const lineGone = (p, q) => ed.lines.some(([a, b], i) => del.l.has(i) && ((a === p && b === q) || (a === q && b === p)));
  const loops = ed.loops.filter((l) => {
    if (l.some((it) => typeof it !== 'number' && del.a.has(it.a ?? it.r))) return false;
    const s = loopPoints(ed, l);
    return !s.some((p, k) => lineGone(p, s[(k + 1) % s.length]) || del.p.has(p));
  });
  // Profil ouvert (clés « a,b » d'anciens indices) : celui d'avant, plus les côtés des boucles ouvertes.
  const k2 = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`), openKeys = new Set(ed.openProfile ?? []), openArcs = new Set(ed.openArcs ?? []);
  for (const l of ed.loops.filter((x) => !loops.includes(x))) {
    const s = loopPoints(ed, l), arcIn = l.filter((it) => typeof it !== 'number' && !it.s).map((it) => it.a ?? it.r);
    arcIn.forEach((k) => openArcs.add(k));
    s.forEach((p, k) => { const q = s[(k + 1) % s.length]; if (p !== q) openKeys.add(k2(p, q)); });
  }
  // Points devenus orphelins (extrémités ou centres d'éléments supprimés, plus utilisés).
  const used = new Set();
  ed.lines.forEach(([a, b], i) => { if (!del.l.has(i)) { used.add(a); used.add(b); } });
  ed.circles.forEach((c, i) => { if (!del.c.has(i)) used.add(c.c); });
  ed.arcs.forEach((x, i) => { if (!del.a.has(i)) [x.c, x.a, x.b].forEach((p) => used.add(p)); });
  ovals.forEach((e, i) => { if (!del.e.has(i)) { used.add(e.c); used.add(e.a); } });
  const curves = [...(ed.splines ?? []), ...ed.loops.flatMap((l) => l.filter((it) => it.s).map((it) => it.s))]; // courbes lisses : leurs points restent
  curves.forEach((s) => s.forEach((p) => used.add(p)));
  const touched = new Set([...del.p]);
  ovals.forEach((e, i) => { if (del.e.has(i)) { touched.add(e.c); touched.add(e.a); } });
  ed.lines.forEach(([a, b], i) => { if (del.l.has(i)) { touched.add(a); touched.add(b); } });
  ed.circles.forEach((c, i) => { if (del.c.has(i)) touched.add(c.c); });
  ed.arcs.forEach((x, i) => { if (del.a.has(i)) [x.c, x.a, x.b].forEach((p) => touched.add(p)); });
  for (const p of touched) if (!used.has(p)) del.p.add(p);
  // Renumérotation.
  const remap = (n, gone) => { const m = new Map(); let k = 0; for (let i = 0; i < n; i++) if (!gone.has(i)) m.set(i, k++); return m; };
  const M = { p: remap(ed.pts.length, del.p), l: remap(ed.lines.length, del.l), c: remap(ed.circles.length, del.c), a: remap(ed.arcs.length, del.a), e: remap(ovals.length, del.e) };
  ed.cons = ed.cons.filter((c) => {
    const sorts = SketchMarks.REFS[c.kind] ?? '';
    return c.refs.every((r, k) => M[sorts[k]]?.has(r));
  }).map((c) => ({ ...c, refs: c.refs.map((r, k) => M[SketchMarks.REFS[c.kind][k]].get(r)) }));
  const gone = ed.loops.filter((x) => !loops.includes(x)).flatMap((l) => l.filter((it) => it.s && l.length > 1).map((it) => it.s)); // bords d'un contour défait : ouverts
  ed.splines = [...(ed.splines ?? []), ...gone].filter((s) => !s.some((p) => del.p.has(p)));
  for (const s of new Set([...ed.splines, ...loops.flatMap((l) => l.filter((it) => it.s).map((it) => it.s))])) s.splice(0, s.length, ...s.map((p) => M.p.get(p))); // en place : les listes partagées suivent
  ed.loops = loops.map((l) => l.map((it) => (typeof it === 'number' ? M.p.get(it) : it.s ? it : it.a != null ? { a: M.a.get(it.a) } : { r: M.a.get(it.r) })));
  if (ed.openProfile || openKeys.size) ed.openProfile = ed.lines.filter(([a, b], i) => !del.l.has(i) && openKeys.has(k2(a, b))).map(([a, b]) => k2(M.p.get(a), M.p.get(b)));
  if (ed.openArcs || openArcs.size) ed.openArcs = new Set([...openArcs].filter((k) => M.a.has(k)).map((k) => M.a.get(k)));
  ed.lines = ed.lines.filter((_, i) => !del.l.has(i)).map(([a, b]) => [M.p.get(a), M.p.get(b)]);
  ed.circles = ed.circles.filter((_, i) => !del.c.has(i)).map((c) => ({ ...c, c: M.p.get(c.c) }));
  ed.arcs = ed.arcs.filter((_, i) => !del.a.has(i)).map((x) => ({ c: M.p.get(x.c), a: M.p.get(x.a), b: M.p.get(x.b), ...(x.e == null ? {} : { e: M.e.get(x.e) }) }));
  ed.ellipses = ovals.filter((_, i) => !del.e.has(i)).map((e) => ({ ...e, c: M.p.get(e.c), a: M.p.get(e.a) }));
  ed.pts = ed.pts.filter((_, i) => !del.p.has(i));
  ed.sel = [];
  return M; // renumérotation (vraie) : { p, l, c, a } de Map ancien → nouveau
}

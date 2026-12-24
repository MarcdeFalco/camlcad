// Contours fermés d'une esquisse : cherchés dans ses lignes et ses arcs après un ajustement,
// ou quand des lignes tracées une à une se referment.
export const key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);

// Composantes où chaque sommet a exactement deux arêtes (lignes [a, b], arcs { k, a, b }) :
// boucles au format de l'éditeur (points ; un arc {a: k} ou {r: k} tient lieu de ses deux
// extrémités). Rend aussi les clés des lignes et les arcs utilisés.
export function cycles(lines, arcs = []) {
  const edges = [...lines.map(([u, v]) => ({ u, v, k: null })), ...arcs.map(({ k, a, b }) => ({ u: a, v: b, k }))];
  const adj = new Map(), add = (x, e) => { if (!adj.has(x)) adj.set(x, []); adj.get(x).push(e); };
  edges.forEach((e, i) => { add(e.u, i); add(e.v, i); });
  const used = new Set(), out = { loops: [], lines: new Set(), arcs: new Set() };
  for (let e0 = 0; e0 < edges.length; e0++) {
    if (used.has(e0)) continue;
    const seq = []; let cur = edges[e0].u, e = e0, ok = true;
    for (;;) {
      if (adj.get(cur).length !== 2) ok = false;
      used.add(e);
      const E = edges[e], to = E.u === cur ? E.v : E.u;
      seq.push({ e: E, from: cur });
      if (to === edges[e0].u) break;
      if (adj.get(to).length !== 2) { ok = false; break; }
      const next = adj.get(to).find((x) => x !== e);
      if (next == null || used.has(next)) { ok = false; break; }
      cur = to; e = next;
    }
    const nArcs = seq.filter((x) => x.e.k != null).length;
    if (!ok || seq.length < (nArcs ? 2 : 3)) continue;
    // Départ juste après un arc : un arc fournit sa propre extrémité d'arrivée.
    const s0 = Math.max(0, seq.findIndex((x) => x.e.k != null) + 1), rot = [...seq.slice(s0), ...seq.slice(0, s0)];
    const items = [];
    rot.forEach((x, i) => {
      if (x.e.k != null) { items.push(x.from === x.e.u ? { a: x.e.k } : { r: x.e.k }); out.arcs.add(x.e.k); }
      else { if (rot[(i - 1 + rot.length) % rot.length].e.k == null) items.push(x.from); out.lines.add(key(x.e.u, x.e.v)); }
    });
    out.loops.push(items);
  }
  return out;
}

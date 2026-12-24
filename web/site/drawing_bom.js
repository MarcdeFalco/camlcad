// Mise en plan d'un assemblage (Black Book ch. 11, Practical 2, Table → Parts List) :
// nomenclature (repère, quantité, désignation, matière) et bulles reliées à chaque pièce
// de la vue choisie. Les pièces de même nom (aux chiffres de fin près) font une ligne.
const r2 = (x) => Math.round(x * 100) / 100;
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function bomItems(names) {
  const rows = [], idx = new Map();
  names.forEach((n, i) => {
    const k = n.replace(/[_ ]?\d+$/, '');
    if (!idx.has(k)) { idx.set(k, rows.length); rows.push({ item: rows.length + 1, name: k, qty: 0, parts: [] }); }
    const r = rows[idx.get(k)]; r.qty++; r.parts.push(i);
  });
  return rows;
}

// Bulles : ancre au milieu de la plus longue arête visible de la pièce, bulle rejetée hors de
// la vue dans la direction de l'ancre, décalée tant qu'elle chevauche une autre.
export function balloonsSVG(rows, V) {
  const [a, b, c, d] = V.rect, cx = (a + c) / 2, cy = (b + d) / 2, R = Math.hypot(c - a, d - b) / 2 + 10, placed = [];
  let o = `<g class="balloons" stroke="#000" stroke-width="0.25" fill="none">`;
  for (const row of rows) {
    let best = null, bl = 0;
    for (const s of [...V.g.vis, ...V.g.hid]) if (row.parts.includes(s[6])) { const l = Math.hypot(s[2] - s[0], s[3] - s[1]) * (V.g.vis.includes(s) ? 2 : 1); if (l > bl) { bl = l; best = s; } }
    if (!best) continue;
    const [ax, ay] = V.toSheet((best[0] + best[2]) / 2, (best[1] + best[3]) / 2);
    let ang = Math.atan2(ay - cy, ax - cx), X, Y;
    for (let k = 0; k < 40; k++) {
      X = cx + R * Math.cos(ang); Y = cy + R * Math.sin(ang);
      if (!placed.some(([x, y]) => Math.hypot(x - X, y - Y) < 10)) break;
      ang += (k % 2 ? -1 : 1) * 0.12 * (k + 1);
    }
    placed.push([X, Y]);
    const u = [(ax - X) / Math.hypot(ax - X, ay - Y), (ay - Y) / Math.hypot(ax - X, ay - Y)];
    o += `<g class="balloon" data-item="${row.item}"><circle cx="${r2(ax)}" cy="${r2(ay)}" r="0.6" fill="#000"/><line x1="${r2(X + u[0] * 4)}" y1="${r2(Y + u[1] * 4)}" x2="${r2(ax)}" y2="${r2(ay)}"/>` +
      `<circle cx="${r2(X)}" cy="${r2(Y)}" r="4" stroke-width="0.35"/><text x="${r2(X)}" y="${r2(Y + 1.3)}" font-size="3.5" text-anchor="middle" stroke="none" fill="#000">${row.item}</text></g>`;
  }
  return o + `</g>\n`;
}

export function tableSVG(rows, x, y, material) {
  const cols = [['REP.', 12], ['QTÉ', 12], ['DÉSIGNATION', 70], ['MATIÈRE', 36]], w = cols.reduce((t, c) => t + c[1], 0), h = 6;
  let o = `<g class="bom" fill="none" stroke="#000" stroke-width="0.3"><rect x="${r2(x)}" y="${r2(y)}" width="${w}" height="${h}"/>` +
    `<text x="${r2(x + w / 2)}" y="${r2(y + 4.2)}" font-size="3.2" text-anchor="middle" stroke="none" fill="#000">NOMENCLATURE</text>`;
  const line = (yy, cells, head) => {
    let xx = x, s = '';
    cols.forEach(([, cw], i) => { s += `<rect x="${r2(xx)}" y="${r2(yy)}" width="${cw}" height="${h}"/><text x="${r2(xx + 1.5)}" y="${r2(yy + 4.2)}" font-size="${head ? 2.6 : 3}" stroke="none" fill="#000">${esc(cells[i])}</text>`; xx += cw; });
    return `<g class="${head ? 'bom-head' : 'bom-row'}">${s}</g>`;
  };
  o += line(y + h, cols.map((c) => c[0]), true);
  rows.forEach((r, i) => { o += line(y + h * (i + 2), [r.item, r.qty, r.name, material]); });
  return o + `</g>\n`;
}

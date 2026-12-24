// Mise en plan en PDF vectoriel, à l'échelle (1 unité du SVG = 1 mm) : traits, chemins
// M/L/Z, rectangles, cercles, textes en Helvetica (WinAnsi : accents, Ø, ×), hachures par
// découpe, pointillés. Lit le SVG produit par drawing_sheet.js.
const K = 72 / 25.4;
const n = (x) => (Math.round(x * 1000) / 1000).toString();
const rgb = (c) => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c ?? '');
  if (!m) return [0, 0, 0];
  const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
};
const pdfStr = (s) => '(' + [...s].map((ch) => {
  const c = ch.charCodeAt(0);
  if (ch === '(' || ch === ')' || ch === '\\') return '\\' + ch;
  if (c >= 32 && c < 127) return ch;
  const w = { 8364: 128, 8211: 150, 8212: 151, 8217: 146 }[c] ?? (c < 256 ? c : 63);
  return '\\' + w.toString(8).padStart(3, '0');
}).join('') + ')';

function pathOps(d) { // M x y L x y … Z
  const t = d.match(/[MLZ]|-?[\d.]+(?:e-?\d+)?/gi) ?? [], o = [];
  for (let i = 0; i < t.length;) {
    const c = t[i++].toUpperCase();
    if (c === 'Z') { o.push('h'); continue; }
    o.push(`${n(+t[i])} ${n(+t[i + 1])} ${c === 'M' ? 'm' : 'l'}`); i += 2;
    while (i < t.length && !/[MLZ]/i.test(t[i])) { o.push(`${n(+t[i])} ${n(+t[i + 1])} l`); i += 2; }
  }
  return o;
}
const circleOps = (cx, cy, r) => {
  const k = 0.5523 * r;
  return [`${n(cx + r)} ${n(cy)} m`, `${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c`, `${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c`,
    `${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c`, `${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c`, 'h'];
};
function bbox(ops) {
  const xs = [], ys = [];
  for (const o of ops) { const p = o.split(' '); for (let i = 0; i + 1 < p.length; i += 2) if (!isNaN(+p[i]) && !isNaN(+p[i + 1])) { xs.push(+p[i]); ys.push(+p[i + 1]); } }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export function svgToPdf(svgText) {
  const root = new DOMParser().parseFromString(svgText, 'image/svg+xml').documentElement;
  const [, , W, H] = root.getAttribute('viewBox').split(/\s+/).map(Number), out = [`${n(K)} 0 0 ${n(-K)} 0 ${n(H * K)} cm`, '1 J 1 j'];
  const walk = (el, st) => {
    const a = (k) => el.getAttribute(k);
    if (el.tagName === 'defs' || el.classList?.contains('vbox') || el.classList?.contains('paper')) return;
    const s = { ...st };
    for (const k of ['stroke', 'fill', 'stroke-width', 'stroke-dasharray', 'font-size', 'text-anchor']) if (a(k) != null) s[k] = a(k);
    const tr = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(a('transform') ?? '');
    if (el.tagName === 'g' || el.tagName === 'svg') {
      if (tr) out.push('q', `1 0 0 1 ${n(+tr[1])} ${n(+tr[2])} cm`);
      for (const c of el.children) walk(c, s);
      if (tr) out.push('Q');
      return;
    }
    if (el.tagName === 'text') {
      const fs = +(s['font-size'] ?? 3.5), txt = el.textContent, w = txt.length * fs * 0.53;
      let x = +a('x'), y = +a('y');
      const rot = /rotate\(([-\d.]+)/.exec(a('transform') ?? ''), ang = rot ? (+rot[1] * Math.PI) / 180 : 0;
      const dx = s['text-anchor'] === 'middle' ? -w / 2 : s['text-anchor'] === 'end' ? -w : 0;
      const c = Math.cos(ang), si = Math.sin(ang), [r, g, b] = rgb(s.fill && s.fill !== 'none' ? s.fill : '#000');
      x += dx * c; y += dx * si;
      out.push(`${n(r)} ${n(g)} ${n(b)} rg`, 'BT', `/F1 ${n(fs)} Tf`, `${n(c)} ${n(si)} ${n(si)} ${n(-c)} ${n(x)} ${n(y)} Tm`, `${pdfStr(txt)} Tj`, 'ET');
      return;
    }
    let ops = null;
    if (el.tagName === 'line') ops = [`${n(+a('x1'))} ${n(+a('y1'))} m`, `${n(+a('x2'))} ${n(+a('y2'))} l`];
    else if (el.tagName === 'path') ops = pathOps(a('d') ?? '');
    else if (el.tagName === 'rect') ops = [`${n(+a('x'))} ${n(+a('y'))} ${n(+a('width'))} ${n(+a('height'))} re`];
    else if (el.tagName === 'circle') ops = circleOps(+a('cx'), +a('cy'), +a('r'));
    if (!ops || !ops.length) return;
    const fill = s.fill && s.fill !== 'none' ? s.fill : null, stroke = s.stroke && s.stroke !== 'none' ? s.stroke : null;
    if (fill?.startsWith('url(')) { // hachures à 45°, pas de 2 mm, dans le contour (pair-impair)
      const [x0, y0, x1, y1] = bbox(ops), hs = [];
      for (let c = x0 - (y1 - y0); c < x1; c += 2 * Math.SQRT2) hs.push(`${n(c)} ${n(y1)} m`, `${n(c + (y1 - y0))} ${n(y0)} l`);
      out.push('q', ...ops, 'W* n', '0 0 0 RG 0.2 w [] 0 d', ...hs, 'S', 'Q');
    } else if (fill) { const [r, g, b] = rgb(fill); out.push(`${n(r)} ${n(g)} ${n(b)} rg`, ...ops, a('fill-rule') === 'evenodd' ? 'f*' : 'f'); }
    if (stroke && !fill?.startsWith('url(')) {
      const [r, g, b] = rgb(stroke), dash = s['stroke-dasharray'] ? `[${s['stroke-dasharray'].split(/[ ,]+/).join(' ')}] 0 d` : '[] 0 d';
      out.push(`${n(r)} ${n(g)} ${n(b)} RG`, `${n(+(s['stroke-width'] ?? 0.25))} w`, dash, ...ops, 'S');
    }
  };
  walk(root, { stroke: 'none', fill: '#000' });
  const content = out.join('\n'), objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(W * K)} ${n(H * K)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  let pdf = '%PDF-1.4\n', offs = [];
  objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return new Blob([Uint8Array.from(pdf, (c) => c.charCodeAt(0) & 255)], { type: 'application/pdf' });
}

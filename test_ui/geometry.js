// Contrôles géométriques sur le STL que l'utilisateur exporte : le fichier relu, pas l'état de la page.
import { readFile } from 'node:fs/promises';

// Bouton STL, puis { n, tris: [[[x,y,z]×3]], closed, volume (mm³), min, max }.
export async function exportStl(page) {
  const down = page.waitForEvent('download'), files = page.locator('#export-files');
  await page.locator('#export-stl').click();
  // Plusieurs corps séparés : le dialogue propose un fichier par corps ; ici, un seul pour tout.
  if (await Promise.race([down.then(() => false), files.waitFor().then(() => true, () => false)])) { await files.selectOption('one'); await page.getByRole('button', { name: 'Exporter' }).click(); }
  const dl = await down;
  return stlOf(await readFile(await dl.path()));
}
// STL binaire lu : triangles, volume, boîte, fermé.
export function stlOf(buf) {
  const n = buf.readUInt32LE(80), tris = [];
  for (let i = 0; i < n; i++) tris.push([0, 1, 2].map((k) => [0, 1, 2].map((c) => buf.readFloatLE(84 + 50 * i + 12 + 12 * k + 4 * c))));
  // Fermé et bien orienté : chaque arête parcourue autant de fois dans un sens que dans l'autre.
  const edges = new Map(), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; let volume = 0;
  for (const t of tris) {
    const [a, b, c] = t, k = t.map(String);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    for (const p of t) p.forEach((x, i) => { min[i] = Math.min(min[i], x); max[i] = Math.max(max[i], x); });
    for (let i = 0; i < 3; i++) { const u = k[i], v = k[(i + 1) % 3], fwd = u < v, e = fwd ? `${u}|${v}` : `${v}|${u}`; edges.set(e, (edges.get(e) ?? 0) + (fwd ? 1 : -1)); }
  }
  return { n, tris, volume, min, max, closed: n > 0 && [...edges.values()].every((x) => x === 0) };
}

// Distances, triées, où la demi-droite (o, d) traverse la surface.
export function rayHits(tris, o, d) {
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const out = [];
  for (const [a, b, c] of tris) {
    const e1 = sub(b, a), e2 = sub(c, a), p = cr(d, e2), det = dot(e1, p);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(o, a), u = dot(s, p) / det, q = cr(s, e1), v = dot(d, q) / det, t = dot(e2, q) / det;
    if (u >= 0 && v >= 0 && u + v <= 1 && t > 1e-6) out.push(t);
  }
  return out.sort((x, y) => x - y).filter((t, i, l) => i === 0 || t - l[i - 1] > 1e-4); // arête commune : un seul passage
}

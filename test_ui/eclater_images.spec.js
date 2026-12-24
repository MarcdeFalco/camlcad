// Black Book, chapitre 10 (Auto Explode, Publish) : vue éclatée le long d'un axe, animée, exportée en
// images PNG et en vidéo ; une course du mécanisme en images.
import { test, expect } from './fixtures.js';
import { open, shot, cmd } from './lib.js';
import { readFile } from 'node:fs/promises';
import { crc32 } from 'node:zlib';

// Fichiers d'une archive ZIP non compressée, lus par son répertoire central ; sommes vérifiées.
function unzip(b) {
  const end = b.length - 22, out = []; expect(b.readUInt32LE(end)).toBe(0x06054b50);
  let p = b.readUInt32LE(end + 16);
  for (let k = b.readUInt16LE(end + 10); k > 0; k--) {
    const n = b.readUInt16LE(p + 28), size = b.readUInt32LE(p + 24), at = b.readUInt32LE(p + 42), name = b.toString('utf8', p + 46, p + 46 + n), data = b.subarray(at + 30 + n, at + 30 + n + size);
    expect(crc32(data)).toBe(b.readUInt32LE(p + 16)); expect(data.toString('latin1', 1, 4)).toBe('PNG');
    out.push({ name, data }); p += 46 + n;
  }
  return out;
}
const save = async (page, click) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }), click()]); return { name: dl.suggestedFilename(), data: await readFile(await dl.path()) }; };
// Étendue de chaque pièce le long de z, triée.
const spans = (page) => page.evaluate(() => window.camlcadSection.ctx.targets().map(({ object: o, mesh: { vertices: V } }) => {
  o.updateMatrixWorld(true); const e = o.matrixWorld.elements; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < V.length; i += 3) { const z = e[2] * V[i] + e[6] * V[i + 1] + e[10] * V[i + 2] + e[14]; lo = Math.min(lo, z); hi = Math.max(hi, z); }
  return [lo, hi];
}).sort((a, b) => a[0] - b[0]));
const gaps = (s) => s.slice(1).map(([lo], k) => lo - s[k][1]);

test('vue éclatée le long d’un axe, images et vidéo', async ({ page }) => {
  await open(page, 'bielle');
  await page.getByRole('button', { name: 'MÉCANISME' }).click();
  const before = await spans(page);
  await cmd(page, 'Éclater');
  await page.locator('#dialog select').selectOption('z');
  await expect(page.locator('#explode')).toHaveValue('1');
  const g = gaps(await spans(page)); // plus aucun chevauchement en hauteur, au moins 5 mm entre pièces
  expect(g.length).toBe(3); for (const x of g) expect(x).toBeGreaterThan(4.99);
  await shot(page, '215-eclate-axe');
  const zip = await save(page, () => page.locator('#explode-images').click());
  expect(zip.name).toBe('bielle-eclate.zip');
  const im = unzip(zip.data);
  expect(im.length).toBe(24); expect(im[0].name).toBe('bielle-eclate-01.png');
  expect(im[23].data.equals(im[0].data)).toBe(false);
  const video = await save(page, () => page.locator('#explode-video').click());
  expect(video.name).toBe('bielle-eclate.webm'); expect(video.data.subarray(0, 4).toString('hex')).toBe('1a45dfa3');
  await page.getByRole('button', { name: 'Fermer' }).click();
  const after = await spans(page); after.forEach((s, i) => s.forEach((x, k) => expect(Math.abs(x - before[i][k])).toBeLessThan(1e-6)));
});

test('course du mécanisme en images', async ({ page }) => {
  await open(page, 'bielle');
  await page.getByRole('button', { name: 'MÉCANISME' }).click();
  const pose = () => page.evaluate(() => window.camlcadSection.ctx.targets().map((t) => t.object.matrix.elements.map((x) => +x.toFixed(3))));
  const before = await pose();
  const im = unzip((await save(page, () => cmd(page, 'Images'))).data);
  expect(im.length).toBe(24);
  expect(new Set(im.slice(0, 23).map((f) => crc32(f.data))).size).toBeGreaterThan(20); // des poses toutes différentes
  await expect.poll(async () => JSON.stringify(await pose()) === JSON.stringify(before)).toBe(true); // la pose de départ est revenue
});

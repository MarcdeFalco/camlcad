// Black Book, ch. 11, Practice : « faire les plans des pièces du chapitre 5 ». Chaque pièce
// (kit/ch5_*.ml, telle que la construisent nos scénarios du ch. 5) est ouverte, mise en plan
// automatiquement (face, dessus, gauche, isométrique, coupe A-A, cotes d'encombrement), puis
// exportée en PDF. Vérifié : vues dans le cadre, sans chevauchement entre elles ni avec le
// cartouche, traits présents dans chaque vue, cotes égales à l'encombrement de la pièce.
import { test, expect } from './fixtures.js';
import { open, shot } from './lib.js';
import { readFile, readdir } from 'node:fs/promises';

const KIT = new URL('./kit/', import.meta.url).pathname;
const parts = (await readdir(KIT)).filter((f) => f.startsWith('ch5_'));

for (const f of parts) test(`plan automatique : ${f}`, async ({ page }) => {
  await open(page, 'nouveau');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Ouvrir…' }).click()]);
  await chooser.setFiles(KIT + f);
  await expect(page.locator('#docname')).toHaveValue(f.replace('.ml', ''));
  await expect.poll(() => page.evaluate(() => window.camlcadView.part?.geometry.attributes.position.count ?? 0), { timeout: 60_000 }).toBeGreaterThan(0);
  await expect(page.locator('#status')).not.toHaveClass(/err/);
  const size = await page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; });
  await page.locator('#drawing').click();
  await page.getByRole('button', { name: 'Plan automatique' }).click();
  await expect(page.locator('.dws-main .view')).toHaveCount(5);
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.dws-main .view')].map((g) => {
    const b = g.querySelector('.visible').getBBox(); return { o: g.dataset.orient, n: g.querySelector('.visible').getAttribute('d').length, b: [b.x, b.y, b.x + b.width, b.y + b.height] }; }));
  for (const v of boxes) {
    expect(v.n, `traits de la vue ${v.o}`).toBeGreaterThan(20);
    expect(v.b[0]).toBeGreaterThan(10); expect(v.b[1]).toBeGreaterThan(10); expect(v.b[2]).toBeLessThan(287); expect(v.b[3]).toBeLessThan(200);
    expect(v.b[2] < 167 || v.b[3] < 172, `vue ${v.o} hors du cartouche`).toBe(true);
  }
  const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(over(boxes[i].b, boxes[j].b), `${boxes[i].o} / ${boxes[j].o}`).toBe(false);
  const dims = (await page.locator('.dws-main .dim text').allTextContents()).map(Number);
  expect(dims.length).toBe(3);
  [size[0], size[2], size[1]].forEach((s, i) => expect(Math.abs(dims[i] - s)).toBeLessThan(0.05));
  await shot(page, `c11x-${f.replace('.ml', '')}`);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF', exact: true }).click()]);
  expect((await readFile(await dl.path(), 'latin1')).startsWith('%PDF-1.4')).toBe(true);
});

// Black Book, chapitre 3 (Extrude, Extent « To ») : un cylindre esquissé à côté d'une boîte,
// extrudé « jusqu'à » la face du dessus de la boîte (cliquée) : même hauteur, 10 mm ; la
// hauteur est écrite Face.distance et suit la boîte quand on la change.
import { test, expect } from './fixtures.js';
import { open, shot, clickSketch, worldPoint, clickAt, triangles, code, cmd } from './lib.js';

test('extrusion jusqu’à une face', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.locator('[data-tool=circle]').click();
  await clickSketch(page, -10, -10); await clickSketch(page, -7, -10);
  await page.locator('#sketch-extrude').click();
  await page.locator('#extrude-to').click();
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await expect(page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input')).toHaveValue('10');
  await shot(page, '192-jusqua');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toMatch(/extrude ~h:\(Float\.abs \(Face\.distance plan\d boite1 1\)\) esquisse\d/);
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  await cmd(page, 'Propriétés');
  const vol = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  expect(vol).toBeCloseTo(4 + (Math.PI * 9 * 10) / 1000, 1);
  await page.getByRole('button', { name: 'Fermer' }).click();
  // La boîte monte à 18 mm : le cylindre la suit.
  await page.locator('#timeline .feat', { hasText: 'boite1' }).dblclick();
  const h = page.locator('#dialog .lit input[type=number]').nth(2);
  await h.fill('18'); await h.press('Tab');
  await expect.poll(() => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return Math.round(g.boundingBox.max.z); })).toBe(18);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await cmd(page, 'Propriétés');
  const vol2 = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  expect(vol2).toBeCloseTo(7.2 + (Math.PI * 9 * 18) / 1000, 1);
});

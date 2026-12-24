// Esquisser sous une pièce posée sur le plan XY : le plan est confondu avec la face du dessous, et
// prenait le clic. La face l'emporte ; le plan reste à prendre à côté de la pièce.
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, clickAt, worldPoint, triangles } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

const fill = (page, label, v) => page.locator('#dialog .drow', { hasText: label }).locator('input').first().fill(String(v));
const ok = async (page) => { await page.getByRole('button', { name: 'OK', exact: true }).click(); await expect(page.locator('#dialog')).toBeHidden(); };

test('logement dessiné sous une boîte, vue de dessous', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte'); await fill(page, 'Longueur', 30); await fill(page, 'Largeur', 30); await fill(page, 'Hauteur', 10); await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Ajuster');
  // Tourner la vue à la souris jusqu'à voir le dessous.
  await page.mouse.move(700, 700); await page.mouse.down(); await page.mouse.move(700, 180, { steps: 14 }); await page.mouse.up();
  expect(await page.evaluate(() => window.camlcadView.camera.position.z)).toBeLessThan(0);
  await cmd(page, 'Ajuster');
  await cmd(page, 'Esquisse');
  await shot(page, 'esquisse-dessous-choix');
  await clickAt(page, await worldPoint(page, [12, 12, 0]));
  await expect(page.locator('#sketch-extrude')).toBeVisible();
  await page.keyboard.press('r'); await clickAt(page, await worldPoint(page, [8, 8, 0])); await clickAt(page, await worldPoint(page, [22, 22, 0]));
  await page.keyboard.press('e');
  await fill(page, 'Distance', 4);
  await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption('cut');
  await shot(page, 'esquisse-dessous-apercu');
  await ok(page); await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  await shot(page, 'esquisse-dessous-logement');
  expect(await code(page)).toContain('Face.on boite1 "bas"');
  const s = await exportStl(page); expect(s.closed).toBe(true);
  expect(s.volume).toBeCloseTo(30 * 30 * 10 - 14 * 14 * 4, -2);
  expect(rayHits(s.tris, [15, 15, -5], [0, 0, 1])[0]).toBeCloseTo(9, 1); // creusé vers le haut, sur 4 mm
});

test('à côté de la pièce, le plan XY se prend toujours', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte'); await ok(page); await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Esquisse'); await clickAt(page, await worldPoint(page, [36, 24, 0]));
  await expect(page.locator('#sketch-extrude')).toBeVisible();
  expect(await page.evaluate(() => window.camlcadSketch.planeCode)).toMatch(/Plane.xy$/);
});

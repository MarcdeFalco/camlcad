// Courbe lisse ouverte (outil Courbe) : un bord du contour comme une ligne. Une demi-plaque
// (deux lignes et une courbe), sa symétrie par un axe, l'extrusion, la relecture, la suppression.
import { test, expect } from './fixtures.js';
import { open, shot, clickSketch, worldPoint, clickAt, code, triangles } from './lib.js';

const sketchOnXY = async (page) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
};
const curve = async (page, pts) => { await page.locator('[data-tool=spline]').click(); for (const [x, y] of pts) await clickSketch(page, x, y); };
const extrude = async (page, d, min = 20) => {
  await page.locator('#sketch-extrude').click();
  await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').fill(String(d));
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(min);
};
const status = (page) => page.locator('#status').innerText();

test('courbe ouverte refermée par des lignes', async ({ page }) => {
  await sketchOnXY(page);
  await curve(page, [[-20, 0], [-10, 9], [8, 12], [20, 0]]);
  await page.keyboard.press('Enter');
  await expect(page.locator('#sketch-extrude')).toBeDisabled(); // ouverte : pas encore de contour
  await page.locator('[data-tool=poly]').click();
  for (const [x, y] of [[20, 0], [20, -10], [-20, -10], [-20, 0]]) await clickSketch(page, x, y);
  await page.keyboard.press('Escape');
  await expect(page.locator('#sketch-extrude')).toBeEnabled();
  await shot(page, 'courbe-ouverte');
  await extrude(page, 5);
  expect(await code(page)).toMatch(/path \[.*spline \[ p0; p1; p2; p3 \]|path \[.*spline \[ p3; p2; p1; p0 \]/);
  // Relue : le contour est toujours là, et la courbe se choisit et s'efface d'un clic.
  await page.locator('#tree .row', { hasText: 'esquisse1' }).dblclick();
  await expect(page.locator('#sketch-extrude')).toBeEnabled();
  await clickSketch(page, -10, 9.8); await page.keyboard.press('Escape');
  await clickSketch(page, 0, 11.6); // entre deux points de passage : la courbe
  await page.keyboard.press('Delete');
  await expect(page.locator('#sketch-extrude')).toBeDisabled();
  await page.keyboard.press('Control+z');
  await expect(page.locator('#sketch-extrude')).toBeEnabled();
  await page.getByRole('button', { name: 'Abandonner' }).click();
});

test('courbe qui ne ferme aucun contour : gardée avec l’esquisse', async ({ page }) => {
  await sketchOnXY(page);
  await page.locator('[data-tool=rect]').click();
  await clickSketch(page, -20, -15); await clickSketch(page, 20, -5);
  await curve(page, [[-15, 5], [0, 14], [15, 5]]);
  await page.keyboard.press('Enter');
  await extrude(page, 5, 11); // le rectangle seul
  expect(await status(page)).toMatch(/^40 × 10 × 5 mm/);
  // Rouverte : la courbe est là ; des lignes la referment, et le contour s'extrude.
  await page.locator('#tree .row', { hasText: 'esquisse1' }).dblclick();
  await expect(page.locator('#sketch-extrude')).toBeEnabled();
  await page.locator('[data-tool=poly]').click();
  for (const [x, y] of [[15, 5], [-15, 5]]) await clickSketch(page, x, y);
  await page.keyboard.press('Escape');
  await shot(page, 'courbe-gardee');
  await page.locator('#sketch-finish').click();
  await expect.poll(() => code(page)).toMatch(/spline \[/);
  expect(await code(page)).not.toContain('courbes ouvertes');
});

test('demi-contour à courbe, puis symétrie', async ({ page }) => {
  await sketchOnXY(page);
  await curve(page, [[0, 14], [10, 10], [16, 0]]);
  await clickSketch(page, 16, 0); // dernier point recliqué : courbe terminée
  await page.locator('[data-tool=poly]').click();
  for (const [x, y] of [[16, 0], [16, -8], [0, -8]]) await clickSketch(page, x, y);
  await page.keyboard.press('Escape');
  await page.locator('[data-tool=poly]').click();
  for (const [x, y] of [[0, -8], [0, 14]]) await clickSketch(page, x, y);
  await page.keyboard.press('Escape'); await page.keyboard.press('s');
  // Axe en construction, puis tout le demi-contour et l'axe en dernier.
  await clickSketch(page, 0, 3); await page.keyboard.press('x');
  await clickSketch(page, 13.6, 6);
  for (const [x, y] of [[16, -4], [8, -8], [0, 3]]) await page.keyboard.down('Shift').then(() => clickSketch(page, x, y)).then(() => page.keyboard.up('Shift'));
  await page.locator('#sketch-constraints button', { hasText: 'Symétrie' }).click();
  await shot(page, 'courbe-symetrie');
  await extrude(page, 4);
  await expect.poll(() => status(page)).toMatch(/^32 × 22 × 4 mm/);
  expect((await code(page)).match(/spline \[/g)).toHaveLength(2);
});

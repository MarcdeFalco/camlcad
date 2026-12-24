// Relecture du 24/12 : la coupe gardée survit à une esquisse, et les lignes de la section
// (Intersecter) restent les seules que le tracé coupe, après Annuler ou une suppression.
import { test, expect } from './fixtures.js';
import { sketchOn, cylinder, open, cmd, clickSketch } from './lib7.js';

const lignes = (page) => page.evaluate(() => window.camlcadSketch.lines.length);

test('coupe gardée : toujours en place après une esquisse', async ({ page }) => {
  await open(page, 'support');
  await cmd(page, 'Coupe');
  await page.locator('#dialog .drow', { hasText: 'Garder' }).locator('input').check();
  await page.getByRole('button', { name: 'Fermer' }).click();
  const plan = () => page.evaluate(() => { const c = window.camlcadView.clip; return c ? [...c.normal.toArray(), c.constant] : null; });
  const avant = await plan();
  expect(avant).not.toBeNull();
  await sketchOn(page, 'Plan XY', [-20, -20, 80, 40]);
  await page.locator('#sketch-slice').check();
  expect(await plan()).not.toEqual(avant);
  await page.locator('#sketch-slice').uncheck();
  expect(await plan()).toEqual(avant);
  await page.locator('#sketch-cancel').click();
  expect(await plan()).toEqual(avant);
});

test('case Coupe de la pièce : la pièce devant le plan est vraiment masquée', async ({ page }) => {
  await open(page, 'nouveau');
  await cylinder(page, 12, 20);
  await expect.poll(() => page.evaluate(() => !!window.camlcadView.part && window.camlcadView.upToDate())).toBe(true);
  await sketchOn(page, 'Plan XZ', [-20, -20, 40, 30]);
  // Couleur du dessin au milieu de la pièce : la face vue de dehors, puis l'intérieur (rouge).
  const couleur = () => page.evaluate(() => {
    const { renderer: r, scene, camera } = window.camlcadView, gl = r.getContext(), px = new Uint8Array(4);
    r.render(scene, camera);
    gl.readPixels(gl.drawingBufferWidth / 2 + 7, gl.drawingBufferHeight / 2 + 7, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return [...px];
  });
  const rouge = ([r, g, b]) => r > 1.8 * g && r > 1.8 * b;
  expect(rouge(await couleur())).toBe(false);
  await page.locator('#sketch-slice').check();
  expect(rouge(await couleur())).toBe(true);
  await page.locator('#sketch-slice').uncheck();
  expect(rouge(await couleur())).toBe(false);
});

test('Intersecter annulé : un point posé sur une ligne dessinée ne la coupe pas', async ({ page }) => {
  await open(page, 'nouveau');
  await cylinder(page, 12, 20);
  await expect.poll(() => page.evaluate(() => !!window.camlcadView.part && window.camlcadView.upToDate())).toBe(true);
  await sketchOn(page, 'Plan XZ', [-20, -20, 40, 30]);
  await page.locator('#sketch-intersect').click();
  await expect.poll(() => lignes(page)).toBeGreaterThan(3);
  await page.keyboard.press('Control+z');
  await expect.poll(() => lignes(page)).toBe(0);
  await page.keyboard.press('l');
  for (const [x, y] of [[-15, -8], [15, -14], [15, -18]]) await clickSketch(page, x, y);
  await page.keyboard.press('Escape');
  await expect.poll(() => lignes(page)).toBe(2);
  await page.keyboard.press('l');
  await clickSketch(page, 7, -12.4); await clickSketch(page, 7, 12);
  await page.keyboard.press('Escape');
  await expect.poll(() => lignes(page)).toBe(3);
});

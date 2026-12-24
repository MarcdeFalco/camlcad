// Black Book ch. 5, Practice 10 (vis à tête conique) au clic humain, d'après les seules cotes de
// la figure (captures « pr10-* ») : demi-profil tapé depuis l'origine (Ø50 × 100, tête Ø150 × 40),
// révolution, puis Filetage M50 × 4 sur 60 mm taillé sur la tige cliquée.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });
const volume = async (page) => {
  await cmd(page, 'Propriétés');
  const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  await page.getByRole('button', { name: 'Fermer' }).click();
  return v;
};
test('Practice 10 (ch. 5) au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  const typed = async (v, w) => { await page.keyboard.type(String(v)); await page.keyboard.press('Tab'); await page.keyboard.type(String(w)); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
  await open(page);
  await step('demi-profil', async () => {
    await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
    await page.keyboard.press('l'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 15, 1), { steps: 3 }); await typed(25, 0);
    await page.mouse.move(...await sketchPoint(page, 26, 30), { steps: 3 }); await typed(100, 90); await page.keyboard.press('Escape');
    await page.keyboard.press('f'); await page.waitForTimeout(400);
    await page.keyboard.press('l'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 1, 40), { steps: 3 }); await typed(140, 90);
    await page.keyboard.press('f'); await page.waitForTimeout(400);
    await page.mouse.move(...await sketchPoint(page, 30, 139), { steps: 3 }); await typed(75, 90);
    await humanSketch(page, 25, 100); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await shot(page, 'pr10-1-profil');
  });
  await step('révolution', async () => {
    await page.locator('#sketch-revolve').click(); await expect(page.locator('#dialog')).toContainText('RÉVOLUTION');
    await shot(page, 'pr10-2-revolution'); await page.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => triangles(page)).toBeGreaterThan(0);
    await page.locator('#home').click(); await page.waitForTimeout(600); await page.keyboard.press('f'); await page.waitForTimeout(500);
  });
  // π·25²·100 = 196,35 ; tronc de cône π·40/3·(75² + 75·25 + 25²) = 340,34.
  const v0 = await volume(page);
  expect(v0).toBeCloseTo(536.7, 0);
  await step('filetage M50 × 4 sur 60', async () => {
    await cmd(page, 'Filetage');
    const d = await page.evaluate(() => { const c = window.camlcadView.camera.position; return Math.atan2(c.y, c.x); });
    await humanClick(page, await worldPoint(page, [25 * Math.cos(d), 25 * Math.sin(d), 30]));
    await expect(page.locator('#dialog')).toContainText('arbre Ø50, long de 100 mm');
    await row(page, 'Pas').locator('input').fill('4');
    await row(page, 'Toute la longueur').locator('input').uncheck();
    await page.keyboard.type('60'); // le champ Longueur a pris le clavier
    await shot(page, 'pr10-3-filetage'); await page.keyboard.press('Enter');
    await expect(page.locator('#timeline .feat')).toHaveCount(2);
    await expect.poll(() => triangles(page), { timeout: 60000 }).toBeGreaterThan(5000);
    await page.waitForTimeout(500); await shot(page, 'pr10-4-vis');
  });
  // Filet triangulaire de 0,6134 × 4 = 2,45 mm : la moitié de la couronne retirée, ≈ π·50·2,45/2·60.
  const dv = v0 - (await volume(page));
  expect(dv).toBeGreaterThan(9); expect(dv).toBeLessThan(13);
});

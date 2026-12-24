// Black Book ch. 2, Practice 3 (bloc à deux joues) comme un utilisateur (captures « c2x3-* ») :
// contour de douze lignes à longueurs tapées (joues de 20, partie centrale en retrait de 5),
// deux séparations verticales, cercles concentriques Ø50 et Ø25 au centre, quatre trous Ø12 à
// 23 du haut et 25 d'entraxe (cotes ouvertes du livre pour la largeur : 120 retenu).
import { test, expect } from './fixtures.js';
import { open, shot, sketchPoint, worldPoint, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
test('ch. 2 Practice 3 : contour tapé, trous et cercles', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await page.mouse.move(...await sketchPoint(page, 5, 5)); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await page.mouse.move(...await sketchPoint(page, 50, 30), { steps: 3 }); for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await step('contour tapé', async () => {
    await page.keyboard.press('l'); await humanSketch(page, 0, 0);
    let x = 0, y = 0;
    for (const [dx, dy] of [[20, 0], [0, 5], [80, 0], [0, -5], [20, 0], [0, 71], [-20, 0], [0, -5], [-80, 0], [0, 5], [-20, 0]]) {
      await page.mouse.move(...await sketchPoint(page, x + dx * 0.6 + (dy ? Math.abs(dy) * 0.03 : 0), y + dy * 0.6 + (dx ? Math.abs(dx) * 0.03 : 0)), { steps: 3 });
      await page.keyboard.type(String(Math.abs(dx || dy))); await page.keyboard.press('Enter'); x += dx; y += dy;
    }
    await humanSketch(page, 0, 0); await page.keyboard.press('Escape');
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    expect(await page.evaluate(() => window.camlcadSketch.loops.length)).toBe(1);
  });
  await step('séparations et trous', async () => {
    for (const x of [20, 100]) { await page.keyboard.press('l'); await humanSketch(page, x, 5); await humanSketch(page, x, 66); await page.keyboard.press('Escape'); }
    for (const [x, y, d] of [[60, 35.5, 50], [60, 35.5, 25], [10, 48, 12], [10, 23, 12], [110, 48, 12], [110, 23, 12]]) {
      await page.keyboard.press('c'); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + d / 4, y + 1), { steps: 3 });
      await page.keyboard.type(String(d)); await page.keyboard.press('Enter');
    }
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.camlcadSketch.circles.length)).toBe(6);
    expect(await page.evaluate(() => { const s = window.camlcadSketch; return s.circles[0].c === s.circles[1].c; })).toBe(true); // concentriques : le second centre s'accroche au premier
    await shot(page, 'c2x3-137');
  });
  await page.locator('#sketch-extrude').click();
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await expect(page.locator('#dialog')).toContainText('Régions'); // joues et partie centrale séparées
});

// Outil Cote : l'angle entre deux lignes qui se touchent est l'angle dessiné (entre les deux
// demi-droites issues du sommet), proposé à sa valeur mesurée, affiché et relu tel quel ; un
// point et une ligne donnent leur distance (profondeur d'une rainure).
import { test, expect } from './fixtures.js';
import { open, worldPoint, clickAt, clickSketch, sketchPoint, dblclickDim } from './lib.js';
const ang = (page, s, a, b) => page.evaluate(([s, a, b]) => { const P = window.camlcadSketch.pts, u = Math.atan2(P[a].y - P[s].y, P[a].x - P[s].x), v = Math.atan2(P[b].y - P[s].y, P[b].x - P[s].x); return Math.round(Math.abs((((v - u) * 180) / Math.PI % 360 + 540) % 360 - 180) * 100) / 100; }, [s, a, b]);
test('cote d’angle dessiné, cote point / ligne', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.mouse.move(...await sketchPoint(page, 10, -10)); for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  // Triangle (50, 0), (76, −31), (50, −31) : la première ligne arrive au sommet (76, −31), la seconde en part.
  await page.keyboard.press('l');
  for (const [x, y] of [[50, 0], [76, -31], [50, -31], [50, 0]]) await clickSketch(page, x, y);
  await page.keyboard.press('Escape');
  await page.keyboard.press('d'); await clickSketch(page, 70, -23.85); await clickSketch(page, 70, -31);
  await expect(page.locator('#sketch-ask')).toContainText('Angle');
  expect(Number(await page.locator('#sketch-ask input').inputValue())).toBeCloseTo(50, 0); // l'angle mesuré, pas 90
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('55'); await page.keyboard.press('Enter');
  await expect(page.locator('#sketch-status')).not.toContainText('⚠');
  await expect.poll(() => ang(page, 1, 0, 2)).toBeCloseTo(55, 1); // l'angle dessiné au sommet
  await expect(page.locator('#sketch-dims .dim', { hasText: '55°' })).toBeVisible();
  // Modifiée par double-clic : toujours l'angle dessiné.
  await dblclickDim(page.locator('#sketch-dims .dim', { hasText: '55°' }));
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('60'); await page.keyboard.press('Enter');
  await expect.poll(() => ang(page, 1, 0, 2)).toBeCloseTo(60, 1);
  // Point et ligne : leur distance (le sommet du haut et la base).
  await page.keyboard.press('d'); await clickSketch(page, 50, 0);
  const P0 = await page.evaluate(() => window.camlcadSketch.pts[0]);
  await clickSketch(page, 60, -31);
  await expect(page.locator('#sketch-ask')).toContainText('Distance au côté');
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('35'); await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => { const P = window.camlcadSketch.pts; return Math.round((P[0].y - P[2].y) * 100) / 100; })).toBe(35);
  expect(P0).toBeTruthy();
  await expect(page.locator('#sketch-status')).not.toContainText('⚠');
  // Terminée puis rouverte : l'angle relu est l'angle dessiné.
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click();
  await page.locator('#tree .row', { hasText: /esquisse\d/ }).dblclick();
  await expect(page.locator('#palette')).toBeVisible();
  await expect(page.locator('#sketch-dims .dim', { hasText: '60°' })).toBeVisible();
});

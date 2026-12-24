// Black Book ch. 2, Practical 1 comme un utilisateur (captures « c2p1-* ») : contour de huit
// lignes depuis l'origine, chaque longueur tapée pendant le tracé ; le curseur à peine de
// biais, la ligne se cale sur l'horizontale ou la verticale. L'esquisse est entièrement
// contrainte, comme la figure 110 du livre.
import { test, expect } from './fixtures.js';
import { open, shot, sketchPoint, worldPoint, humanClick, humanSketch } from './lib.js';
test('ch. 2 Practical 1 : contour à longueurs tapées', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await expect(page.locator('#palette')).toBeVisible();
  await page.mouse.move(...await sketchPoint(page, 10, 10)); for (let i = 0; i < 13; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await page.keyboard.press('l'); await humanSketch(page, 0, 0);
  let x = 0, y = 0;
  for (const [dx, dy] of [[30, 0], [0, 40], [20, 0], [0, 55], [-20, 0], [0, 40], [-30, 0]]) {
    // Le curseur dans la direction voulue, un peu de biais (~3°), puis la longueur tapée.
    await page.mouse.move(...await sketchPoint(page, x + dx * 0.6 + (dy ? 1 : 0), y + dy * 0.6 + (dx ? 1 : 0)), { steps: 3 });
    await page.keyboard.type(String(Math.abs(dx || dy))); await page.keyboard.press('Enter');
    x += dx; y += dy;
  }
  await shot(page, 'c2p1-109');
  await humanSketch(page, 0, 0); await page.keyboard.press('Escape');
  await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
  const pts = await page.evaluate(() => window.camlcadSketch.pts.map((p) => [Math.round(p.x * 100) / 100 + 0, Math.round(p.y * 100) / 100 + 0]));
  expect(pts).toEqual([[0, 0], [30, 0], [30, 40], [50, 40], [50, 95], [30, 95], [30, 135], [0, 135]]);
  expect(await page.evaluate(() => window.camlcadSketch.loops.length)).toBe(1);
  await page.keyboard.press('f'); await page.waitForTimeout(300);
  await shot(page, 'c2p1-110');
});

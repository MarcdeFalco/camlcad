// Black Book ch. 2, Practice 2 (plaque à créneaux) comme un utilisateur (captures « c2x2-* ») :
// contour de onze lignes à longueurs tapées, côté gauche et départ de l'arrondi, Arc tangent
// R20 concave tapé dont la fin tombe sur le bout de la ligne du haut (il s'y raccorde), carré
// de 20, quatre trous. Le contour est entièrement contraint avant les trous (cotes ouvertes
// du livre pour leurs positions).
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
test('ch. 2 Practice 2 : contour tapé, arc R20 raccordé, trous', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await page.mouse.move(...await sketchPoint(page, 5, 5)); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await page.mouse.move(...await sketchPoint(page, 60, 40), { steps: 3 }); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  const run = async (start, segs) => {
    await page.keyboard.press('l'); await humanSketch(page, ...start);
    let [x, y] = start;
    for (const [dx, dy] of segs) {
      await page.mouse.move(...await sketchPoint(page, x + dx * 0.6 + (dy ? Math.abs(dy) * 0.03 : 0), y + dy * 0.6 + (dx ? Math.abs(dx) * 0.03 : 0)), { steps: 3 });
      await page.keyboard.type(String(Math.abs(dx || dy))); await page.keyboard.press('Enter'); x += dx; y += dy;
    }
    await page.keyboard.press('Escape');
  };
  await step('contour à longueurs tapées', async () => {
    await run([0, 0], [[40, 0], [0, 10], [10, 0], [0, 20], [30, 0], [0, -20], [60, 0], [0, 30], [10, 0], [0, 50], [-110, 0]]);
    await run([0, 0], [[0, 70], [20, 0]]);
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await shot(page, 'c2x2-a');
  });
  await step('arc R20 concave', async () => {
    await cmd(page, 'Arc tangent'); await humanSketch(page, 20, 70); await page.mouse.move(...await sketchPoint(page, 36, 86), { steps: 3 });
    await page.keyboard.type('20'); await page.keyboard.press('Enter');
    expect(await page.evaluate(() => { const s = window.camlcadSketch, a = s.arcs[0], P = s.pts; return [a.a, a.b].map((i) => [Math.round(P[i].x), Math.round(P[i].y)]); })).toContainEqual([40, 90]); // sur le bout de la ligne du haut
    expect(await page.evaluate(() => window.camlcadSketch.pts.length)).toBe(15); // pas de point de plus
    await shot(page, 'c2x2-b');
  });
  await step('carré 20, cercles', async () => {
    await page.locator('[data-tool=crect]').click(); await humanSketch(page, 20, 50); await page.mouse.move(...await sketchPoint(page, 24, 54), { steps: 3 });
    await page.keyboard.type('20'); await page.keyboard.press('Tab'); await page.keyboard.type('20'); await page.keyboard.press('Enter');
    for (const [x, y, d] of [[20, 20, 20], [60, 70, 20], [110, 70, 20], [110, 35, 40]]) { await page.keyboard.press('c'); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + d / 4, y + 1), { steps: 3 }); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); }
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    await shot(page, 'c2x2-136');
  });
  await step('extrusion : régions', async () => {
    await page.locator('#sketch-extrude').click();
    await expect(page.locator('#dialog')).toContainText('2 contours, 4 cercles');
  });
});

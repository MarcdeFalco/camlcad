// Black Book ch. 2, Practice 4 (chape en U) comme un utilisateur (captures « c2x4-* ») : profil de
// vingt-quatre lignes à longueurs tapées (pieds à rainure de 2, parois de 10, plateau, bossage),
// puis congés R15 aux coins extérieurs du U et R6 aux coins intérieurs. Contour fermé,
// entièrement contraint ; largeur 166.
import { test, expect } from './fixtures.js';
import { open, shot, sketchPoint, worldPoint, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
test('ch. 2 Practice 4 : profil tapé, congés R15 et R6', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await page.mouse.move(...await sketchPoint(page, 5, 5)); for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await page.mouse.move(...await sketchPoint(page, 80, 40), { steps: 3 }); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  const segs = [[10, 0], [0, 2], [25, 0], [0, -2], [10, 0], [0, 55], [76, 0], [0, -55], [10, 0], [0, 2], [25, 0], [0, -2], [10, 0],
    [0, 12], [-35, 0], [0, 53], [-21, 0], [0, 25], [-54, 0], [0, -25], [-21, 0], [0, -53], [-35, 0]];
  await step('profil tapé', async () => {
    await page.keyboard.press('l'); await humanSketch(page, 0, 0);
    let x = 0, y = 0;
    for (const [dx, dy] of segs) {
      await page.mouse.move(...await sketchPoint(page, x + dx * 0.6 + (dy ? Math.abs(dy) * 0.03 : 0), y + dy * 0.6 + (dx ? Math.abs(dx) * 0.03 : 0)), { steps: 3 });
      await page.keyboard.type(String(Math.abs(dx || dy))); await page.keyboard.press('Enter'); x += dx; y += dy;
    }
    await humanSketch(page, 0, 0); await page.keyboard.press('Escape');
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    expect(await page.evaluate(() => window.camlcadSketch.loops.length)).toBe(1);
    await shot(page, 'c2x4-a');
  });
  await step('congés R15 et R6', async () => {
    for (const [x, y, r] of [[35, 65], [131, 65], [45, 55, 6], [121, 55, 6]].map(([x, y, r]) => [x, y, r ?? 15])) {
      await page.getByRole('button', { name: 'Congé' }).click(); await humanSketch(page, x, y);
      await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(r)); await page.keyboard.press('Enter');
    }
    await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(4);
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    await shot(page, 'c2x4-138');
  });
  await page.locator('#sketch-extrude').click();
  await expect(page.locator('#dialog')).toContainText('1 contour');
});

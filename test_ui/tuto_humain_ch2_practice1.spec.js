// Black Book ch. 2, Practice 1 (façade de téléphone) comme un utilisateur (captures « c2x1-* ») :
// rectangle par le centre 46 × 90 tapé, quatre congés R8 (chacun à côté d'un sommet déjà
// arrondi), oblong 20 × 1,3 tapé et calé à l'horizontale, rectangle 15 × 6 et congés R2,
// centres accrochés à l'axe y puis cotés depuis l'origine : entièrement contrainte, 3 régions.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, humanClick, humanSketch } from './lib.js';
const arcs = (page) => page.evaluate(() => window.camlcadSketch.arcs.length);
const step = async (name, f) => f();
test('ch. 2 Practice 1 : congés, oblong, centres cotés', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await page.mouse.move(...await sketchPoint(page, 5, 5)); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  await step('rect centre 46 x 90', async () => {
    await page.locator('[data-tool=crect]').click(); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 10, 20), { steps: 3 });
    await page.keyboard.type('46'); await page.keyboard.press('Tab'); await page.keyboard.type('90'); await page.keyboard.press('Enter');
  });
  await step('congés R8', async () => {
    for (const [x, y] of [[23, 45], [-23, 45], [-23, -45], [23, -45]]) {
      await page.getByRole('button', { name: 'Congé' }).click(); await humanSketch(page, x, y);
      await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('8'); await page.keyboard.press('Enter');
    }
    await expect.poll(() => arcs(page)).toBe(4); // les quatre coins, même voisins d'un coin déjà arrondi
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await shot(page, 'c2x1-a');
  });
  await step('oblong 20 x 1.3 à 40', async () => {
    await cmd(page, 'Oblong centre'); await humanSketch(page, 0, 40); await page.mouse.move(...await sketchPoint(page, 6, 40.5), { steps: 3 });
    await page.keyboard.type('18.7'); await page.keyboard.press('Tab'); await page.keyboard.type('1.3'); await page.keyboard.press('Enter');
  });
  await step('rect 15 x 6 à -35, congés R2', async () => {
    await page.locator('[data-tool=crect]').click(); await humanSketch(page, 0, -35); await page.mouse.move(...await sketchPoint(page, 4, -33), { steps: 3 });
    await page.keyboard.type('15'); await page.keyboard.press('Tab'); await page.keyboard.type('6'); await page.keyboard.press('Enter');
    for (const [x, y] of [[7.5, -32], [-7.5, -32], [-7.5, -38], [7.5, -38]]) {
      await page.getByRole('button', { name: 'Congé' }).click(); await humanSketch(page, x, y);
      await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('2'); await page.keyboard.press('Enter');
    }
    await expect.poll(() => arcs(page)).toBe(10);
    await shot(page, 'c2x1-b');
  });
  await step('cotes de position 40 et 35', async () => {
    const pos = await page.evaluate(() => window.camlcadSketch.pts.map((p, i) => [i, +p.x.toFixed(2), +p.y.toFixed(2)]).filter(([, x, y]) => Math.abs(x) < 0.5 && (Math.abs(y - 40) < 1 || Math.abs(y + 35) < 1)));
    for (const [, x, y] of pos) { await page.keyboard.press('d'); await humanSketch(page, 0, 0); await humanSketch(page, x, y); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(y > 0 ? '40' : '35'); await page.keyboard.press('Enter'); }
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await shot(page, 'c2x1-135');
  });
  await step('extrusion : régions', async () => {
    await page.locator('#sketch-extrude').click();
    await expect(page.locator('#dialog')).toContainText('3 contours');
  });
});

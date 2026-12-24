// Une ligne tracée d'un quadrant de cercle à un autre reçoit d'office l'alignement sur chaque
// centre ; rendue ensuite tangente aux deux cercles (rayons différents), ces alignements
// contrediraient la tangence : ils cèdent, l'esquisse reste résoluble (signalé au Practice 9
// du ch. 5).
import { test, expect } from './fixtures.js';
import { open, worldPoint, clickAt, clickSketch, sketchPoint } from './lib.js';
test('accroche de quadrant qui cède devant une tangence', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await clickAt(page, await worldPoint(page, [30, 30, 0]));
  await page.mouse.move(...await sketchPoint(page, 10, 0)); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  for (const [x, d] of [[0, 20], [40, 10]]) { await page.keyboard.press('c'); await clickSketch(page, x, 0); await page.mouse.move(...await sketchPoint(page, x + d / 3, 1), { steps: 2 }); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); }
  await page.keyboard.press('l'); await clickSketch(page, 0, 10); await clickSketch(page, 40, 5); await page.keyboard.press('Escape');
  const align = (cons) => cons.filter((c) => c.auto && (c.refs.includes(2) || c.refs.includes(3))); // bouts de la ligne (points 2 et 3)
  expect(align(await page.evaluate(() => window.camlcadSketch.cons))).toHaveLength(2); // alignés sur les centres
  for (const cx of [0, 40]) {
    await page.keyboard.press('s'); await clickSketch(page, -30, -30); await clickSketch(page, 20, 7.5);
    await page.keyboard.down('Shift'); await clickSketch(page, cx, cx ? -5 : -10); await page.keyboard.up('Shift');
    await page.getByRole('button', { name: 'Tangente' }).first().click();
    await page.waitForTimeout(400);
  }
  await expect(page.locator('#sketch-status')).not.toContainText('⚠');
  await expect.poll(async () => align(await page.evaluate(() => window.camlcadSketch.cons)).length).toBe(0);
  expect((await page.evaluate(() => window.camlcadSketch.cons)).filter((c) => c.kind === 'tangent')).toHaveLength(2);
});

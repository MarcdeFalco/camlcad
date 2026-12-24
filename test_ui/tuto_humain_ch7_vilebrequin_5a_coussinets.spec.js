// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_4c_manetons :
// semelle écartée, deux premiers coussinets.
import { test, expect } from './fixtures.js';
import { partPoint, where, open, shot, step, joint, turn, ok, inter, etape, reprendre } from './lib7.js';
import { joints, at } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (5a) premiers coussinets', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_4'); const pivot = 'Pivot (rotation)', fix = 'Encastrement';
  await step('semelle libre écartée à la souris : elle cachait les paliers', async () => {
    await turn(page, 'Droite'); await page.keyboard.press('f'); await page.waitForTimeout(500);
    const a = await partPoint(page, 'semelle', [132, 0, -30]), b = await partPoint(page, 'semelle', [132, 80, -30]);
    await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 15 }); await page.mouse.up(); await page.waitForTimeout(1500); await shot(page, 'ch7-e2-ecarte');
    expect((await where(page, 'semelle'))[1]).toBeGreaterThan(60);
  });
  await step('cinq coussinets, les deux premiers dans leurs paliers', async () => {
    for (let k = 2; k <= 5; k++) { await page.locator('#tree .row', { hasText: /coussinet/ }).first().click(); await page.getByRole('button', { name: 'Copier' }).click(); await ok(page); await expect(page.locator('#tree')).toContainText(`coussinet ${k}`); await page.waitForTimeout(1200); }
    for (let k = 1; k <= 2; k++) {
      const name = k === 1 ? 'coussinet' : `coussinet ${k}`;
      await joint(page, fix, { part: 'bâti', at: [32 * (k - 1) - 4, 5, 8.08], view: 'Dessous' }, { part: name, at: [6.65, 6.65, 0], view: 'Dessous' }, { flip: true, look: `ch7-e2-c${k}` }); await joints(page, 12 + k);
      await at(page, name, [32 * (k - 1) - 4, 0, 0]);
    }
  });
  await etape(page, 'ch7_vilebrequin_5a');
});

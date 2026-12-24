// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_3_equipage :
// bielle, axe et piston liés puis copiés trois fois.
import { test, expect } from './fixtures.js';
import { where, open, shot, step, joint, turn, ok, inter, etape, reprendre } from './lib7.js';
import { joints, at } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (4a) équipages mobiles', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_3'); const pivot = 'Pivot (rotation)';
  await step('axe dans la bielle, puis dans le piston', async () => {
    await joint(page, pivot, { part: 'bielle', at: [0, 44, 7], view: 'Dessus' }, { part: 'axe', at: [0, 2.3, 17], view: 'Dessus' }, { offset: 5, flip: true, look: 'ch7-e2-l1' }); await joints(page, 1);
    await joint(page, 'Encastrement', { part: 'piston', at: [9, 0, -4], view: 'Droite' }, { part: 'axe', at: [0, 2.3, 0], view: 'Dessous' }, { offset: -0.5, flip: true, angle: 180, look: 'ch7-e2-l2' }); await joints(page, 2); await at(page, 'piston', [229, 40, 3.5]); await at(page, 'piston', [229, 52, 3.5], [0, 0, 12]); await expect.poll(() => inter(page)).toEqual([]); await turn(page, 'iso'); await shot(page, 'ch7-e2-equipage');
  });
  await step('trois copies', async () => {
    const row = (n) => page.locator('#tree .row', { hasText: new RegExp(`${n}`) }).first();
    for (let k = 2; k <= 4; k++) {
      await row('bielle').click(); for (const n of ['piston', 'axe']) await row(n).click({ modifiers: ['ControlOrMeta'] });
      await page.getByRole('button', { name: 'Copier' }).click(); await ok(page); await joints(page, 2 * k); await page.waitForTimeout(1200);
    }
    await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(400); await shot(page, 'ch7-e2-copies');
  });
  await etape(page, 'ch7_vilebrequin_4a');
});

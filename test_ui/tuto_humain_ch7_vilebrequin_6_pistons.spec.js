// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_5_montage :
// pistons guidés dans les alésages (quatre boucles fermées), semelle sous le bâti.
import { test, expect } from './fixtures.js';
import { open, shot, step, joint, turn, inter, sel, etape, reprendre } from './lib7.js';
import { joints, at } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (6) pistons et semelle', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_5');
  await step('pistons déjà en place : la liaison reprend leur position', async () => {
    for (let k = 1; k <= 4; k++) {
      const name = k === 1 ? 'piston' : `piston ${k}`, low = k === 2 || k === 3;
      await joint(page, 'Glissière (translation)', { part: 'bâti', at: [32 * k - 16 + 9.4, -9.4, 63], view: 'Dessus' }, { part: name, at: [9.19, -9.19, 12], view: 'Dessus' }, { look: `ch7-e2-p${k}`, limits: low ? [-1, 21] : [-21, 1] }); await joints(page, 18 + k);
      await expect(page.locator('#status')).toContainText('20 pièces', { timeout: 60000 }); await at(page, name, [32 * k - 16, 0, low ? 30 : 50]);
    }
  });
  await step('semelle', async () => {
    await joint(page, 'Encastrement', { part: 'bâti', at: [-4, -17, 0], view: 'Dessous' }, { part: 'semelle', at: [-4, -17, 0], view: 'Dessus' }, { look: 'ch7-e2-l-semelle' }); await joints(page, 23);
    await at(page, 'semelle', [0, 0, 0]); await expect.poll(() => inter(page)).toEqual([]);
  });
  await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(500); await shot(page, 'ch7-e2-assemble'); await etape(page, 'ch7_vilebrequin_6');
});

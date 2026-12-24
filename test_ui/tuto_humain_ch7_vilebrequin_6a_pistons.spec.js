// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_5b_arbre :
// deux premiers pistons guidés dans les alésages (boucles fermées).
import { test, expect } from './fixtures.js';
import { open, shot, step, joint, turn, inter, sel, etape, reprendre } from './lib7.js';
import { joints, at } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (6a) deux premiers pistons', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_5');
  await step('pistons déjà en place : la liaison reprend leur position', async () => {
    for (let k = 1; k <= 2; k++) {
      const name = k === 1 ? 'piston' : `piston ${k}`, low = k === 2 || k === 3;
      await joint(page, 'Glissière (translation)', { part: 'bâti', at: [32 * k - 16 + 9.4, -9.4, 63], view: 'Dessus' }, { part: name, at: [8.9, -8.9, 12], view: 'Dessus' }, { look: `ch7-e2-p${k}`, limits: low ? [-1, 21] : [-21, 1] }); await joints(page, 18 + k);
      await expect(page.locator('#status')).toContainText('20 pièces', { timeout: 60000 }); await at(page, name, [32 * k - 16, 0, low ? 30 : 50]);
    }
  });
  await etape(page, 'ch7_vilebrequin_6a');
});

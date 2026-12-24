// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_4b_manetons :
// les deux dernières bielles sur leurs manetons.
import { test, expect } from './fixtures.js';
import { where, open, shot, step, joint, turn, ok, inter, etape, reprendre } from './lib7.js';
import { joints, at } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (4c) deux dernières bielles', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_4b'); const pivot = 'Pivot (rotation)';
  await step('bielles 3 et 4 sur leurs manetons', async () => {
    const pins = [['bielle', 16, 10.5], ['bielle 2', -16, 42.5], ['bielle 3', -16, 74.5], ['bielle 4', 16, 106.5]];
    for (const [i, [name, y, z]] of pins.entries()) if (i >= 2 && i < 4) {
      await joint(page, pivot, { part: 'vilebrequin', at: [0, y, z + 0.4], view: y < 0 ? 'Avant' : 'Arrière' }, { part: name, at: [0, -6.6, 0], view: 'Dessous' }, { offset: 2, look: `ch7-e2-m${i + 1}` }); await joints(page, 9 + i);
      await at(page, name, [159, y < 0 ? -10 : 10, z + 2]); // au milieu du maneton
    }
  });
  await expect.poll(() => inter(page)).toEqual([]); await turn(page, 'iso'); await shot(page, 'ch7-e2-equipages');
  await etape(page, 'ch7_vilebrequin_4');
});

// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_4a_equipages :
// les deux premières bielles sur leurs manetons.
import { test, expect } from './fixtures.js';
import { where, open, shot, step, joint, turn, ok, inter, etape, reprendre } from './lib7.js';
import { joints, at } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (4b) deux premières bielles', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_4a'); const pivot = 'Pivot (rotation)';
  await step('bielles 1 et 2 sur leurs manetons', async () => {
    const pins = [['bielle', 16, 10.5], ['bielle 2', -16, 42.5], ['bielle 3', -16, 74.5], ['bielle 4', 16, 106.5]];
    for (const [i, [name, y, z]] of pins.entries()) if (i >= 0 && i < 2) {
      await joint(page, pivot, { part: 'vilebrequin', at: [0, y, z + 0.4], view: y < 0 ? 'Avant' : 'Arrière' }, { part: name, at: [0, -6.6, 0], view: 'Dessous' }, { offset: 2, look: `ch7-e2-m${i + 1}` }); await joints(page, 9 + i);
      await at(page, name, [159, y < 0 ? -10 : 10, z + 2]); // au milieu du maneton
    }
  });
  await etape(page, 'ch7_vilebrequin_4b');
});

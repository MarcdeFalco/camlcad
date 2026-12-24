// Black Book ch. 7, Practical 2 (répartiteur de freinage), suite de tuto_humain_ch7_f1_3a_barre :
// liaisons du vérin et du coude.
import { test, expect } from './fixtures.js';
import { open, shot, code, view, partPoint, where, inter, step, joint, turn, etape, reprendre } from './lib7.js';

test('ch. 7 Practical 2 : répartiteur de freinage (3b) liaisons du vérin et du coude', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_f1_3a');
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`);
  await step('pivot : chape du vérin sur la rotule', async () => {
    await joint(page, 'Pivot (rotation)', { part: 'rotule', at: [4, 0, -5], view: 'Avant' }, { part: 'vérin', at: [7.3, -4, 0], view: 'Avant' }, { look: 'ch7-p2-liaison3', offset: -1, flip: true }); await joints(3); await expect.poll(() => where(page, 'vérin', [0, 0, 32])).toEqual([0, -46, 57]); // chape centrée sur la rotule, raccords vers le haut
  });
  await step('encastrement : coude dans son raccord', async () => {
    await joint(page, 'Encastrement', { part: 'vérin', at: [92.2, 0, 32], view: 'Dessus' }, { part: 'coude', at: [3.5, 0, -8], view: 'Dessous' }, { look: 'ch7-p2-liaison4', offset: -8 }); await joints(4); await expect.poll(() => where(page, 'coude')).toEqual([88, -46, 57]);
  });
  await etape(page, 'ch7_f1_3');
});

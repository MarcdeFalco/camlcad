// Black Book ch. 7, Practical 2 (répartiteur de freinage), suite de tuto_humain_ch7_f1_2_verin : liaisons cliquées dans la vue.
import { test, expect } from './fixtures.js';
import { open, shot, code, view, partPoint, where, inter, step, joint, turn, etape, reprendre } from './lib7.js';

test('ch. 7 Practical 2 : répartiteur de freinage (3) liaisons', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_f1_2');
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`);
  await step('rotule tirée à la souris hors de l’alésage du support', async () => {
    await turn(page, 'Dessus'); const a = await partPoint(page, 'rotule', [4, 0, 5]), b = await partPoint(page, 'rotule', [4, -70, 5]);
    await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 12 }); await page.mouse.up();
    await expect.poll(async () => (await where(page, 'rotule'))[1]).toBeLessThan(-60); await expect.poll(() => code(page)).toMatch(/Part\.make ~at:\(Geom\.Frame\.at [^)]*\(-[67]\d[^)]*\) 0\.\)[^\n]*"rotule"/);
    await shot(page, 'ch7-p2-tiree');
  });
  await step('pivot : barre entre les deux faces du support', async () => {
    await joint(page, 'Pivot (rotation)', { part: 'support', at: Object.assign([8.5, -27, 25], { view: 'Avant' }), between: Object.assign([8.5, 27, 25], { view: 'Arrière' }) },
      { part: 'barre', at: Object.assign([1, 0, 54], { view: 'Dessus' }), between: Object.assign([1, 0, -54], { view: 'Dessous' }) }, { look: 'ch7-p2-liaison1' });
    await joints(1);
    await expect.poll(() => where(page, 'barre')).toEqual([0, 0, 25]); await expect.poll(() => inter(page)).toEqual([]); // le filet M14 tient dans son taraudage
  });
  await step('encastrement : rotule contre l’épaulement', async () => {
    await joint(page, 'Encastrement', { part: 'barre', at: [4, 0, -41], view: 'Avant' }, { part: 'rotule', at: [4, 0, 5], view: 'Dessus' }, { look: 'ch7-p2-liaison2' }); await joints(2);
    await expect.poll(() => where(page, 'rotule')).toEqual([0, -46, 25]);
  });
  await step('pivot : chape du vérin sur la rotule', async () => {
    await joint(page, 'Pivot (rotation)', { part: 'rotule', at: [4, 0, -5], view: 'Avant' }, { part: 'vérin', at: [7.3, -4, 0], view: 'Avant' }, { look: 'ch7-p2-liaison3', offset: -1, flip: true }); await joints(3); await expect.poll(() => where(page, 'vérin', [0, 0, 32])).toEqual([0, -46, 57]); // chape centrée sur la rotule, raccords vers le haut
  });
  await step('encastrement : coude dans son raccord', async () => {
    await joint(page, 'Encastrement', { part: 'vérin', at: [92.2, 0, 32], view: 'Dessus' }, { part: 'coude', at: [3.5, 0, -8], view: 'Dessous' }, { look: 'ch7-p2-liaison4', offset: -8 }); await joints(4); await expect.poll(() => where(page, 'coude')).toEqual([88, -46, 57]);
  });
  await etape(page, 'ch7_f1_3');
});

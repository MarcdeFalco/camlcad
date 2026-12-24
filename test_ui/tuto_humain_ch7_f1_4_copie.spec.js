// Black Book ch. 7, Practical 2 (répartiteur de freinage), suite de tuto_humain_ch7_f1_3_liaisons : copie du second côté, vis et liens.
import { test, expect } from './fixtures.js';
import { open, shot, view, where, inter, step, ok, joint, turn, etape, reprendre } from './lib7.js';

test('ch. 7 Practical 2 : répartiteur de freinage (4) second côté, vis et mouvement', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_f1_3');
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`);
  await step('glissière : tige dans le vérin', async () => {
    await joint(page, 'Glissière (translation)', { part: 'vérin', at: [113, 5.3, 0], view: 'Droite' }, { part: 'tige', at: [5, 0, 0], view: 'Dessous' }, { look: 'ch7-p2-liaison5', limits: [-85, -15], init: -60 }); await joints(5); await expect.poll(() => where(page, 'tige')).toEqual([53, -46, 25]); await expect.poll(() => inter(page)).toEqual([]); // 60 mm dans l'alésage, vers l'avant
    await turn(page, 'iso'); await shot(page, 'ch7-p2-un-cote');
  });
  await step('copie de l’autre vérin et pivot de sa rotule', async () => {
    const row = (n) => page.locator('#tree .row', { hasText: new RegExp(`${n}`) }).first();
    await row('rotule').click(); for (const n of ['vérin', 'coude', 'tige']) await row(n).click({ modifiers: ['ControlOrMeta'] });
    await page.getByRole('button', { name: 'Copier' }).click(); await ok(page); await joints(8); await expect(page.locator('#tree')).toContainText('Composants (10)'); await page.waitForTimeout(1500); await shot(page, 'ch7-p2-copie');
    await joint(page, 'Pivot (rotation)', { part: 'barre', at: [4, 0, 41], view: 'Arrière' }, { part: 'rotule 2', at: [4, 0, -5], view: 'Avant' }, { look: 'ch7-p2-liaison6', limits: [-540, 540] }); await joints(9);
    await expect.poll(() => where(page, 'rotule 2')).toEqual([0, 46, 25]); await expect.poll(() => where(page, 'vérin 2', [0, 0, 32])).toEqual([0, 46, 57]); await expect.poll(() => inter(page)).toEqual([]); await turn(page, 'iso'); await shot(page, 'ch7-p2-deux-cotes');
  });
  await etape(page, 'ch7_f1_4');
});

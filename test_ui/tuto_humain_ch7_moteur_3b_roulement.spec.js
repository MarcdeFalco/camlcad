// Black Book ch. 7, Practice 1 (moteur), suite de tuto_humain_ch7_moteur_3a_arbre :
// liaisons du roulement, du chapeau et du pignon.
import { test, expect } from './fixtures.js';
import { open, shot, where, step, joint, turn, etape, reprendre } from './lib7.js';

test('ch. 7 Practice 1 : moteur et renvoi d’angle (3b) liaisons du roulement et du pignon', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_moteur_3a');
  const R = Math.SQRT1_2, rim = (part, r, z, view, k = 1) => ({ part, at: [k * r * R, -r * R, z], view }), at = (n, z, p) => expect.poll(() => where(page, n, p)).toEqual(z);
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`), fix = 'Encastrement';
  await step('roulement, chapeau, pignon', async () => {
    await joint(page, fix, rim('étrier', 14.6, 3, 'Dessus'), rim('bague ext', 16.8, 0, 'Dessous')); await joints(4); await at('bague ext', [0, 0, 82]);
    await joint(page, fix, rim('arbre', 9, 21, 'Dessus'), rim('bague int', 12, 0, 'Dessous')); await joints(5); await at('bague int', [0, 0, 82]);
    await joint(page, fix, rim('étrier', 17, 11, 'Dessus'), rim('chapeau', 20, 0, 'Dessous')); await joints(6); await at('chapeau', [0, 0, 90]);
    await joint(page, fix, rim('arbre', 7, 39, 'Dessus'), rim('pignon', 7, 0, 'Dessous')); await joints(7); await at('pignon', [0, 0, 120], [0, 0, 20]);
    await turn(page, 'iso'); await shot(page, 'ch7-e1-moteur-monte');
  });
  await etape(page, 'ch7_moteur_3b');
});

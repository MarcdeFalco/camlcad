// Black Book ch. 7, Practice 1 (moteur), suite de tuto_humain_ch7_moteur_2_pieces :
// liaisons cliquées dans la vue, manchon, arbre et étrier.
import { test, expect } from './fixtures.js';
import { open, shot, where, step, joint, turn, etape, reprendre } from './lib7.js';

test('ch. 7 Practice 1 : moteur et renvoi d’angle (3a) liaisons de l’arbre', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_moteur_2');
  const R = Math.SQRT1_2, rim = (part, r, z, view, k = 1) => ({ part, at: [k * r * R, -r * R, z], view }), at = (n, z, p) => expect.poll(() => where(page, n, p)).toEqual(z);
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`), fix = 'Encastrement';
  await step('manchon en pivot sur le moteur, arbre dans le manchon, étrier au-dessus', async () => {
    await joint(page, 'Pivot (rotation)', rim('moteur', 14, 42, 'Dessus'), rim('manchon', 5.5, 0, 'Dessous'), { offset: 2, look: 'ch7-e1-liaison1' }); await joints(1); await at('manchon', [0, 0, 44]);
    await joint(page, fix, rim('manchon', 12.5, 31, 'Dessus'), rim('arbre', 14, 14, 'Dessous')); await joints(2); await at('arbre', [0, 0, 61]);
    await joint(page, fix, rim('moteur', 14, 42, 'iso'), rim('étrier', 13, 0, 'Dessous'), { offset: 37 }); await joints(3); await at('étrier', [0, 0, 79]);
  });
  await etape(page, 'ch7_moteur_3a');
});

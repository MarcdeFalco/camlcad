// Black Book ch. 7, Practice 1 (moteur), suite de tuto_humain_ch7_moteur_2_pieces : liaisons cliquées dans la vue.
import { test, expect } from './fixtures.js';
import { open, shot, where, step, joint, turn, etape, reprendre } from './lib7.js';

test('ch. 7 Practice 1 : moteur et renvoi d’angle (3) liaisons', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_moteur_2');
  const R = Math.SQRT1_2, rim = (part, r, z, view, k = 1) => ({ part, at: [k * r * R, -r * R, z], view }), at = (n, z, p) => expect.poll(() => where(page, n, p)).toEqual(z);
  const joints = (n) => expect(page.locator('#tree')).toContainText(`Liaisons (${n})`), fix = 'Encastrement';
  await step('manchon en pivot sur le moteur, arbre dans le manchon, étrier au-dessus', async () => {
    await joint(page, 'Pivot (rotation)', rim('moteur', 14, 42, 'Dessus'), rim('manchon', 5.5, 0, 'Dessous'), { offset: 2, look: 'ch7-e1-liaison1' }); await joints(1); await at('manchon', [0, 0, 44]);
    await joint(page, fix, rim('manchon', 12.5, 31, 'Dessus'), rim('arbre', 14, 14, 'Dessous')); await joints(2); await at('arbre', [0, 0, 61]);
    await joint(page, fix, rim('moteur', 14, 42, 'iso'), rim('étrier', 13, 0, 'Dessous'), { offset: 37 }); await joints(3); await at('étrier', [0, 0, 79]);
  });
  await step('roulement, chapeau, pignon', async () => {
    await joint(page, fix, rim('étrier', 14.6, 3, 'Dessus'), rim('bague ext', 16.8, 0, 'Dessous')); await joints(4); await at('bague ext', [0, 0, 82]);
    await joint(page, fix, rim('arbre', 9, 21, 'Dessus'), rim('bague int', 12, 0, 'Dessous')); await joints(5); await at('bague int', [0, 0, 82]);
    await joint(page, fix, rim('étrier', 17, 11, 'Dessus'), rim('chapeau', 20, 0, 'Dessous')); await joints(6); await at('chapeau', [0, 0, 90]);
    await joint(page, fix, rim('arbre', 7, 39, 'Dessus'), rim('pignon', 7, 0, 'Dessous')); await joints(7); await at('pignon', [0, 0, 120], [0, 0, 20]);
    await turn(page, 'iso'); await shot(page, 'ch7-e1-moteur-monte');
  });
  await step('palier, axe, roue conique et galet d’un côté', async () => {
    await joint(page, fix, { part: 'étrier', at: [8 * R, -29, 41 + 8 * R], view: 'Avant' }, rim('palier', 10, 7, 'Dessous')); await joints(8); await at('palier', [0, -31, 120], [0, 0, 9]);
    await joint(page, 'Pivot (rotation)', rim('palier', 3.75, 9, 'Avant'), rim('axe', 3.5, 25, 'Dessus'), { look: 'ch7-e1-axe', flip: true }); await joints(9); await at('axe', [0, -31, 120], [0, 0, 25]);
    await joint(page, fix, rim('axe', 1.5, 25, 'Avant'), rim('roue', 7, 0, 'Dessous'), { offset: -18, angle: 11.25, flip: true, look: 'ch7-e1-roue' }); await joints(10); await at('roue', [0, 0, 120], [0, 0, 13]);
    await joint(page, fix, rim('axe', 1.5, 25, 'Avant'), rim('galet', 13, 7, 'Dessus'), { offset: -11, flip: true }); await joints(11); await at('galet', [0, -20, 120], [0, 0, 7]);
    await turn(page, 'iso'); await shot(page, 'ch7-e1-un-cote');
  });
  await etape(page, 'ch7_moteur_3');
});

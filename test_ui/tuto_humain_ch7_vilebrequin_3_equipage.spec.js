// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_2_arbre :
// coussinet fendu, bielle, piston (gorges, dessus creusé, jupe échancrée) et axe creux.
import { test, expect } from './fixtures.js';
import { open, shot, box, step, sketchOn, contour, circle, extrude, feats, component, finishComponent, turn, drill, ok, etape, reprendre } from './lib7.js';
import { prim, pattern } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (3) coussinet, bielle, piston, axe', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_2'); const near = (b) => expect.poll(() => box(page)).toEqual(b.map((v) => expect.closeTo(v, 1)));
  const done = async (name) => { await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(400); await shot(page, `ch7-e2-${name}`); await finishComponent(page); };
  await step('coussinet : deux demi-coquilles', async () => {
    await component(page, 'coussinet'); await prim(page, 'Cylindre', { Rayon: 9.4, Hauteur: 8 }); await prim(page, 'Cylindre', { Rayon: 7.25, Hauteur: 10 }, [0, 0, -1], 'Couper');
    await prim(page, 'Boîte', { Longueur: 20, Largeur: 0.4, Hauteur: 10 }, [-10, -0.2, -1], 'Couper'); await near([-9.4, -9.4, 0, 9.4, 9.4, 8]); await done('coussinet');
  });
  await step('bielle : tête à oreilles, corps, pied', async () => {
    await component(page, 'bielle'); await sketchOn(page, 'Plan XY', [-16, -14, 16, 50]);
    await contour(page, [[-4, 40], [-6, 5], [-13, 5], [-13, -5], [13, -5], [13, 5], [6, 5], [4, 40], [-4, 40]]); await extrude(page, 7);
    await prim(page, 'Cylindre', { Rayon: 10, Hauteur: 7 }, [0, 0, 0], 'Joindre'); await prim(page, 'Cylindre', { Rayon: 6, Hauteur: 7 }, [0, 40, 0], 'Joindre');
    await prim(page, 'Cylindre', { Rayon: 6.25, Hauteur: 9 }, [0, 0, -1], 'Couper'); await prim(page, 'Cylindre', { Rayon: 3.25, Hauteur: 9 }, [0, 40, -1], 'Couper');
    await prim(page, 'Cylindre', { Rayon: 1.1, Hauteur: 12, Axe: 'Y' }, [10, -6, 3.5], 'Couper'); await prim(page, 'Cylindre', { Rayon: 1.1, Hauteur: 12, Axe: 'Y' }, [-10, -6, 3.5], 'Couper');
    await prim(page, 'Boîte', { Longueur: 28, Largeur: 0.4, Hauteur: 9 }, [-14, -0.2, -1], 'Couper'); await near([-13, -10, 0, 13, 46, 7]); await done('bielle');
  });
  await step('piston : profil tourné, dessus creusé, logement de bielle, jupe échancrée', async () => {
    await component(page, 'piston'); await sketchOn(page, 'Plan XZ', [-3, -10, 16, 14]);
    await contour(page, [[0, -8], [13, -8], [13, 3], [12, 3], [12, 4], [13, 4], [13, 6], [12, 6], [12, 7], [13, 7], [13, 9], [12, 9], [12, 10], [13, 10], [13, 12], [0, 12], [0, -8]]);
    await page.locator('#sketch-revolve').click(); await expect(page.locator('#dialog')).toContainText('RÉVOLUTION'); await ok(page); await feats(page, 1);
    await prim(page, 'Sphère', { Rayon: 30 }, [0, 0, 40], 'Couper'); await prim(page, 'Boîte', { Longueur: 8, Largeur: 20, Hauteur: 16 }, [-4, -10, -9], 'Couper');
    await prim(page, 'Boîte', { Longueur: 6, Largeur: 28, Hauteur: 11 }, [9, -14, -9], 'Couper'); await prim(page, 'Boîte', { Longueur: 6, Largeur: 28, Hauteur: 11 }, [-15, -14, -9], 'Couper');
    await prim(page, 'Cylindre', { Rayon: 3.1, Hauteur: 30, Axe: 'X' }, [-15, 0, 0], 'Couper'); await near([-13, -13, -8, 13, 13, 12]); await done('piston');
  });
  await step('axe creux', async () => {
    await component(page, 'axe'); await prim(page, 'Cylindre', { Rayon: 3, Hauteur: 17 }); await prim(page, 'Cylindre', { Rayon: 1.5, Hauteur: 19 }, [0, 0, -1], 'Couper'); await done('axe');
  });
  await etape(page, 'ch7_vilebrequin_3');
});

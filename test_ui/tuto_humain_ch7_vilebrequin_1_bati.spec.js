// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres) comme un utilisateur, depuis un document
// vide. Cotes inventées (les pièces du livre viennent d'un fichier fourni ; allure relevée sur les
// figures 108 et 109) : entraxe des cylindres 32, course 20, bielles de 40, pistons de 26, tourillons
// de 14, manetons de 12, vilebrequin plan (0, 180, 180, 0°). Ajouts pour l'impression 3D : un bâti
// en deux moitiés qui porte les paliers et guide les pistons, coussinets et têtes de bielle fendus
// pour le montage. Jeux : 0,25 mm au rayon en rotation, 0,3 mm autour des pistons.
import { test, expect } from './fixtures.js';
import { open, shot, box, step, feats, component, finishComponent, turn, etape } from './lib7.js';
import { prim, pattern } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (1) bâti et semelle', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); const near = (b) => expect.poll(() => box(page)).toEqual(b.map((v) => expect.closeTo(v, 1)));
  await step('bâti : table à quatre alésages, cinq demi-paliers', async () => {
    await prim(page, 'Boîte', { Longueur: 136, Largeur: 34, Hauteur: 33 }, [-4, -17, 30]); await feats(page, 1);
    await prim(page, 'Cylindre', { Rayon: 13.3, Hauteur: 37 }, [16, 0, 28], 'Couper'); await pattern(page, 'cylindre', [['X', 4, 32]], 'Couper');
    await prim(page, 'Boîte', { Longueur: 8, Largeur: 34, Hauteur: 31 }, [-4, -17, 0], 'Joindre'); await pattern(page, 'boite', [['X', 5, 32]], 'Joindre');
    await prim(page, 'Cylindre', { Rayon: 9.5, Hauteur: 150, Axe: 'X' }, [-11, 0, 0], 'Couper');
    await near([-4, -17, 0, 132, 17, 63]); await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(500); await shot(page, 'ch7-e2-bati');
  });
  await step('semelle : les cinq autres demi-paliers', async () => {
    await component(page, 'semelle', 'bâti');
    await prim(page, 'Boîte', { Longueur: 136, Largeur: 34, Hauteur: 6 }, [-4, -17, -33]);
    await prim(page, 'Boîte', { Longueur: 8, Largeur: 34, Hauteur: 28 }, [-4, -17, -28], 'Joindre'); await pattern(page, 'boite', [['X', 5, 32]], 'Joindre');
    await prim(page, 'Cylindre', { Rayon: 9.5, Hauteur: 150, Axe: 'X' }, [-11, 0, 0], 'Couper'); await near([-4, -17, -33, 132, 17, 0]);
    await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(500); await shot(page, 'ch7-e2-semelle'); await finishComponent(page);
  });
  await etape(page, 'ch7_vilebrequin_1');
});

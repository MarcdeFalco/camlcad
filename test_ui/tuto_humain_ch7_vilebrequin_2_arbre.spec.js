// Black Book ch. 7, Practice 2 (vilebrequin quatre cylindres), suite de tuto_humain_ch7_vilebrequin_1_bati :
// l'arbre (axe z de la pièce) : tourillons, manetons, flasques à contrepoids, plateau à huit trous.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, box, sel, ok, step, feats, sketchOn, circle, contour, extrude, offsetPlane, component, finishComponent, turn, etape, reprendre } from './lib7.js';
import { prim, pattern, volume } from './vilebrequin7.js';

test('ch. 7 Practice 2 : vilebrequin (2) arbre', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_vilebrequin_1'); const near = (b) => expect.poll(() => box(page)).toEqual(b.map((v) => expect.closeTo(v, 1)));
  await component(page, 'vilebrequin');
  await step('tourillons et manetons', async () => {
    await prim(page, 'Cylindre', { Rayon: 7, Hauteur: 12 }, [0, 0, -6]); await pattern(page, 'cylindre', [['Z', 5, 32]], 'Joindre');
    await prim(page, 'Cylindre', { Rayon: 6, Hauteur: 12 }, [0, 10, 10], 'Joindre'); await pattern(page, 'cylindre', [['Z', 2, 96]], 'Joindre');
    await prim(page, 'Cylindre', { Rayon: 6, Hauteur: 12 }, [0, -10, 42], 'Joindre'); await pattern(page, 'cylindre', [['Z', 2, 32]], 'Joindre');
  });
  await step('flasques à contrepoids, dans un sens puis dans l’autre', async () => {
    const web = async (z, s) => { // contour : tête autour du maneton, contrepoids élargi en face
      const n = await page.locator('#timeline .feat').count(), p = await offsetPlane(page, 'Plan XY', z); await sketchOn(page, p, [-20, -20, 20, 20]);
      await contour(page, [[-7, 16], [-4, 18], [4, 18], [7, 16], [9, 0], [14, -4], [12, -11], [6, -16], [-6, -16], [-12, -11], [-14, -4], [-9, 0], [-7, 16]].map(([x, y]) => [x, s * y]));
      await extrude(page, 5, { op: 'Joindre', dir: 'Un côté' }); await feats(page, n + 1);
    };
    await web(5.5, 1); await pattern(page, 'extrusion', [['Z', 2, 16], ['Z', 2, 96]], 'Joindre'); await shot(page, 'ch7-e2-flasques');
    await web(37.5, -1); await pattern(page, 'extrusion', [['Z', 4, 16]], 'Joindre');
  });
  await step('plateau à huit trous, bout étagé', async () => {
    await prim(page, 'Cylindre', { Rayon: 7, Hauteur: 4 }, [0, 0, -9], 'Joindre'); await prim(page, 'Cylindre', { Rayon: 17, Hauteur: 5 }, [0, 0, -13], 'Joindre');
    await prim(page, 'Cylindre', { Rayon: 1.6, Hauteur: 7 }, [12, 0, -14], 'Couper');
    await page.locator('#timeline .feat', { hasText: 'cylindre' }).last().click(); await cmd(page, 'Réseau'); await sel(page, 'Type').selectOption({ label: 'Circulaire' }); await sel(page, 'Nombre').fill('8'); await sel(page, 'Opération').selectOption({ label: 'Couper' }); await ok(page); await expect(page.locator('#dialog')).toBeHidden(); await page.waitForTimeout(500);
    await prim(page, 'Cylindre', { Rayon: 5, Hauteur: 20 }, [0, 0, 128], 'Joindre'); await prim(page, 'Cylindre', { Rayon: 4, Hauteur: 28 }, [0, 0, 128], 'Joindre');
    await near([-17, -18, -13, 17, 18, 156]); expect(Math.abs((await volume(page)) - 45073)).toBeLessThan(150); // calculé à la main await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(500); await shot(page, 'ch7-e2-vilebrequin');
  });
  await finishComponent(page); await etape(page, 'ch7_vilebrequin_2');
});

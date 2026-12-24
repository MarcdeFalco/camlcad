// Black Book ch. 7, Practice 1 (moteur), suite de tuto_humain_ch7_moteur_1_corps : roulement, engrenages, axes et galets.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, where, sel, step, ok, feats, cylinder, component, finishComponent, turn, etape, reprendre } from './lib7.js';

test('ch. 7 Practice 1 : moteur et renvoi d’angle (2) roulement et engrenages', async ({ page }) => {
  test.setTimeout(600000);
  await open(page); await reprendre(page, 'ch7_moteur_1');
  const cut = 'Couper', gear = async (o) => { await cmd(page, 'Engrenage'); await sel(page, 'Type').selectOption({ label: 'Conique (axes à 90°)' }); for (const [k, v] of Object.entries(o)) await sel(page, k).fill(String(v)); await ok(page); };
  const R = Math.SQRT1_2, rim = (part, r, z, view, k = 1) => ({ part, at: [k * r * R, -r * R, z], view }), at = (n, z, p) => expect.poll(() => where(page, n, p)).toEqual(z);
  await step('roulement (deux bagues) et chapeau', async () => {
    await component(page, 'bague ext'); await cylinder(page, 16.8, 8); await cylinder(page, 12.3, 10, [0, 0, -1], cut); await feats(page, 2); await finishComponent(page);
    await component(page, 'bague int'); await cylinder(page, 12, 8); await cylinder(page, 7.2, 10, [0, 0, -1], cut); await feats(page, 2); await finishComponent(page);
    await component(page, 'chapeau'); await cylinder(page, 20, 12); await cylinder(page, 18, 11, [0, 0, -1], cut); await cylinder(page, 8, 14, [0, 0, -1], cut); await feats(page, 3); await finishComponent(page);
  });
  await step('pignon, roue conique, palier, axe, galet', async () => {
    await component(page, 'pignon'); await gear({ Module: 1.25, 'Nombre de dents': 16, 'Dents de l’autre': 16, Largeur: 5, Alésage: 8.4, Jeu: 0.45, 'Diamètre du moyeu': 14, Montage: 20 }); await feats(page, 1); await finishComponent(page);
    await component(page, 'palier'); await cylinder(page, 7.8, 8); await cylinder(page, 10, 2, [0, 0, 7]); await cylinder(page, 3.75, 11, [0, 0, -1], cut); await feats(page, 3); await finishComponent(page);
    await component(page, 'axe'); await cylinder(page, 3.5, 25); await finishComponent(page);
    await component(page, 'roue'); await gear({ Module: 1.25, 'Nombre de dents': 16, 'Dents de l’autre': 16, Largeur: 5, Alésage: 7.2, Jeu: 0.45, 'Diamètre du moyeu': 14, Montage: 13 }); await feats(page, 1); await finishComponent(page);
    await component(page, 'galet'); await cylinder(page, 17, 5); await cylinder(page, 13, 3, [0, 0, 4]); await cylinder(page, 3.6, 9, [0, 0, -1], cut); await feats(page, 3); await finishComponent(page);
    await turn(page, 'iso'); await page.keyboard.press('f'); await page.waitForTimeout(500); await shot(page, 'ch7-e1-pieces');
  });
  await etape(page, 'ch7_moteur_2');
});

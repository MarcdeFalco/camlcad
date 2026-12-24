// Pièce utile 5 : support de bobine. Cotes fixées d'avance : socle 100 × 70 × 6, deux montants de
// 40 épais comme le socle, au bord des petits côtés, 60 de haut en tout, percés Ø20 à 15 du haut.
// Puis long = 140, haut = 80, ep = 8 : le second montant reste au bord, le perçage traverse les deux.
import { test } from './fixtures.js';
import { cmd } from './lib.js';
import { atelier } from './atelier.js';

const volume = (l, h, e) => l * 70 * e + 2 * e * 40 * (h - e) - 2 * e * Math.PI * 100;
test('support de bobine', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'support');
  await A.params({ long: 100, haut: 60, ep: 6 });
  const box = async (l, w, h, y, n) => {
    await page.getByRole('button', { name: 'Boîte' }).click();
    await A.set('Longueur', l); await A.set('Largeur', w); await A.set('Hauteur', h);
    if (y) await A.row('Position').locator('input').nth(1).fill(y); await A.ok(); await A.feats(n);
  };
  await box('long', '70', 'ep', null, 1); await box('ep', '40', 'haut', '15', 2);
  await page.locator('#timeline .feat').last().click(); await cmd(page, 'Réseau');
  await A.set('Nombre 1', '2'); await A.set('Pas 1', 'long-ep'); await A.shot('reseau'); await A.ok(); await A.feats(3); await A.home();
  await A.shot('montants'); await A.pick('Perçage', [100, 35, 40]); await A.set('Diamètre', '20');
  await A.shot('percage'); await A.ok(); await A.feats(4); await A.shot('perce');
  await A.expects([100, 70, 60], volume(100, 60, 6));
  await A.change({ long: 140, haut: 80, ep: 8 });
  await A.expects([140, 70, 80], volume(140, 80, 8)); await A.home(); await A.shot('change');
});

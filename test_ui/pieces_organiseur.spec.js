// Pièce utile 10 : organiseur de tiroir. Cotes fixées d'avance : 150 × 90 × 50, paroi 2, trois
// cases séparées par des cloisons de même épaisseur. Puis long = 200, haut = 40 et cinq cases :
// le nombre de cloisons et leur pas viennent des paramètres.
import { test } from './fixtures.js';
import { cmd } from './lib.js';
import { atelier } from './atelier.js';

const volume = (l, w, h, p, n) => l * w * h - (l - 2 * p) * (w - 2 * p) * (h - p) + (n - 1) * p * (w - 2 * p) * (h - p);
test('organiseur de tiroir', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'organiseur');
  await A.params({ long: 150, larg: 90, haut: 50, paroi: 2, cases: 3 }, ['cases']);
  await page.getByRole('button', { name: 'Boîte' }).click();
  await A.set('Longueur', 'long'); await A.set('Largeur', 'larg'); await A.set('Hauteur', 'haut'); await A.ok(); await A.feats(1); await A.home();
  await A.pick('Coque', [75, 45, 50]); await A.set('Épaisseur', 'paroi'); await A.ok(); await A.feats(2);
  await page.getByRole('button', { name: 'Boîte' }).click();
  await A.set('Longueur', 'paroi'); await A.set('Largeur', 'larg'); await A.set('Hauteur', 'haut');
  await A.row('Position').locator('input').first().fill('(long-paroi)/cases'); await A.shot('cloison'); await A.ok(); await A.feats(3);
  await page.locator('#timeline .feat').last().click(); await cmd(page, 'Réseau');
  await A.set('Nombre 1', 'cases-1'); await A.set('Pas 1', '(long-paroi)/cases'); await A.shot('reseau'); await A.ok(); await A.feats(4);
  await A.shot('fini'); await A.expects([150, 90, 50], volume(150, 90, 50, 2, 3));
  await A.change({ long: 200, haut: 40, cases: 5 });
  await A.expects([200, 90, 40], volume(200, 90, 40, 2, 5)); await A.home(); await A.shot('change');
});

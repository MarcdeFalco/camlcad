// Pièce utile 2 : boîtier de carte électronique. Cotes fixées d'avance : 80 × 50 × 25, paroi 2,
// quatre entretoises M3 hautes de 6 à 7 mm des bords du fond, un trou de câble Ø8 dans la paroi
// avant. Puis long = 100, haut = 30, paroi = 3 : les entretoises restent dans leurs coins.
import { test } from './fixtures.js';
import { atelier } from './atelier.js';

const post = Math.PI * (4.25 ** 2 - 1.25 ** 2) * 6;
const volume = (l, w, h, p) => l * w * h - (l - 2 * p) * (w - 2 * p) * (h - p) + 4 * post - Math.PI * 16 * p;
test('boîtier électronique', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'boitier');
  await A.params({ long: 80, larg: 50, haut: 25, paroi: 2 });
  await page.getByRole('button', { name: 'Boîte' }).click();
  await A.set('Longueur', 'long'); await A.set('Largeur', 'larg'); await A.set('Hauteur', 'haut'); await A.ok(); await A.feats(1); await A.home();
  await A.pick('Coque', [40, 25, 25]); await A.set('Épaisseur', 'paroi'); await A.shot('coque'); await A.ok(); await A.feats(2);
  await A.pick('Bossage', [40, 35, 2]);
  await A.set('Hauteur', 6);
  await page.locator('#place-x').fill('paroi+7'); await page.locator('#place-y').fill('paroi+7'); await A.choose('Répéter', '4 coins');
  await A.shot('entretoises'); await A.ok(); await A.feats(3);
  await A.pick('Perçage', [40, 0, 12]); await A.set('Diamètre', 8); await page.getByLabel('Traversant').or(A.row('Traversant').locator('input')).first().uncheck(); await A.set('Profondeur', 'paroi');
  await A.shot('trou'); await A.ok(); await A.feats(4);
  await A.shot('fini'); await A.expects([80, 50, 25], volume(80, 50, 25, 2));
  await A.change({ long: 100, haut: 30, paroi: 3 });
  await A.expects([100, 50, 30], volume(100, 50, 30, 3)); await A.home(); await A.shot('change');
});

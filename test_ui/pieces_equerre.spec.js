// Pièce utile 1 : équerre renforcée. Cotes fixées d'avance : ailes de 60, épaisseur 5, largeur 40 ;
// nervure triangulaire au milieu (côtés aile / 2, épaisse comme les ailes) ; dans chaque aile, deux
// trous Ø5 à 10 des bords. Puis aile = 80, ep = 6, largeur = 50 : tout suit.
import { test } from './fixtures.js';
import { atelier } from './atelier.js';

const volume = (a, e, l) => (2 * a * e - e * e) * l + (a / 2) ** 2 / 2 * e - 4 * Math.PI * 2.5 ** 2 * e;
test('équerre renforcée', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'equerre');
  await A.params({ aile: 60, ep: 5, largeur: 40 });
  // Profil en L, ligne par ligne, longueurs et angles tapés (l'angle se compte depuis la ligne précédente).
  await A.on('Plan XZ'); await page.keyboard.press('l'); await A.at(0, 0);
  await A.typed([20, 1], 'aile', '0'); await A.typed([61, 3], 'ep', '90'); await A.typed([40, 6], 'aile-ep', '90');
  await A.typed([6, 30], 'aile-ep', '90'); await A.typed([2, 61], 'ep', '90'); await A.at(0, 0); await page.keyboard.press('Escape');
  await A.shot('profil'); await A.constrained();
  await A.extrude('largeur', { dir: 'Symétrique' }); await A.feats(1); await A.home();
  // Nervure : triangle posé à peu près, puis coté.
  await A.on('Plan XZ'); await page.keyboard.press('l');
  for (const [x, y] of [[12, 12], [42, 12], [12, 42], [12, 12]]) await A.at(x, y);
  await page.keyboard.press('Escape');
  await A.dim([[27, 12]], 'aile/2'); await A.dim([[12, 27]], 'aile/2');
  await A.shot('nervure');
  await A.dim([[0, 0], [12, 27]], 'ep'); await A.dim([[0, 0], [27, 12]], 'ep');
  await A.shot('nervure-cotee'); await A.constrained();
  await A.extrude('ep', { dir: 'Symétrique' }); await A.feats(2); await A.home();
  await A.shot('nervuree');
  // Trous : dessus de l'aile couchée, puis face intérieure de l'aile debout.
  let n = 2;
  for (const p of [[50, -10, 5], [50, 10, 5], [5, -10, 50], [5, 10, 50]]) {
    await A.pick('Perçage', p); await A.set('Distance au bord 1', 10); await A.set('Distance au bord 2', 10); await A.set('Diamètre', 5);
    await A.shot(`trou${n - 1}`); await A.ok(); await A.feats(++n);
  }
  await A.shot('finie'); await A.expects([60, 40, 60], volume(60, 5, 40));
  await A.change({ aile: 80, ep: 6, largeur: 50 });
  await A.expects([80, 50, 80], volume(80, 6, 50)); await A.home(); await A.shot('changee');
});

// Pièce utile 4 : bouton moleté. Cotes fixées d'avance : Ø30, haut de 16, douze crans de rayon 2
// centrés sur le bord, trou Ø6 traversant. Puis Ø40, haut de 20, seize crans : leur nombre est
// un paramètre entier, leur place suit le bord.
import { test } from './fixtures.js';
import { cmd } from './lib.js';
import { atelier } from './atelier.js';

// Aire commune à deux disques de rayons R et r, centres distants de d.
const lens = (R, r, d) => {
  const a = Math.acos((d * d + r * r - R * R) / (2 * d * r)), b = Math.acos((d * d + R * R - r * r) / (2 * d * R));
  return r * r * (a - Math.sin(2 * a) / 2) + R * R * (b - Math.sin(2 * b) / 2);
};
// Des crans tombent sur les axes : l'encombrement y est mesuré à leurs bords.
const wide = (d) => d - 8 / d;
const volume = (d, h, n) => h * (Math.PI * ((d / 2) ** 2 - 9) - n * lens(d / 2, 2, d / 2));
test('bouton moleté', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'bouton');
  await A.params({ diam: 30, haut: 16, crans: 12 }, ['crans']);
  await cmd(page, 'Cylindre'); await A.set('Rayon', 'diam/2'); await A.set('Hauteur', 'haut'); await A.ok(); await A.feats(1);
  await cmd(page, 'Cylindre'); await A.set('Rayon', '2'); await A.set('Hauteur', 'haut');
  await A.row('Position').locator('input').first().fill('diam/2'); await A.choose('Opération', 'Couper'); await A.shot('cran'); await A.ok(); await A.feats(2);
  await page.locator('#timeline .feat').last().click(); await cmd(page, 'Réseau');
  await A.choose('Type', 'Circulaire'); await A.set('Nombre', 'crans'); await A.shot('reseau'); await A.ok(); await A.feats(3); await A.home();
  await A.pick('Perçage', [0, 0, 16]); await A.shot('percage'); await A.set('Diamètre', '6'); await A.ok(); await A.feats(4);
  await A.shot('fini'); await A.expects([wide(30), wide(30), 16], volume(30, 16, 12), 0.006);
  await A.change({ diam: 40, haut: 20, crans: 16 });
  await A.expects([wide(40), wide(40), 20], volume(40, 20, 16), 0.006); await A.home(); await A.shot('change');
});

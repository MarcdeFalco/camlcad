// Congé et chanfrein qui suivent les paramètres : l'arête est désignée par ses deux faces
// (Cad.Edge), l'outil s'allonge et se déplace avec la pièce au lieu de rester où on l'a cliqué.
import { test, expect } from './fixtures.js';
import { code, humanClick, cmd, worldPoint } from './lib.js';
import { atelier } from './atelier.js';

// Deux congés de rayon r sur les arêtes du dessus, avant et droite : quarts de rond retirés, coin commun compté une fois.
const volume = (l, w, h, r) => l * w * h - (1 - Math.PI / 4) * r * r * (l + w) + (5 / 3 - Math.PI / 2) * r ** 3;

test('deux congés voisins suivent la longueur, la hauteur et le rayon', async ({ page }) => {
  test.setTimeout(120_000);
  const A = await atelier(page, 'conge-param');
  await A.params({ long: 30, haut: 10, ray: 4 });
  await page.getByRole('button', { name: 'Boîte' }).click();
  await A.set('Longueur', 'long'); await A.set('Largeur', '20'); await A.set('Hauteur', 'haut'); await A.ok(); await A.feats(1); await A.home();
  const fillet = async (p, n) => { await cmd(page, 'Congé'); await humanClick(page, await worldPoint(page, p)); await expect(page.locator('#dialog')).toContainText('90°, vive'); await A.set('Rayon', 'ray'); await A.ok(); await A.feats(n); };
  await fillet([15, 0, 10], 2); await fillet([30, 12, 10], 3);
  await A.expects([30, 20, 10], volume(30, 20, 10, 4)); await A.shot('avant');
  const c = await code(page);
  expect(c.match(/let repere = Edge\.between boite1 "\w+" "\w+" in/g)?.length).toBe(2);
  expect(c).not.toContain('Frame.make');
  await A.change({ long: 45, haut: 16, ray: 6 });
  await A.expects([45, 20, 16], volume(45, 20, 16, 6)); await A.home(); await A.shot('apres');
});

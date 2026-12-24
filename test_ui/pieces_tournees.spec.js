// Pièces utiles 3 et 6, de révolution, dessinées en demi-profil dans le plan de face puis tournées.
// Poulie : Ø40, large de 14, alésage Ø8, gorge en V profonde de 5 entre deux joues de 3 ; puis
// 60, 20, 10. Adaptateur de tuyau : Ø32 vers Ø20, long de 60 en trois tiers (droit, cône, droit),
// paroi 2,5 ; puis Ø40 vers Ø25, long de 75.
import { test, expect } from './fixtures.js';
import { cmd } from './lib.js';
import { atelier } from './atelier.js';

const cone = (r, s, h) => (Math.PI * h * (r * r + r * s + s * s)) / 3;
async function turn(A, page) {
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await cmd(page, 'Révolution');
  await expect(page.locator('#dialog')).toContainText('RÉVOLUTION'); await A.shot('revolution'); await A.ok(); await A.feats(1); await A.home();
}
test('poulie à gorge', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'poulie');
  await A.params({ diam: 40, epais: 14, axe: 8 });
  await A.on('Plan XZ'); await page.keyboard.press('l');
  const P = [[5, 0], [21, 0], [21, 4], [14, 8], [21, 12], [21, 16], [5, 16]];
  for (const p of [...P, P[0]]) await A.at(...p);
  await page.keyboard.press('Escape'); await A.shot('profil');
  await A.dim([[0, 0], 6], 'axe/2'); await A.dim([6], 'epais'); await A.dim([6, 1], '(diam-axe)/2'); await A.dim([1], '3');
  await A.dim([4], '3'); await A.dim([6, 4], '(diam-axe)/2'); await A.dim(['p3', 6], '(diam-axe)/2-5'); await A.dim(['p3', 0], 'epais/2');
  await A.shot('cotes'); await A.constrained(); await turn(A, page);
  const volume = (d, e, a) => Math.PI * e * ((d / 2) ** 2 - (a / 2) ** 2) - (Math.PI * (e - 6) * (d / 2) ** 2 - 2 * cone(d / 2, d / 2 - 5, e / 2 - 3));
  await A.shot('finie'); await A.expects([40, 40, 14], volume(40, 14, 8));
  await A.change({ diam: 60, epais: 20, axe: 10 });
  await A.expects([60, 60, 20], volume(60, 20, 10)); await A.home(); await A.shot('changee');
});

test('adaptateur de tuyau', async ({ page }) => {
  test.setTimeout(240_000);
  const A = await atelier(page, 'adaptateur');
  await A.params({ grand: 32, petit: 20, long: 60, paroi: 2.5 });
  await A.on('Plan XZ'); await page.keyboard.press('l');
  const P = [[13, 0], [17, 0], [17, 19], [11, 41], [11, 58], [7, 58], [7, 41], [13, 19]];
  for (const p of [...P, P[0]]) await A.at(...p);
  await page.keyboard.press('Escape'); await A.shot('profil');
  await A.dim([[0, 0], 7], 'grand/2-paroi'); await A.dim([[0, 0], 4], 'long'); await A.dim([0], 'paroi'); await A.dim([7], 'long/3'); await A.dim([1], 'long/3');
  await A.dim([[0, 0], 5], 'petit/2-paroi'); await A.dim([4], 'paroi'); await A.dim([5], 'long/3'); await A.dim([3], 'long/3');
  await A.shot('cotes'); await A.constrained(); await turn(A, page);
  const volume = (g, p, l, e) => (Math.PI * l / 3) * (g ** 2 - (g - e) ** 2 + p ** 2 - (p - e) ** 2) + cone(g, p, l / 3) - cone(g - e, p - e, l / 3);
  await A.shot('finie'); await A.expects([32, 32, 60], volume(16, 10, 60, 2.5));
  await A.change({ grand: 40, petit: 25, long: 75 });
  await A.expects([40, 40, 75], volume(20, 12.5, 75, 2.5)); await A.home(); await A.shot('changee');
});

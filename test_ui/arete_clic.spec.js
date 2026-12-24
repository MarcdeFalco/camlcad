// Congé et chanfrein d'un clic sur l'arête (test « débutant », décembre 2026) : il fallait deviner
// qu'on clique deux faces, un clic sur l'arête ne donnait rien de visible.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, triangles, cmd, code } from './lib.js';

const boite = async (page) => {
  await open(page, 'nouveau');
  await cmd(page, 'Boîte');
  for (const v of ['30', '20', '10']) { await page.keyboard.type(v); await page.keyboard.press('Tab'); }
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Ajuster');
};

test('congé : un clic sur l’arête, à quelques pixels près', async ({ page }) => {
  await boite(page);
  await cmd(page, 'Congé');
  const [x, y] = await worldPoint(page, [15, 0, 10]);
  await clickAt(page, [x + 3, y - 3]);
  await expect(page.locator('#dialog')).toContainText('30 mm, 90°, vive');
  await page.keyboard.type('4'); await shot(page, 'arete-conge-apercu');
  await page.keyboard.press('Enter');
  await expect.poll(() => triangles(page)).toBeGreaterThan(20);
  expect(await code(page)).toMatch(/let%feat conge2/);
});

test('chanfrein : arête de silhouette cliquée juste à côté de la pièce', async ({ page }) => {
  await boite(page);
  await cmd(page, 'Chanfrein');
  const [x, y] = await worldPoint(page, [15, 20, 10]); // arête du fond : au-dessus, c'est le vide
  await clickAt(page, [x + 1, y - 4]);
  await expect(page.locator('#dialog')).toContainText('30 mm, 90°, vive');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dialog')).toBeHidden();
});

test('coin arrondi : le tour de la face ; bord déjà arrondi : refus expliqué, la commande reste active', async ({ page }) => {
  await boite(page);
  await cmd(page, 'Congé');
  await clickAt(page, await worldPoint(page, [30, 0, 5])); // arête verticale arrondie
  await page.keyboard.type('6'); await page.keyboard.press('Enter');
  await expect.poll(() => triangles(page)).toBeGreaterThan(20);
  await cmd(page, 'Congé');
  const k = 6 * (1 - Math.SQRT1_2);
  await clickAt(page, await worldPoint(page, [30 - k, k, 10]));
  await expect(page.locator('#dialog')).toContainText('tour de la face');
  const n = await triangles(page);
  await page.keyboard.type('2'); await page.keyboard.press('Enter');
  await expect.poll(() => triangles(page)).toBeGreaterThan(n);
  // Le contour du dessus, rentré de 2, est maintenant bordé par l'arrondi : plus de paroi droite.
  await cmd(page, 'Congé');
  await clickAt(page, await worldPoint(page, [24 + 4 * Math.SQRT1_2, 6 - 4 * Math.SQRT1_2, 10]));
  await expect(page.locator('#notice')).toContainText('tours de faces planes seulement');
  await expect(page.locator('#hint')).toContainText('Cliquez une arête');
});

test('perçage : l’aperçu se voit à travers la pièce', async ({ page }) => {
  await boite(page);
  await cmd(page, 'Perçage');
  const p = await worldPoint(page, [8, 6, 10]);
  await page.mouse.move(p[0], p[1]);
  const at = async () => { const b = await page.screenshot({ clip: { x: p[0] - 2, y: p[1] + 8, width: 1, height: 1 } }); return b.toString('base64'); };
  const before = await at();
  await clickAt(page, p);
  await expect(page.locator('#dialog')).toContainText('PERÇAGE');
  await expect.poll(at).not.toBe(before);
  await shot(page, 'percage-apercu');
});

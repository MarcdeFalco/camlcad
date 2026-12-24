// Réordonner l'historique par glisser dans la frise (comme dans un modeleur) : une poche
// glissée avant la seconde boîte ne la creuse plus ; une étape qui dépend d'une autre ne
// passe pas devant elle.
import { test, expect } from './fixtures.js';
import { open, shot, code, triangles, cmd, worldPoint, clickAt } from './lib.js';

const volume = async (page) => {
  await cmd(page, 'Propriétés');
  const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  await page.getByRole('button', { name: 'Fermer' }).click();
  return v;
};
const chip = (page, n) => page.locator('#timeline .feat').filter({ hasText: new RegExp(`^\\W*${n}\\W*$`) });
async function drag(page, from, to) {
  const a = await chip(page, from).boundingBox(), b = await chip(page, to).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(b.x + 6, b.y + b.height / 2, { steps: 10 }); await page.mouse.up();
}

test('réordonner la frise par glisser', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click(); // boite1 20 × 20 × 10
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').first().fill('20');
  await page.getByRole('button', { name: 'OK' }).click(); // boite2 à côté
  await expect.poll(() => triangles(page)).toBeGreaterThan(12);
  await page.getByRole('button', { name: 'Cylindre' }).click({ timeout: 2000 }).catch(() => cmd(page, 'Cylindre'));
  await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').first().fill('20');
  await page.locator('#dialog .drow', { hasText: 'Position' }).locator('input').nth(1).fill('10');
  await page.locator('#dialog .drow', { hasText: 'Opération' }).locator('select').selectOption('cut');
  await page.getByRole('button', { name: 'OK' }).click(); // cylindre3 r 10 creusé au joint des deux boîtes
  await expect(page.locator('#timeline .feat')).toHaveCount(3);
  const v0 = await volume(page); // 8000 − π·100·10
  expect(v0).toBeCloseTo((8000 - Math.PI * 1000) / 1000, 1);
  // La poche glissée avant boite2 : elle ne creuse plus que boite1.
  await drag(page, 'cylindre3', 'boite2');
  await expect(page.locator('#notice')).toContainText('déplacée');
  await expect.poll(async () => [...await page.locator('#timeline .feat .name').allTextContents()]).toEqual(['boite1', 'cylindre3', 'boite2']);
  expect(await volume(page)).toBeCloseTo((8000 - Math.PI * 500) / 1000, 1);
  await shot(page, '201-frise-reordonnee');
  // La base ne se déplace pas.
  await drag(page, 'boite1', 'boite2');
  await expect(page.locator('#notice')).toContainText('base de la pièce');
  // Ctrl+Z : l'ordre d'origine revient.
  await page.locator('#view canvas').first().click({ position: { x: 40, y: 300 } });
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => [...await page.locator('#timeline .feat .name').allTextContents()]).toEqual(['boite1', 'boite2', 'cylindre3']);
});

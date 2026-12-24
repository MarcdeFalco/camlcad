// Black Book, chapitre 4 (Boss) : quatre fûts de vissage dans un bac, au clic humain, depuis un
// document vide. Trous, hauteur et position relus dans le STL ; ils suivent le fond du bac.
import { test, expect } from './fixtures.js';
import { open, shot, humanClick, worldPoint, triangles, waitEval, code, cmd } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();

test('quatre bossages M3 à insert sur une plaque', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill('80'); await field(page, 'Largeur').fill('60'); await field(page, 'Hauteur').fill('3');
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();

  await cmd(page, 'Bossage');
  await humanClick(page, await worldPoint(page, [12, 12, 3]));
  await expect(page.locator('#dialog')).toContainText('BOSSAGE');
  await page.locator('#place-x').fill('10'); await page.locator('#place-y').fill('10');
  await field(page, 'Trou').selectOption('Insert');
  await expect(page.locator('#boss-info')).toHaveText('trou Ø4, fût Ø10');
  await field(page, 'Hauteur').fill('12'); await field(page, 'Profondeur').fill('7'); await field(page, 'Nervures').fill('4');
  await field(page, 'Répéter').selectOption('four');
  await shot(page, 'ch4-bossage-apercu');
  await ok(page);
  await waitEval(page, 12);
  await expect(page.locator('#timeline .feat')).toHaveCount(2);
  await shot(page, 'ch4-bossage');
  const s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.max[2]).toBeCloseTo(15, 4);
  // Dans l'axe de chaque trou : de la matière de z = 0 à z = 15 − 7 ; dans la paroi : jusqu'en haut.
  for (const [x, y] of [[10, 10], [70, 10], [70, 50], [10, 50]]) {
    const up = (dx) => rayHits(s.tris, [x + dx, y + 0.013, -5], [0, 0, 1]).map((t) => Math.round((t - 5) * 100) / 100);
    expect(up(0.017)).toEqual([0, 8]);
    expect(up(3.5)).toEqual([0, 15]);
  }

  // La plaque passe à 6 d'épaisseur : les bossages montent avec elle.
  expect(await code(page)).toContain('place (Face.on boite1 "haut")');
  await page.locator('#timeline .feat').first().dblclick();
  const h = page.locator('#dialog .lit').nth(2).locator('input').first();
  await h.fill('6'); await h.press('Enter');
  await expect.poll(async () => (await exportStl(page)).max[2]).toBeCloseTo(18, 4);
});

test('taille sans insert : refusée avec une explication', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click(); await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await cmd(page, 'Bossage');
  await humanClick(page, await worldPoint(page, [10, 10, 10]));
  await field(page, 'Vis').selectOption('2.5'); await field(page, 'Trou').selectOption('Insert');
  await ok(page);
  await expect(page.locator('#notice')).toContainText('pas d’insert courant');
  await field(page, 'Trou').selectOption('Tap');
  await ok(page);
  await waitEval(page, 12);
  expect((await exportStl(page)).closed).toBe(true);
});

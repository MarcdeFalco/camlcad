// Black Book, chapitre 4 (Snap Fit) : un couvercle à deux crochets et le corps qui les reçoit,
// chacun au clic humain depuis un document vide. Les deux STL exportés sont mis en position
// d'assemblage : les crochets tiennent dans leurs logements avec le jeu demandé.
import { test, expect } from './fixtures.js';
import { open, shot, humanClick, worldPoint, triangles, waitEval, code, cmd } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
async function plaque(page, h, nouveau = false) {
  if (nouveau) { await page.getByRole('button', { name: 'Nouveau' }).click(); await expect(page.locator('#timeline .feat')).toHaveCount(0); } else await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill('40'); await field(page, 'Largeur').fill('30'); await field(page, 'Hauteur').fill(String(h));
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await cmd(page, 'Clip');
  await humanClick(page, await worldPoint(page, [14, 6, h]));
  await expect(page.locator('#dialog')).toContainText('CLIP');
  await page.locator('#place-x').fill('20'); await page.locator('#place-y').fill('6');
  await field(page, 'Répéter').selectOption('y');
}
// Traversées d'une droite parallèle à y, à x et z donnés.
const alongY = (s, x, z) => rayHits(s.tris, [x + 0.013, -10, z + 0.007], [0, 1, 0]).map((t) => Math.round((t - 10) * 100) / 100);

test('crochets et logements qui s’assemblent', async ({ page }) => {
  await plaque(page, 3);
  await expect(page.locator('#snap-info')).toContainText('1.6 %');
  await shot(page, 'ch4-clip-crochet');
  await ok(page);
  await waitEval(page, 12);
  const a = await exportStl(page);
  expect(a.closed).toBe(true);
  expect(a.max[2]).toBeCloseTo(18, 3);
  // Lames de 1,5 centrées en y = 6 et 24 ; dents tournées l'une vers l'autre, d'un millimètre.
  expect(alongY(a, 20, 10)).toEqual([5.25, 6.75, 23.25, 24.75]);
  const dents = alongY(a, 20, 3 + 13); // méplat de la dent (0,5 mm)
  expect(dents).toEqual([5.25, 7.75, 22.25, 24.75]);

  await plaque(page, 20, true);
  await field(page, 'Élément').selectOption('socket');
  await shot(page, 'ch4-clip-logement');
  await ok(page);
  await waitEval(page, 12);
  expect(await code(page)).toContain('place (Face.on boite1 "haut")');
  const b = await exportStl(page);
  expect(b.closed).toBe(true);
  // Retourné sur le corps (z → 20 − z, y inchangé par symétrie de la plaque) : jeu de 0,2 devant
  // la lame et la dent, et 1 mm de plus derrière, où la lame s'efface.
  expect(alongY(b, 20, 20 - 7)).toEqual([0, 4.05, 6.95, 23.05, 25.95, 30]);
  expect(alongY(b, 20, 20 - 13)).toEqual([0, 4.05, 7.95, 22.05, 25.95, 30]);
});

test('clip trop court : refusé avec une explication', async ({ page }) => {
  await plaque(page, 5);
  await field(page, 'Longueur').fill('5');
  await expect(page.locator('#snap-info')).toContainText('trop courte');
  await ok(page);
  await expect(page.locator('#notice')).toContainText('Clip');
  await expect(page.locator('#dialog')).toBeVisible();
});

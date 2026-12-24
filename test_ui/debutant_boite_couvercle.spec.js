// Habitué de Fusion, deuxième parcours : un objet en deux pièces assemblées. Une boîte évidée
// (coque retrouvée par son nom de Fusion, « Shell »), un couvercle à lèvre dessiné posé dessus,
// puis une charnière : liaison pivot d'un clic sur le milieu de l'arête commune.
// Gênes corrigées : le couvercle déjà posé était retourné face contre face et partait à côté de la
// boîte ; le pivot tournait autour de la normale à la face au lieu de l'arête (axe de charnière).
import { test, expect } from './fixtures.js';
import { open, shot, cmd, code, humanClick, sel, ok, component, finishComponent, partPoint, where, inter, worldPoint, settle } from './lib7.js';

const boite = async (page, dims, at, op) => {
  await cmd(page, 'Boîte');
  for (const [l, v] of Object.entries(dims)) await sel(page, l).fill(String(v));
  const xyz = page.locator('#dialog .drow', { hasText: 'Position' }).locator('input');
  for (let k = 0; k < 3; k++) await xyz.nth(k).fill(String(at[k]));
  if (op) await sel(page, 'Opération').selectOption({ label: op });
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
};

test('boîte et couvercle à charnière : la liaison garde le couvercle posé et tourne autour de l’arête', async ({ page }) => {
  test.setTimeout(240000);
  await open(page, 'nouveau');
  await component(page, 'boite');
  await boite(page, { Longueur: 60, Largeur: 40, Hauteur: 20 }, [0, 0, 0]);
  // La coque, cherchée sous son nom de Fusion.
  await page.keyboard.press('/'); await page.keyboard.type('shell'); await page.keyboard.press('Enter');
  await expect(page.locator('#dialog')).toContainText('COQUE');
  await settle(page); await humanClick(page, await worldPoint(page, [30, 20, 20])); await expect(page.locator('#shell-faces li button')).toHaveCount(1);
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await finishComponent(page);

  await component(page, 'couvercle');
  await boite(page, { Longueur: 60, Largeur: 40, Hauteur: 3 }, [0, 0, 20]);
  await boite(page, { Longueur: 55.6, Largeur: 35.6, Hauteur: 3 }, [2.2, 2.2, 17], 'Joindre'); // lèvre, 0,2 mm de jeu
  await finishComponent(page);
  expect(await where(page, 'couvercle', [30, 20, 23])).toEqual([30, 20, 23]); // posé où il est dessiné

  // Charnière : pivot, milieu de l'arête du haut à droite de la boîte, puis le même sur le couvercle.
  await page.getByRole('button', { name: 'Liaison' }).click(); await sel(page, 'Type').selectOption({ label: 'Pivot (rotation)' });
  await humanClick(page, await partPoint(page, 'boite', [60, 20, 19.6]));
  await humanClick(page, await partPoint(page, 'couvercle', [60, 20, 20.4]));
  await expect(sel(page, 'Port 1')).toContainText('milieu d’arête'); await expect(sel(page, 'Port 2')).toContainText('milieu d’arête');
  await expect(page.locator('#joint-hint')).toContainText('se touchent déjà');
  expect(await where(page, 'couvercle', [30, 20, 23])).toEqual([30, 20, 23]); // pas retourné à côté
  // Axe proposé : le long de l'arête, comme une charnière.
  await expect(page.locator('#joint-axis')).toHaveValue('edge');
  await page.locator('#joint-lo').fill('-110'); await page.locator('#joint-hi').fill('0'); await page.locator('#joint-init').fill('-90');
  await expect.poll(async () => (await where(page, 'couvercle', [30, 20, 23]))[2]).toBeGreaterThan(40); // ouvert vers le haut
  const p = await where(page, 'couvercle', [30, 20, 23]);
  expect(p[1]).toBe(20); // tourne autour d'un axe parallèle à l'arête (y)
  expect(Math.abs(p[0] - 63)).toBeLessThan(0.05); expect(Math.abs(p[2] - 50)).toBeLessThan(0.05);
  await shot(page, 'debutant-couvercle-charniere-apercu');
  // Normale à la face : l'ancien comportement reste au choix.
  await page.locator('#joint-axis').selectOption('normal');
  await expect.poll(async () => (await where(page, 'couvercle', [30, 20, 23]))[1]).not.toBe(20);
  await page.locator('#joint-axis').selectOption('edge');
  await expect.poll(async () => (await where(page, 'couvercle', [30, 20, 23]))[1]).toBe(20);
  await ok(page); await expect(page.locator('#dialog')).toBeHidden();
  await expect.poll(() => code(page)).toContain('make ~origin:(origin f) ~x:(z_axis f) ~z:(x_axis f)');
  await expect.poll(async () => (await where(page, 'couvercle', [30, 20, 23]))[2]).toBeGreaterThan(40);
  expect(await inter(page)).toHaveLength(0);
  await shot(page, 'debutant-couvercle-charniere');
});

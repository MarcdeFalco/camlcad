// Black Book, chapitre 4 (Mirror) au clic humain, depuis un document vide : pièce complétée par
// symétrie sur une de ses faces, puis feature en miroir d'un plan de construction.
import { test, expect } from './fixtures.js';
import { open, shot, triangles, waitEval, cmd, code, worldPoint, humanClick } from './lib.js';
import { exportStl } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
const boite = async (page, [l, w, h], z) => {
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill(l); await field(page, 'Largeur').fill(w); await field(page, 'Hauteur').fill(h);
  if (z) await page.locator('#dialog .xyz input').nth(2).fill(z);
  await ok(page);
};
const volume = (s) => s.tris.reduce((v, [a, b, c]) => v + (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6, 0);

test('symétrie par une face de la pièce, puis par un plan de construction', async ({ page }) => {
  await open(page, 'nouveau');
  await boite(page, ['30', '20', '10']);
  await expect.poll(() => triangles(page)).toBe(12);
  await boite(page, ['5', '5', '5'], '10'); // un plot, au coin de l'origine
  await waitEval(page, 12);
  await page.getByRole('button', { name: 'Ajuster' }).click();

  // Toute la pièce, sans sélection : la face x = 30 cliquée sert de plan.
  await page.keyboard.press('Escape');
  await cmd(page, 'Symétrie');
  await expect(page.locator('#dialog')).toContainText('SYMÉTRIE DE LA PIÈCE');
  await humanClick(page, await worldPoint(page, [30, 10, 5]));
  await expect(field(page, 'Plan').locator('option:checked')).toHaveText(/^Face de /);
  await shot(page, 'ch4-symetrie-face');
  let t = await triangles(page);
  await ok(page); await waitEval(page, t);
  expect(await code(page)).toMatch(/Cad_parts\.Repeat\.mirror \(Face\.frame /);
  let s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.min).toEqual([0, 0, 0]); expect(s.max).toEqual([60, 20, 15]);
  expect(volume(s)).toBeCloseTo(2 * (30 * 20 * 10 + 125), 1);
  expect(Math.min(...s.tris.flat().filter((p) => p[2] > 12 && p[0] > 30).map((p) => p[0]))).toBeCloseTo(55, 3);

  // Le plot seul, en miroir d'un plan parallèle à XZ, à y = -10, pris dans le navigateur.
  await cmd(page, 'Plan décalé');
  await page.locator('#browser').getByText('XZ', { exact: false }).first().click();
  await field(page, 'Distance').fill('10');
  await ok(page);
  await expect.poll(() => code(page)).toContain('Geom.Plane.offset 10.');
  await page.keyboard.press('Escape');
  await page.locator('#timeline .feat', { hasText: 'boite2' }).click();
  await cmd(page, 'Symétrie');
  await expect(page.locator('#dialog')).toContainText('SYMÉTRIE · boite2');
  await page.locator('#browser').getByText(/^plan\d/).click();
  await expect(field(page, 'Plan').locator('option:checked')).toHaveText(/^plan\d/);
  await shot(page, 'ch4-symetrie-plan');
  t = await triangles(page);
  await ok(page); await waitEval(page, t);
  s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.min).toEqual([0, -25, 0]); expect(s.max).toEqual([60, 20, 15]);
  expect(volume(s)).toBeCloseTo(2 * (30 * 20 * 10 + 125) + 125, 1);
});

// Black Book, chapitre 4 (Hole) : perçage borgne, puis fraisure traversante pour une vis à tête
// conique, au clic humain depuis un document vide ; profondeurs et cône relus dans le STL.
import { test, expect } from './fixtures.js';
import { open, shot, humanClick, worldPoint, triangles, waitEval, cmd } from './lib.js';
import { exportStl } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();

test('perçage borgne et fraisure', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill('60'); await field(page, 'Largeur').fill('30'); await field(page, 'Hauteur').fill('10');
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await cmd(page, 'Perçage');
  await humanClick(page, await worldPoint(page, [12, 15, 10]));
  await field(page, 'Diamètre').fill('6');
  await field(page, 'Traversant').uncheck();
  await field(page, 'Profondeur').fill('4');
  await ok(page); await waitEval(page, 12);
  let t = await triangles(page), s = await exportStl(page);
  expect(s.closed).toBe(true);
  // Borgne : fond plat à 6 du dessous, rien ne débouche ; 18 000 − π 3² × 4.
  expect(Math.min(...s.tris.flat().map((p) => p[2]).filter((z) => z > 0.01))).toBeCloseTo(6, 3);
  expect(Math.abs((18000 - s.volume) / (Math.PI * 9 * 4) - 1)).toBeLessThan(0.02);

  const v = s.volume;
  await cmd(page, 'Perçage');
  await humanClick(page, await worldPoint(page, [30, 8, 10]));
  await field(page, 'Type').selectOption({ label: 'Fraisure' });
  await field(page, 'Diamètre').fill('4'); await field(page, 'Ø fraisure').fill('9');
  await shot(page, 'ch4-fraisure-apercu');
  await ok(page); await waitEval(page, t);
  await shot(page, 'ch4-fraisure');
  s = await exportStl(page);
  expect(s.closed).toBe(true);
  // Cône à 90° de Ø9 à Ø4 (2,5 de haut), puis Ø4 jusqu'en bas.
  const cone = ((Math.PI * 2.5) / 3) * (4.5 ** 2 + 4.5 * 2 + 4), trou = Math.PI * 4 * 7.5;
  expect(Math.abs((v - s.volume) / (cone + trou) - 1)).toBeLessThan(0.02);
  const h = s.tris.flat().filter((p) => Math.hypot(p[0] - 30, p[1] - 8) < 5.5), d = (z) => { const p = h.filter((q) => Math.abs(q[2] - z) < 0.02), xs = p.map((q) => q[0]); return Math.max(...xs) - Math.min(...xs); };
  expect(d(10)).toBeCloseTo(9, 1); expect(d(0)).toBeCloseTo(4, 1);
});

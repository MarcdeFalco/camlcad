// Black Book, chapitre 4 (Hole « Tapped », Thread) : perçage taraudé M6 dans un bloc et tige
// filetée M6 à côté, pour visser deux pièces imprimées.
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, code, triangles, cmd } from './lib.js';

const field = (page, label) => page.locator('#dialog .drow', { hasText: label }).locator('input, select').first();
const bbox = (page) => page.evaluate(() => {
  const g = window.camlcadView.part.geometry; g.computeBoundingBox();
  const r = (v) => v.toArray().map((c) => Math.round(c * 10) / 10 + 0);
  return [r(g.boundingBox.min), r(g.boundingBox.max)];
});

test('taraudage et tige filetée', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill('20'); await field(page, 'Largeur').fill('20'); await field(page, 'Hauteur').fill('10');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();

  await page.getByRole('button', { name: 'Perçage' }).click();
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await field(page, 'Type').selectOption('tap');
  await field(page, 'Taraudage').selectOption('M6');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(1000);
  expect(await code(page)).toContain('Cad_parts.Thread.tap ~d:6. ~pitch:1.');

  await cmd(page, 'Tige filetée');
  await expect(page.locator('#dialog')).toContainText('TIGE FILETÉE');
  await field(page, 'Taille').selectOption('M6');
  await field(page, 'Longueur').fill('20');
  const pos = page.locator('#dialog .drow', { hasText: 'Position' }).locator('input');
  await pos.nth(0).fill('30'); await pos.nth(1).fill('10');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => bbox(page)).toEqual([[0, 0, 0], [33, 20, 20]]);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await shot(page, '103-filetage');
});

test('filetage de la paroi d’un trou', async ({ page }) => {
  const volume = async () => { await cmd(page, 'Propriétés'); const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]); await page.getByRole('button', { name: 'Fermer' }).click(); return v; };
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill('30'); await field(page, 'Largeur').fill('30'); await field(page, 'Hauteur').fill('10');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await page.getByRole('button', { name: 'Perçage' }).click();
  await clickAt(page, await worldPoint(page, [15, 15, 10]));
  await field(page, 'Diamètre').fill('20');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(50);
  const v0 = await volume(), t0 = await triangles(page);
  // Paroi du fond, vue par-dessus le bord.
  await cmd(page, 'Filetage');
  const d = await page.evaluate(() => { const c = window.camlcadView.camera.position; return Math.atan2(c.y - 15, c.x - 15); });
  await clickAt(page, await worldPoint(page, [15 - 10 * Math.cos(d), 15 - 10 * Math.sin(d), 8]));
  await expect(page.locator('#dialog')).toContainText('trou Ø20, long de 10 mm');
  expect(await field(page, 'Pas').inputValue()).toBe('2.5'); // M20
  // Trou lu comme le perçage (le défaut est le nominal, comme Fusion : voir tuto_web_pot_filete).
  await page.locator('#dialog .drow', { hasText: 'Le trou est' }).locator('select').selectOption('drill');
  expect(await field(page, 'Pas').inputValue()).toBe('3'); // l'avant-trou le plus proche est celui de M24 (20,75), pas M20 (17,3)
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => triangles(page)).toBeGreaterThan(t0 + 200);
  await shot(page, '104-filetage-trou');
  expect(await code(page)).toMatch(/Thread\.cut resultat\d+ "[\w/-]+" in/); // la face, pas des nombres
  // Filets creusés dans la paroi : au plus l'anneau de 1,62 + jeu, et au moins le tiers.
  const cut = v0 - await volume();
  expect(cut).toBeGreaterThan(0.3); expect(cut).toBeLessThan(1.1);
  const r = await page.evaluate(() => { const p = window.camlcadView.part.geometry.attributes.position; let m = 0, n = 99; for (let i = 0; i < p.count; i++) { const q = Math.hypot(p.getX(i) - 15, p.getY(i) - 15); if (q < 14) { m = Math.max(m, q); n = Math.min(n, q); } } return [n, m]; });
  expect(r[0]).toBeGreaterThan(9.95); expect(r[1]).toBeGreaterThan(11.2); expect(r[1]).toBeLessThan(11.8);
});

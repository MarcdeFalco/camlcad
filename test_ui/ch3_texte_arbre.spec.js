// Black Book, chapitre 3 (Emboss) : texte gravé autour d'un arbre, puis en relief le long de son
// axe. Au clic depuis un document vide ; matière retirée et ajoutée relue dans le STL.
import { test, expect } from './fixtures.js';
import { open, shot, humanClick, worldPoint, triangles, waitEval, cmd } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();

test('texte gravé autour d’un arbre, puis en relief le long de l’axe', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Cylindre');
  await field(page, 'Rayon').fill('10'); await field(page, 'Hauteur').fill('40');
  await ok(page);
  await expect.poll(() => triangles(page)).toBeGreaterThan(20);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  const v0 = (await exportStl(page)).volume;
  let t = await triangles(page);
  await cmd(page, 'Texte');
  await humanClick(page, await worldPoint(page, [0, -10, 10]));
  await expect(page.locator('#dialog')).toContainText('Ø20, longueur 40');
  await page.locator('#text-value').fill('UN TEXTE BIEN TROP LONG');
  await ok(page);
  await expect(page.locator('#notice')).toContainText('trop long pour un tour');
  await page.locator('#text-value').fill('III');
  await field(page, 'Hauteur').fill('8'); await field(page, 'Épaisseur').fill('1');
  await field(page, 'Opération').selectOption('cut');
  await shot(page, 'ch3-texte-arbre-apercu');
  await ok(page); await waitEval(page, t);
  await shot(page, 'ch3-texte-arbre-grave');
  let s = await exportStl(page);
  expect(s.closed).toBe(true); expect(s.volume).toBeLessThan(v0 - 10);
  // Fût du « I » du milieu, face au clic : fond de gravure à 9 de l'axe ; matière intacte ailleurs.
  const [a] = [...s.tris.flat()].map((p) => Math.hypot(p[0], p[1])).filter((r) => r > 1 && r < 9.5).sort((x, y) => x - y);
  expect(a).toBeCloseTo(9, 1);
  const depth = (deg, z) => { const c = Math.cos((deg * Math.PI) / 180), n = Math.sin((deg * Math.PI) / 180); return 30 - rayHits(s.tris, [30 * c, 30 * n, z], [-c, -n, 0])[0]; };
  // La main a cliqué à quelques degrés près de −90° : on cherche le fût autour.
  const best = Math.min(...Array.from({ length: 41 }, (_, k) => depth(-100 + k / 2, 10.01)));
  expect(best).toBeCloseTo(9, 1); expect(depth(90, 10.01)).toBeCloseTo(10, 1); expect(depth(-90, 25)).toBeCloseTo(10, 1);

  t = await triangles(page); const v1 = s.volume;
  await cmd(page, 'Texte');
  await humanClick(page, await worldPoint(page, [10 * Math.cos(-2.4), 10 * Math.sin(-2.4), 27]));
  await page.locator('#text-value').fill('CAML');
  await field(page, 'Sens').selectOption('90');
  await ok(page); await waitEval(page, t);
  await shot(page, 'ch3-texte-arbre-relief');
  s = await exportStl(page);
  expect(s.closed).toBe(true); expect(s.volume).toBeGreaterThan(v1 + 5);
  // Lettres couchées : 0,6 de relief, sur 19 mm de long.
  const relief = s.tris.flat().filter((p) => Math.hypot(p[0], p[1]) > 10.3), zs = relief.map((p) => p[2]);
  expect(Math.max(...relief.map((p) => Math.hypot(p[0], p[1])))).toBeCloseTo(10.6, 1);
  expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(17); expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(21);
});

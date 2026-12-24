// Black Book, chapitre 3 (Coil, Sweep, Loft) : options du ressort, balayage vrillé, réduit et
// partiel, lissage terminé en pointe. Au clic depuis un document vide ; volumes lus dans le STL.
import { test, expect } from './fixtures.js';
import { open, shot, clickSketch, triangles, code, cmd } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
const genus = (s) => 1 - (new Set(s.tris.flat().map(String)).size - s.n / 2) / 2;
async function sketchXY(page, tool) {
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await page.locator('#browser').getByText('XY', { exact: false }).first().click();
  await expect(page.locator('#palette')).toBeVisible();
  await page.waitForFunction(() => !window.camlcadView.anim);
  await page.locator(`[data-tool=${tool}]`).click();
}

test('ressort conique à gauche, de section carrée', async ({ page }) => {
  await open(page, 'nouveau');
  await cmd(page, 'Ressort');
  await field(page, 'Rayon (axe)').fill('12');
  await expect(field(page, 'Rayon du haut')).toHaveValue('12'); // suit le bas tant qu'on n'y touche pas
  await field(page, 'Rayon du haut').fill('8'); await field(page, 'Rayon du fil').fill('1');
  await field(page, 'Section').selectOption('Square'); await field(page, 'Sens').selectOption('left');
  await field(page, 'Pas').fill('2');
  await ok(page); // spires confondues : refusé
  await expect(page.locator('#notice')).toContainText('le pas doit dépasser');
  await field(page, 'Pas').fill('5'); await field(page, 'Hauteur').fill('20');
  await expect(field(page, 'Tours')).toHaveValue('4');
  await shot(page, 'ch3-ressort-apercu');
  await ok(page);
  await expect.poll(() => triangles(page)).toBeGreaterThan(500);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await shot(page, 'ch3-ressort');
  const s = await exportStl(page);
  expect(s.closed).toBe(true); expect(genus(s)).toBe(0);
  // Quatre tours de rayon moyen 10, fil carré de 2.
  expect(Math.abs(s.volume / (4 * 4 * Math.hypot(20 * Math.PI, 5)) - 1)).toBeLessThan(0.01);
  // À gauche : au premier quart de tour (z = 1,25, rayon 11,75), le fil est du côté y < 0.
  expect(rayHits(s.tris, [0.01, 0, 1.25], [0, -1, 0])[0]).toBeCloseTo(10.75, 1);
  expect(rayHits(s.tris, [0.01, 0, 1.25], [0, 1, 0])).toEqual([]);
});

test('balayage vrillé, réduit et partiel', async ({ page }) => {
  await open(page, 'nouveau');
  await sketchXY(page, 'rect');
  await clickSketch(page, -20, 10); await clickSketch(page, -10, 14);
  await page.locator('#sketch-finish').click();
  await expect.poll(() => code(page)).toContain('let%sketch esquisse1 =');
  await sketchXY(page, 'poly');
  await clickSketch(page, -25, -10); await clickSketch(page, 15, -10); await clickSketch(page, 15, 20);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Balayage' }).click();
  await expect(page.locator('#dialog')).toContainText('BALAYAGE');
  await page.getByText('Plus d’options').click();
  await expect(field(page, 'Longueur')).toHaveValue('70');
  await field(page, 'Vrillage').fill('90'); await field(page, 'Échelle').fill('0.5'); await field(page, 'Longueur').fill('30');
  await shot(page, 'ch3-balayage-vrille-apercu');
  await ok(page);
  await expect.poll(() => triangles(page)).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await shot(page, 'ch3-balayage-vrille');
  expect(await code(page)).toContain('Swept.sweep ~twist:90. ~scale_end:0.5 ~length:30. esquisse1');
  const s = await exportStl(page);
  expect(s.closed).toBe(true); expect(genus(s)).toBe(0);
  expect(s.min[0]).toBeCloseTo(-25, 1); expect(s.max[0]).toBeCloseTo(5, 1); // 30 des 70 mm
  // Départ : 10 de large, 4 de haut ; arrivée : tourné de 90° et réduit de moitié, 2 sur 5.
  const box = (x) => { const p = s.tris.flat().filter((q) => Math.abs(q[0] - x) < 0.01), e = (k) => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k])); return [e(1), e(2)]; };
  const [a, b] = [box(-25), box(5)];
  expect([Math.min(...a), Math.max(...a)].map((x) => Math.round(x * 10) / 10)).toEqual([4, 10]);
  expect(b[0]).toBeCloseTo(a[1] / 2, 1); expect(b[1]).toBeCloseTo(a[0] / 2, 1);
  expect(Math.abs(s.volume / ((40 * 30 * 1.75) / 3) - 1)).toBeLessThan(0.02);
});

test('lissage d’un seul profil jusqu’à une pointe', async ({ page }) => {
  await open(page, 'nouveau');
  await sketchXY(page, 'rect');
  await clickSketch(page, 0, 0); await clickSketch(page, 20, 15);
  await page.locator('#sketch-finish').click();
  await expect.poll(() => code(page)).toContain('let%sketch esquisse1 =');
  await cmd(page, 'Lissage');
  await expect(page.locator('#dialog')).toContainText('LISSAGE');
  if (!(await page.locator('#loft-profiles span').count())) await page.locator('#tree .row', { hasText: 'esquisse1' }).click();
  await ok(page); // un seul profil sans pointe : refusé
  await expect(page.locator('#notice')).toContainText('avec une pointe');
  await field(page, 'Pointe').fill('24');
  await shot(page, 'ch3-pointe-apercu');
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(6);
  const s = await exportStl(page);
  expect(s.closed).toBe(true); expect(s.volume).toBeCloseTo((20 * 15 * 24) / 3, 0); expect(s.max[2]).toBeCloseTo(24, 3);
});

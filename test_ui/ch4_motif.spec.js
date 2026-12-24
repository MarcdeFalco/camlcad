// Black Book, chapitre 4 (Geometric Pattern) : une boîte ouverte dont une paroi est ajourée,
// puis une plaque percée dans la seule zone d'une esquisse. Au clic humain, document vide.
import { test, expect } from './fixtures.js';
import { open, shot, dblclickDim, humanClick, humanSketch, sketchPoint, worldPoint, triangles, waitEval, code, cmd } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
// Nombre de trous traversants d'une pièce d'un seul tenant : genre lu sur le maillage fermé.
function genus(s) {
  const v = new Set(s.tris.flat().map(String)).size;
  return 1 - (v - s.n / 2) / 2; // fermé : 3F = 2E
}
async function boite(page, [l, w, h]) {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill(String(l)); await field(page, 'Largeur').fill(String(w)); await field(page, 'Hauteur').fill(String(h));
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
  await page.getByRole('button', { name: 'Ajuster' }).click();
}
const count = async (page) => Number((await page.locator('#grid-info').textContent()).match(/\d+/)[0]);

test('aération hexagonale dans la seule paroi avant d’un bac', async ({ page }) => {
  await boite(page, [60, 40, 30]);
  await cmd(page, 'Coque');
  await humanClick(page, await worldPoint(page, [20, 20, 30]));
  await field(page, 'Épaisseur').fill('2');
  await ok(page);
  await waitEval(page, 12);
  const avant = await exportStl(page), t = await triangles(page);
  await cmd(page, 'Motif de trous');
  await humanClick(page, await worldPoint(page, [20, 0, 12]));
  await expect(page.locator('#dialog')).toContainText('MOTIF');
  await expect(field(page, 'Profondeur')).toHaveValue('2'); // la paroi, pas toute la boîte
  const n = await count(page);
  expect(n).toBeGreaterThan(10);
  await shot(page, 'ch4-motif-apercu');
  await ok(page);
  await waitEval(page, t);
  await shot(page, 'ch4-motif');
  const s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(genus(s)).toBe(n);
  expect(avant.volume - s.volume).toBeCloseTo(n * 2 * (36 * Math.sqrt(3)) / 2, 0);
  // Au centre de la face : la paroi avant est ouverte, celle du fond est pleine.
  expect(rayHits(s.tris, [30.01, -10, 15.02], [0, 1, 0]).map((x) => Math.round(x * 100) / 100)).toEqual([48, 50]);
});

test('ronds dans la zone d’une esquisse, qui se recalculent avec elle', async ({ page }) => {
  await boite(page, [80, 50, 4]);
  await humanClick(page, await worldPoint(page, [20, 20, 4]));
  await page.keyboard.press('s');
  await expect(page.locator('#palette')).toBeVisible();
  await page.locator('[data-tool=circle]').click();
  await humanSketch(page, 40, 25);
  await page.mouse.move(...await sketchPoint(page, 55, 25));
  await page.keyboard.type('36'); await page.keyboard.press('Enter');
  await page.locator('#sketch-finish').click();
  await expect.poll(() => code(page)).toContain('let%sketch');
  await expect(page.locator('#status')).toContainText('triangles');
  await cmd(page, 'Motif de trous');
  await humanClick(page, await worldPoint(page, [10, 10, 4]));
  const all = await count(page);
  await field(page, 'Zone').selectOption({ index: 1 });
  await field(page, 'Ouvertures').selectOption('Round');
  await field(page, 'Taille').fill('4');
  const n = await count(page);
  expect(n).toBeGreaterThan(6); expect(n).not.toBe(all);
  await ok(page);
  await waitEval(page, 12);
  const s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(genus(s)).toBe(n);
  // Tout tient dans le disque Ø36, marge de 3 comprise (centre posé à la main : à 0,3 près).
  const far = Math.max(...s.tris.flat().filter(([x, y]) => x > 1e-3 && x < 79.99 && y > 1e-3 && y < 49.99).map(([x, y]) => Math.hypot(x - 40, y - 25)));
  expect(far).toBeLessThanOrEqual(15.3);
  // La cote de l'esquisse change : le motif se recalcule, 7 ouvertures dans un disque Ø24.
  const t = await triangles(page);
  await page.locator('#tree .row', { hasText: 'esquisse2' }).dblclick();
  const cote = page.locator('#sketch-dims .dim', { hasText: '36' });
  await expect(cote).toBeVisible();
  await dblclickDim(cote);
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('24'); await page.keyboard.press('Enter');
  await page.locator('#sketch-finish').click();
  await waitEval(page, t);
  expect(genus(await exportStl(page))).toBe(7);
});

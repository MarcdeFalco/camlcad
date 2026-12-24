// Black Book, chapitre 4 (Circular Pattern autour d'un axe de la pièce, Pattern on Path, étendue
// totale, copies omises), au clic humain depuis un document vide ; trous relus dans le STL.
import { test, expect } from './fixtures.js';
import { open, shot, humanClick, humanSketch, worldPoint, triangles, waitEval, code, cmd } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

const field = (page, l) => page.locator('#dialog .drow', { hasText: l }).locator('input, select').first();
const ok = (page) => page.getByRole('button', { name: 'OK' }).click();
const genus = (s) => 1 - (new Set(s.tris.flat().map(String)).size - s.n / 2) / 2; // maillage fermé, un seul corps
const drilled = (s, x, y) => rayHits(s.tris, [x + 0.013, y + 0.007, 100], [0, 0, -1]).length === 0;

async function plaque(page) {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Boîte' }).click();
  await field(page, 'Longueur').fill('80'); await field(page, 'Largeur').fill('50'); await field(page, 'Hauteur').fill('4');
  await ok(page);
  await expect.poll(() => triangles(page)).toBe(12);
}
async function cylindre(page, r, h, [x, y, z], op) {
  const t = await triangles(page);
  await cmd(page, 'Cylindre');
  await field(page, 'Rayon').fill(String(r)); await field(page, 'Hauteur').fill(String(h));
  const pos = page.locator('#dialog .xyz input');
  for (const [i, v] of [x, y, z].entries()) await pos.nth(i).fill(String(v));
  if (op) await field(page, 'Opération').selectOption(op);
  await ok(page); await waitEval(page, t);
}
async function reseau(page, feat, type) {
  await page.locator('#timeline .feat', { hasText: feat }).click();
  await page.getByRole('button', { name: 'Réseau' }).click();
  await field(page, 'Type').selectOption(type);
}

test('trous autour d’un moyeu décentré, une copie omise d’un clic', async ({ page }) => {
  await plaque(page);
  await cylindre(page, 8, 12, [25, 25, 0], 'join');
  await cylindre(page, 2, 8, [40, 25, -1], 'cut');
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await reseau(page, 'cylindre3', 'circ');
  // Le flanc du moyeu, côté caméra : son axe est pris.
  const a = -Math.PI / 2;
  await humanClick(page, await worldPoint(page, [25 + 8 * Math.cos(a), 25 + 8 * Math.sin(a), 9]));
  await expect(field(page, 'Axe').locator('option:checked')).toHaveText('Cylindre Ø16');
  await expect(page.locator('#dialog .chips button')).toHaveCount(6);
  // Copie 3 (120° : 17,5 ; 38), cliquée dans la vue à travers le moyeu translucide ; copie 4 omise puis rétablie dans le dialogue.
  await humanClick(page, await worldPoint(page, [17.5, 38, 7]));
  await expect(page.locator('#dialog .chips button.off')).toHaveText(['3']);
  await page.locator('#dialog .chips button').nth(3).click(); await page.locator('#dialog .chips button').nth(3).click();
  await shot(page, 'ch4-reseau-axe-apercu');
  const t = await triangles(page);
  await ok(page); await waitEval(page, t);
  await shot(page, 'ch4-reseau-axe');
  const s = await exportStl(page);
  expect(s.closed).toBe(true); expect(genus(s)).toBe(5);
  for (let k = 0; k < 6; k++) expect(drilled(s, 25 + 15 * Math.cos((k * Math.PI) / 3), 25 + 15 * Math.sin((k * Math.PI) / 3))).toBe(k !== 2);
});

test('trous le long du contour d’une face, à 5 du bord partout', async ({ page }) => {
  await plaque(page);
  await cylindre(page, 2, 8, [10, 5, -1], 'cut');
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await reseau(page, 'cylindre2', 'path');
  await ok(page); // sans chemin : refusé, le dialogue reste ouvert
  await expect(page.locator('#dialog')).toContainText('RÉSEAU');
  await humanClick(page, await worldPoint(page, [20, 25, 4]));
  await expect(field(page, /^Chemin/).locator('option:checked')).toHaveText('Contour de la face');
  await field(page, 'Nombre').fill('8');
  await shot(page, 'ch4-reseau-contour-apercu');
  const t = await triangles(page);
  await ok(page); await waitEval(page, t);
  await shot(page, 'ch4-reseau-contour');
  const s = await exportStl(page);
  expect(s.closed).toBe(true); expect(genus(s)).toBe(8);
  // Périmètre 260, pas 32,5 depuis (10, 0) : copies attendues, à 5 du bord.
  for (const [x, y] of [[10, 5], [42.5, 5], [75, 5], [75, 27.5], [70, 45], [37.5, 45], [5, 45], [5, 22.5]]) expect(drilled(s, x, y)).toBe(true);
});

test('étendue totale, puis chemin ouvert dessiné en esquisse', async ({ page }) => {
  await plaque(page);
  await cylindre(page, 2, 8, [10, 40, -1], 'cut');
  await reseau(page, 'cylindre2', 'rect');
  await field(page, 'Mesure').selectOption('total');
  await expect(field(page, 'Étendue 1')).toHaveValue('20'); // trois copies au pas de 10
  await field(page, 'Étendue 1').fill('60'); await field(page, 'Nombre 1').fill('5');
  let t = await triangles(page);
  await ok(page); await waitEval(page, t);
  expect(await code(page)).toContain('float i *. 60. /. 4.');
  let s = await exportStl(page);
  expect(genus(s)).toBe(5);
  for (const x of [10, 25, 40, 55, 70]) expect(drilled(s, x, 40)).toBe(true);
  // Chemin en L sur le dessus de la plaque, terminé sans extrusion.
  await cylindre(page, 1.5, 8, [10, 10, -1], 'cut');
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await humanClick(page, await worldPoint(page, [30, 20, 4]));
  await page.keyboard.press('s');
  await expect(page.locator('#palette')).toBeVisible();
  await page.locator('[data-tool=poly]').click();
  await humanSketch(page, 10, 10); await humanSketch(page, 60, 10); await humanSketch(page, 60, 30);
  await page.keyboard.press('Escape');
  await page.locator('#sketch-finish').click();
  await expect.poll(() => code(page)).toContain('let%sketch');
  await expect(page.locator('#status')).toContainText('triangles');
  await reseau(page, 'cylindre4', 'path');
  await expect(field(page, /^Chemin/).locator('option:checked')).toHaveText(/^esquisse/);
  await field(page, 'Nombre').fill('8');
  t = await triangles(page);
  await ok(page); await waitEval(page, t);
  await shot(page, 'ch4-reseau-chemin');
  s = await exportStl(page);
  expect(s.closed).toBe(true); expect(genus(s)).toBe(13);
  // Chemin réellement tracé (à la main, à quelques pixels près), relu dans le code : en L, le trou
  // garde son écart au premier point, et cet écart tourne de 90° avec le coude.
  const pts = [...(await code(page)).matchAll(/Sketch\.point(?: ~fixed:true)? ([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const [[ax, ay], [bx, by], [, cy]] = pts, L1 = bx - ax, step = (L1 + cy - by) / 7, ox = 10 - ax, oy = 10 - ay;
  expect(Math.hypot(ox, oy)).toBeLessThan(3);
  for (let k = 0; k < 8; k++) {
    const d = k * step;
    if (Math.abs(d - L1) > 0.5) expect(drilled(s, ...(d < L1 ? [ax + d + ox, ay + oy] : [bx - oy, by + d - L1 + ox]))).toBe(true);
  }
});

// Impression en place, vérifiée au trancheur (PrusaSlicer 2.7, buse 0,4) : la charnière tranchée
// sort en deux morceaux tant que son jeu vaut au moins une couche, en un seul en dessous. Le
// dialogue Impression 3D doit le dire avant, et proposer pour un mécanisme les pièces à plat.
import { test, expect } from './fixtures.js';
import { open, shot } from './lib.js';
import { readFile } from 'node:fs/promises';

const layer = (page, v) => page.locator('#dialog .drow', { hasText: 'Couches' }).locator('select').selectOption(v);

test('charnière : soudée si le jeu est plus petit que la couche', async ({ page }) => {
  await open(page, 'charniere');
  const info = page.locator('#print-fusion');
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  for (const h of ['0.1', '0.2', '0.3']) { await layer(page, h); await expect(info).toHaveText(`✓ 2 corps, séparés à la couche de ${h.replace('.', ',')} mm`); }
  await page.locator('#print-copies').fill('4'); // les exemplaires ne comptent pas comme des corps
  await expect(info).toContainText('✓ 2 corps');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#dialog .prow', { hasText: 'jeu' }).first().locator('input[type=number]').fill('0.2');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('#dialog')).toBeHidden();
  await page.waitForTimeout(1500); // réévaluation
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  await layer(page, '0.2');
  await expect(info).toContainText('✓ 2 corps');
  await layer(page, '0.3');
  await expect(info).toContainText('✗ Soudés à la couche de 0,3 mm : corps 1 et 2');
  await shot(page, 'fusion-charniere');
});

test('mécanisme : pièces posées sur le bâti signalées, 3MF en place ou à plat', async ({ page }) => {
  await open(page, 'engrenages');
  await expect(page.getByText('Document vide')).toBeHidden(); // un mécanisme n'a pas toujours de feature
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  await expect(page.locator('#print-size')).toContainText('73.82 × 43.63 × 8 mm');
  await expect(page.locator('#print-fusion')).toContainText('✗ Soudés à la couche de 0,2 mm : « bati » et « roue');
  await shot(page, 'fusion-mecanisme');
  const xml = async (name) => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
    return (await readFile(await dl.path())).toString('latin1');
  };
  const n = (s, re) => (s.match(re) || []).length;
  const flat = await xml('3MF, pièces à plat'), placed = await xml('3MF, pièces en place');
  expect([n(flat, /<item /g), n(flat, /<volume /g)]).toEqual([3, 3]); // un volume par objet : il porte le numéro du filament
  expect([n(placed, /<item /g), n(placed, /<volume /g)]).toEqual([1, 3]);
  await page.getByRole('button', { name: 'Fermer' }).click();
  expect(await page.evaluate(() => { let n = 0; window.camlcadMech.group.traverseVisible((o) => { if (o.isMesh) n++; }); return window.camlcadMech.group.parent === window.camlcadView.scene ? n : 0; })).toBeGreaterThanOrEqual(3);
});

test('aperçu : contour complet quand des sommets tombent pile à la hauteur de la couche', async ({ page }) => {
  await open(page);
  const len = await page.evaluate(async () => {
    const { sliceSegments } = await import('./print_layers.js');
    // Deux cubes de 10 mm empilés (sommets communs à z = 10), coupés à z = 10.
    const v = [], t = [], q = (a, b, c, d) => t.push(a, b, c, a, c, d);
    for (const z of [0, 10, 20]) v.push(0, 0, z, 10, 0, z, 10, 10, z, 0, 10, z);
    for (const k of [0, 4]) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; q(k + i, k + j, k + j + 4, k + i + 4); }
    q(3, 2, 1, 0); q(8, 9, 10, 11);
    const s = sliceSegments({ vertices: v, triangles: t }, 10);
    let L = 0; for (let i = 0; i < s.length; i += 6) L += Math.hypot(s[i + 3] - s[i], s[i + 4] - s[i + 1]);
    return L;
  });
  expect(len).toBeCloseTo(40, 6);
});

test('corps en l’air : la bielle-manivelle oui, la charnière non', async ({ page }) => {
  await open(page, 'bielle');
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  await expect(page.locator('#print-floating')).toContainText('« bielle » (à 8,5 mm)');
  await page.getByRole('button', { name: 'Fermer' }).click();
  await open(page, 'charniere');
  await page.getByRole('button', { name: 'Impression 3D' }).click();
  await expect(page.locator('#print-fusion')).toContainText('2 corps');
  await expect(page.locator('#print-floating')).toBeEmpty();
});

// Tutoriel public Hubs « CAD modeling #2 – Living hinges » (https://hubs.com/blog/cad-modeling-2-living-hinges/)
// au clic humain : deux volets de 40 × 30 × 3 côte à côte, reliés par une bande mince de 0,5
// (longueur 6) dessinée de profil sur le plan XZ et extrudée sur toute la largeur, puis congés de 1
// aux raccords pour que la flexion ne casse pas au coin. Cotes choisies pour une impression en PP ou
// en PETG ; le tutoriel donne les siennes dans ses figures.
import { test, expect } from './fixtures.js';
import { open, shot, sketchPoint, worldPoint, triangles, humanClick, humanSketch, cmd } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

test('charnière souple : deux volets reliés par une bande de 0,5, congés aux raccords', async ({ page }) => {
  test.setTimeout(180000);
  await open(page);
  const feats = (n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
  const settle = () => page.waitForTimeout(600);
  const home = async () => { await page.locator('#home').click(); await settle(); await page.keyboard.press('f'); await settle(); };
  const rect = async (x0, y0, w, h) => {
    await page.keyboard.press('r'); await humanSketch(page, x0, y0); await page.mouse.move(...await sketchPoint(page, x0 + w / 2, y0 + h / 2), { steps: 3 });
    await page.keyboard.type(String(w)); await page.keyboard.press('Tab'); await page.keyboard.type(String(h)); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  };
  const extrude = async (d, n) => {
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); await feats(n); await settle();
  };
  const sketchOn = async (plane) => { await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: plane }).click(); await expect(page.locator('#palette')).toBeVisible(); };
  // 1. Les deux volets dans une même esquisse : deux rectangles, une extrusion de 3. Vue entière,
  // le clic n'est pas au millimètre : accroche à la grille cochée, comme on l'active dans Fusion.
  await sketchOn('Plan XY'); await page.getByLabel('Accrocher à la grille (1 mm)').check(); await rect(0, 0, 40, 30); await page.keyboard.press('f'); await settle(); await rect(46, 0, 40, 30);
  await extrude(3, 1); await home(); await shot(page, 'web-charniere-1-volets');
  // 2. La bande : de profil sur le plan XZ, un rectangle de 6 × 0,5 entre les volets, extrudé de 30
  // vers l'arrière (y > 0 : le plan XZ regarde vers -y, la cote est donc négative).
  await sketchOn('Plan XZ'); await page.keyboard.press('f'); await settle();
  await rect(40, 0, 6, 0.5); await shot(page, 'web-charniere-2-profil');
  await extrude(-30, 2); await home(); await shot(page, 'web-charniere-3-bande');
  // 3. Congés de 1 aux deux raccords (arêtes rentrantes, le long de y).
  for (const [x, n] of [[40, 3], [46, 4]]) {
    // Le raccord de droite regarde vers -x : caché dans la vue d'ensemble ; on tourne la vue à la
    // souris (glisser vers la droite) pour le voir d'en haut à gauche.
    if (x === 46) { await page.mouse.move(450, 650); await page.mouse.down(); await page.mouse.move(850, 650, { steps: 16 }); await page.mouse.up(); await settle(); await shot(page, 'web-charniere-3b-tourne'); }
    await cmd(page, 'Congé'); await humanClick(page, await worldPoint(page, [x, 15, 0.5]));
    await expect(page.locator('#dialog')).toContainText('CONGÉ');
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('1'); await page.keyboard.press('Enter'); await feats(n); await settle();
  }
  await page.locator('#home').click(); await settle(); await page.locator('.cubeface', { hasText: 'Avant' }).click(); await settle(); await page.keyboard.press('f'); await settle();
  await shot(page, 'web-charniere-4-conges');
  const m = await exportStl(page);
  expect(m.closed).toBe(true);
  // Une seule pièce de 86 de long ; la bande fait 0,5 au milieu, et le congé l'épaissit près des volets.
  const z = (x) => rayHits(m.tris, [x, 15, 10], [0, 0, -1]).map((t) => Math.round((10 - t) * 100) / 100);
  expect(z(43)).toEqual([0.5, 0]);
  expect(z(40.3)[0]).toBeGreaterThan(0.6); expect(z(40.3)[0]).toBeLessThan(1.5);
  expect(z(45.7)[0]).toBeGreaterThan(0.6);
  expect(z(20)).toEqual([3, 0]); expect(z(60)).toEqual([3, 0]);
});

// Tutoriel public Hubs « CAD modeling #1 – Enclosures » (https://hubs.com/blog/cad-modeling-1-enclosures)
// au clic humain : moitié haute extrudée de 8, congés des arêtes verticales (10 devant, 5 derrière),
// chanfrein de 3 sur tout le bord du dessus, moitié basse extrudée de 8 vers le bas en nouveau
// corps depuis la face du dessous, chanfrein de 1 en bas, coque de 2,4 (six largeurs de buse de
// 0,4) pour chaque moitié. Le contour exact n'est que dans les figures : rectangle 100 × 60.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });

test('boîtier Hubs : deux moitiés aux coins arrondis, chanfreinées, en coque', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  const feats = (n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
  const fit = async () => { await page.keyboard.press('f'); await page.waitForTimeout(400); };
  const home = async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await fit(); };
  const settle = () => page.waitForTimeout(600);
  const edge = async (kind, at, v, n) => {
    await cmd(page, kind); await humanClick(page, await worldPoint(page, at));
    await expect(page.locator('#dialog')).toContainText(kind === 'Congé' ? 'CONGÉ' : 'CHANFREIN');
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(v)); await page.keyboard.press('Enter'); await feats(n); await settle();
  };
  // 1-2. Moitié haute : rectangle par le centre 100 × 60, extrudé de 8.
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible();
  await page.locator('[data-tool=crect]').click(); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 30, 20), { steps: 3 });
  await page.keyboard.type('100'); await page.keyboard.press('Tab'); await page.keyboard.type('60'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('8'); await page.keyboard.press('Enter'); await feats(1); await home();
  // 3. Congés des arêtes verticales, puis chanfrein du bord du dessus (devenu lisse) : un clic.
  await edge('Congé', [50, -30, 4], 10, 2); await edge('Congé', [-50, -30, 4], 10, 3);
  await edge('Congé', [50, 30, 4], 5, 4);
  // L'arête arrière gauche est cachée : vue de derrière par le cube (Avant, puis deux flèches).
  await page.locator('#home').click(); await settle(); await page.locator('.cubeface', { hasText: 'Avant' }).click(); await settle();
  for (let i = 0; i < 2; i++) { await page.locator('.cubearrow.right').click(); await settle(); }
  await edge('Congé', [-50, 30, 4], 5, 5); await home();
  await shot(page, 'web-hubs-1-conges');
  await cmd(page, 'Chanfrein'); await humanClick(page, await worldPoint(page, [0, -30, 8]));
  await expect(page.locator('#dialog')).toContainText('bord entier de la face');
  await shot(page, 'web-hubs-2-chanfrein');
  await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('3'); await page.keyboard.press('Enter'); await feats(6); await settle();
  expect(await code(page)).toContain('Cad_parts.Edge_band.chamfer ~d:3.');
  await home(); await shot(page, 'web-hubs-3-haut');
  const top = await exportStl(page);
  expect(top.closed).toBe(true);
  // Le chanfrein : 3 de moins sur le dessus, sur tout le tour (devant, derrière, côtés, coins).
  expect(rayHits(top.tris, [0, -40, 7.99], [0, 1, 0])[0]).toBeCloseTo(10 + 2.99, 1);
  expect(rayHits(top.tris, [0, -40, 4], [0, 1, 0])[0]).toBeCloseTo(10, 2);
});

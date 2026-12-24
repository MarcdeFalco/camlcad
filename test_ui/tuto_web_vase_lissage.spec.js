// Tutoriel public « 3D Printed Vases: 3 Ways to Make Fun Vases in Fusion 360 », vase 2
// (https://www.instructables.com/3D-Printed-Vases-3-Ways-to-Make-Fun-Vases-in-Fusio/) au clic
// humain : un polygone au sol, puis des plans décalés chaînés, chacun portant une forme qui ne
// s'aligne pas sur la précédente ; Lissage des profils dans l'ordre, puis Coque par le dessus
// (au moins 2 mm). Formes et hauteurs libres dans le tutoriel : hexagone, carré, cercle,
// pentagone, tous les 40 mm.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

test('vase 2 du tutoriel : lissage de formes décalées, puis coque', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  const type = async (t) => { await page.keyboard.type(String(t)); await page.keyboard.press('Enter'); };
  const sketches = (n) => expect.poll(async () => ((await code(page)).match(/let%sketch/g) ?? []).length).toBe(n);
  const ok = async () => { const t = await triangles(page); await page.getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); };
  // Polygone régulier : nombre de côtés, centre à l'origine, sommet vers la souris, diamètre du cercle
  // circonscrit tapé (comme Fusion).
  const polygon = async (n, r, deg) => {
    await expect(page.locator('#palette')).toBeVisible(); await page.keyboard.press('p'); await page.locator('#poly-sides').fill(String(n));
    await humanSketch(page, 0, 0); const t = (deg * Math.PI) / 180;
    await page.mouse.move(...await sketchPoint(page, 10 * Math.cos(t), 10 * Math.sin(t)), { steps: 3 }); await type(r);
  };
  const plane = async (dz) => {
    await cmd(page, 'Plan décalé'); await page.locator('#tree .row').filter({ hasText: /plan\d/ }).last().click();
    await type(dz); await page.keyboard.press('s');
  };
  // 1. Hexagone au sol.
  await page.keyboard.press('s'); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await polygon(6, 80, 0); await page.keyboard.press('Enter'); await sketches(1);
  // 2-5. Plans décalés chaînés de 40 mm, une forme chacun, tournée par rapport à la précédente.
  await cmd(page, 'Plan décalé'); await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await type(40); await page.keyboard.press('s');
  await polygon(4, 90, 45); await page.keyboard.press('Enter'); await sketches(2);
  await plane(40); await expect(page.locator('#palette')).toBeVisible(); await page.keyboard.press('c'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 8, 3), { steps: 3 }); await type(56); await page.keyboard.press('Enter'); await sketches(3);
  await plane(40); await polygon(5, 60, 90); await page.keyboard.press('Enter'); await sketches(4);
  await shot(page, 'web-vase2-1-profils');
  // 5. Lissage : les profils cliqués du bas vers le haut (l'ordre compte).
  await cmd(page, 'Lissage');
  await expect(page.locator('#loft-profiles li')).toHaveCount(4);
  await shot(page, 'web-vase2-2-lissage');
  await ok(); expect(await code(page)).toContain('Shape.loft ~smooth:true');
  const full = await exportStl(page);
  expect(full.closed).toBe(true);
  expect(full.max[2]).toBeCloseTo(120, 1); expect(full.min[2]).toBeCloseTo(0, 1);
  // 6. Coque par le dessus, 2 mm.
  await cmd(page, 'Coque');
  await page.locator('#dialog .drow input:not([type=checkbox])').fill('2');
  await humanClick(page, await worldPoint(page, [2, 3, 120]));
  await expect(page.locator('#shell-faces li button')).toHaveCount(1);
  await ok(); await page.keyboard.press('f'); await shot(page, 'web-vase2-3-vase');
  const vase = await exportStl(page);
  expect(vase.closed).toBe(true);
  expect(vase.volume).toBeLessThan(full.volume / 4);
  const floor = rayHits(vase.tris, [0.13, 0.07, -5], [0, 0, 1]);
  expect(floor.length).toBe(2); expect(floor[1] - floor[0]).toBeCloseTo(2, 1);
  for (const z of [20, 60, 100]) { const h = rayHits(vase.tris, [0.11, 0.07, z], [1, 0, 0]); expect(h.length).toBe(2); expect(h[1] - h[0]).toBeGreaterThan(1.9); expect(h[1] - h[0]).toBeLessThan(3); }
});

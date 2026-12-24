// Tutoriel public « 3D Printed Vases: 3 Ways to Make Fun Vases in Fusion 360 », vase 1
// (https://www.instructables.com/3D-Printed-Vases-3-Ways-to-Make-Fun-Vases-in-Fusio/) au clic
// humain : sur le plan vertical, l'axe (ligne verticale depuis l'origine), deux lignes
// horizontales en haut et en bas, une courbe lisse qui relie leurs bouts ; Révolution autour
// de l'axe, puis Coque par le dessus. Hauteur et rayons libres dans le tutoriel : 150, 40 et 30.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

test('vase 1 du tutoriel : révolution d’une courbe lisse, puis coque', async ({ page }) => {
  test.setTimeout(180000);
  await open(page);
  const S = (x, y) => humanSketch(page, x, y);
  // Ligne : départ cliqué, direction donnée par la souris (calée sur l'horizontale ou la verticale), longueur tapée.
  const line = async (x, y, dx, dy, len) => { await page.keyboard.press('l'); await S(x, y); await page.mouse.move(...await sketchPoint(page, x + dx, y + dy), { steps: 3 }); await page.keyboard.type(String(len)); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await page.waitForTimeout(200); };
  const ok = async () => { const t = await triangles(page); await page.getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); };
  // 1-2. Esquisse sur le plan vertical ; l'axe, puis les deux lignes horizontales.
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await expect(page.locator('#palette')).toBeVisible();
  await line(0, 0, 0, 20, 150); await page.keyboard.press('f'); await page.waitForTimeout(400);
  await line(0, 0, 20, 0, 40); await line(0, 150, 20, 0, 30);
  // 4. Courbe lisse d'un bout à l'autre, posée sur le bout de la ligne du haut ; Entrée la termine.
  await page.locator('[data-tool=spline]').click();
  for (const [x, y] of [[40, 0], [50, 45], [26, 95], [22, 125], [30, 150]]) await S(x, y);
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => (window.camlcadSketch.splines ?? []).filter((x) => x[0] !== x.at(-1)).length)).toBe(1);
  await shot(page, 'web-vase1-1-profil');
  // 6. Révolution : le profil fermé par la courbe, autour de l'axe y de l'esquisse (la ligne d'axe).
  await cmd(page, 'Révolution');
  await expect(page.locator('#dialog')).toContainText('RÉVOLUTION'); await shot(page, 'web-vase1-2-revolution');
  await ok(); expect(await code(page)).toMatch(/spline \[/);
  const full = await exportStl(page);
  expect(full.closed).toBe(true);
  expect(full.max[2] - full.min[2]).toBeCloseTo(150, 1);
  // 7. Coque par le dessus : 2 mm.
  await cmd(page, 'Coque');
  await page.locator('#dialog .drow input:not([type=checkbox])').fill('2');
  await humanClick(page, await worldPoint(page, [3, 2, full.max[2]]));
  await expect(page.locator('#shell-faces li button')).toHaveCount(1);
  await ok(); await page.keyboard.press('f'); await shot(page, 'web-vase1-3-vase');
  const vase = await exportStl(page);
  expect(vase.closed).toBe(true);
  expect(vase.volume).toBeLessThan(full.volume / 4);
  const floor = rayHits(vase.tris, [0.13, 0.07, full.min[2] - 5], [0, 0, 1]);
  expect(floor.length).toBe(2); expect(floor[1] - floor[0]).toBeCloseTo(2, 1);
});

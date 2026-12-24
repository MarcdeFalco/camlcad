// Congé entre deux courbes sans sommet commun : rayon impossible refusé, cercle et cercle,
// cercle et ligne ; angle tapé de 1,5° gardé ; copie d'une partie d'un contour.
import { test, expect } from './fixtures.js';
import { open, shot, humanSketch, sketchPoint } from './lib.js';
test('congé entre deux courbes', async ({ page }) => {
  await open(page);
  await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
  const S = (x, y) => humanSketch(page, x, y), sk = (f) => page.evaluate(f);
  for (const [x, d] of [[-30, 20], [30, 30]]) { await page.keyboard.press('c'); await S(x, 0); await page.mouse.move(...await sketchPoint(page, x + 5, 1), { steps: 3 }); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); await page.waitForTimeout(200); }
  const fillet = async (a, b, r) => { await page.locator('[data-tool=fillet]').click(); await S(...a); await S(...b); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(r)); await page.keyboard.press('Enter'); await page.waitForTimeout(300); };
  await fillet([-25, 8.7], [22, 12.7], 5);
  await expect(page.locator('#sketch-status')).toContainText('aucun arc de ce rayon');
  expect(await sk(() => window.camlcadSketch.arcs.length)).toBe(0);
  await fillet([-25, 8.7], [22, 12.7], 40);
  // Tangent aux deux cercles, du côté cliqué, creux tourné vers le haut.
  const g = await sk(() => { const k = window.camlcadSketch, a = k.arcs[0], C = k.pts[a.c], d = (i) => Math.hypot(C.x - k.pts[k.circles[i].c].x, C.y - k.pts[k.circles[i].c].y); return [d(0) - k.circles[0].r, d(1) - k.circles[1].r, C.y > 0]; });
  expect(g[0]).toBeCloseTo(40, 3); expect(g[1]).toBeCloseTo(40, 3); expect(g[2]).toBe(true);
  // Angle tapé presque horizontal : ni « Horizontale » ni redressé.
  await page.keyboard.press('l'); await S(-20, -40); await page.mouse.move(...await sketchPoint(page, 0, -39), { steps: 3 }); await page.keyboard.type('60'); await page.keyboard.press('Tab'); await page.keyboard.type('1.5'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  expect(await sk(() => { const k = window.camlcadSketch, [a, b] = k.lines[k.lines.length - 1].map((i) => k.pts[i]); return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; })).toBeCloseTo(1.5, 3);
  await fillet([33, -14.7], [-10, -39.7], 12);
  expect(await sk(() => { const k = window.camlcadSketch, a = k.arcs[1], C = k.pts[a.c], [p, q] = k.lines.find((l) => l.includes(a.a) || l.includes(a.b)).map((i) => k.pts[i]); return Math.abs((C.x - p.x) * (q.y - p.y) - (C.y - p.y) * (q.x - p.x)) / Math.hypot(q.x - p.x, q.y - p.y); })).toBeCloseTo(12, 3);
  await expect(page.locator('#sketch-status')).not.toContainText('⚠');
  await shot(page, 'conge-courbes');
});
test('un côté de contour symétrisé reste du profil', async ({ page }) => {
  await open(page);
  await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
  await page.keyboard.press('r'); await humanSketch(page, 10, 10); await humanSketch(page, 40, 30);
  await page.keyboard.press('l'); await humanSketch(page, -20, -10); await humanSketch(page, 60, -10); await page.keyboard.press('Escape');
  await page.locator('[data-tool=select]').click(); await humanSketch(page, 25, 30); await page.keyboard.down('Shift'); await humanSketch(page, 40, 20); await humanSketch(page, 20, -10); await page.keyboard.up('Shift');
  await page.getByRole('button', { name: /^Symétrie/ }).click(); await page.waitForTimeout(300);
  expect(await page.evaluate(() => { const k = window.camlcadSketch, n = k.lines.length; return [n, k.lines.slice(-2).every(([a, b]) => k.openProfile?.includes(a < b ? `${a},${b}` : `${b},${a}`))]; })).toEqual([7, true]);
});

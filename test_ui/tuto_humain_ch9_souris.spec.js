// Black Book, chapitre 9, Practice 1 (souris d'ordinateur) au clic humain. Le livre laisse les
// cotes libres : 107 mm de base, 60 de large. Profil en un trait (ligne tapée, arcs par trois
// points, dos en arc tangent), extrusion symétrique, creux latéral par lissage coupé entre la
// face et un plan décalé vers l'intérieur, copié par symétrie, fente et molette (tore d'axe Y).
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

test('Chapitre 9, Practice 1 (souris) au clic humain', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  const type = async (t) => { await page.keyboard.type(String(t)); await page.keyboard.press('Enter'); };
  const sketches = (n) => expect.poll(async () => ((await code(page)).match(/let%sketch/g) ?? []).length).toBe(n);
  const ok = async () => { const t = await triangles(page); await page.locator('#dialog').getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); };
  const zoom = async (x, y, n) => { await page.mouse.move(...await sketchPoint(page, x, y)); for (let i = 0; i < Math.abs(n); i++) { await page.mouse.wheel(0, n > 0 ? -200 : 200); await page.waitForTimeout(60); } };
  const row = (l) => page.locator('#dialog .drow', { hasText: l });
  const choose = (l, v) => row(l).locator('select').selectOption({ label: v });
  const ellipse = async (x, y, a, b) => { await page.locator('[data-tool=ellipse]').click(); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x - a / 3, y + b / 20), { steps: 3 }); await page.keyboard.type(String(a)); await page.keyboard.press('Tab'); await type(b); };
  const home = async (n) => { await page.locator('#home').click(); await page.waitForTimeout(500); await shot(page, n); };

  // Profil de côté.
  await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XZ' }).click();
  await zoom(20, 5, -10); await zoom(120, 15, 4);
  await page.keyboard.press('l'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 40, 1), { steps: 3 }); await type(107); await page.keyboard.press('Escape');
  await cmd(page, 'Arc 3 points'); for (const p of [[0, 0], [-0.5, 12.5], [-4.5, 6]]) await humanSketch(page, ...p);
  await page.keyboard.press('l'); await humanSketch(page, -0.5, 12.5); await humanSketch(page, 31.5, 25.5); await page.keyboard.press('Escape');
  await cmd(page, 'Arc tangent'); await humanSketch(page, 31.5, 25.5); await humanSketch(page, 105, 20);
  await cmd(page, 'Arc 3 points'); for (const p of [[105, 20], [107, 0], [110.5, 9]]) await humanSketch(page, ...p);
  await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(3);
  await shot(page, 'cmp9-souris-1-profil');
  await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await choose('Direction', 'Symétrique'); await page.locator('#gizmo-field').click({ clickCount: 3 }); await type(60);
  await expect.poll(() => triangles(page)).toBeGreaterThan(0); await home('cmp9-souris-2-corps');

  // Creux du côté : ellipse sur la face, plus petite 8 mm vers l'intérieur (S tapé aussitôt).
  await page.keyboard.press('s'); await humanClick(page, await worldPoint(page, [50, -30, 8])); await page.waitForTimeout(400);
  await ellipse(60, 13.5, 88, 23); await page.keyboard.press('Enter'); await sketches(2);
  await cmd(page, 'Plan décalé'); await humanClick(page, await worldPoint(page, [50, -30, 8])); await expect(row('Référence').locator('select')).toContainText('Face de extrusion1');
  await type(-8); await page.keyboard.press('s'); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
  await ellipse(54, 10.5, 60, 15); await page.keyboard.press('Enter'); await sketches(3);
  await cmd(page, 'Lissage'); await expect(page.locator('#loft-profiles li')).toHaveCount(2); await choose('Opération', 'Couper'); await ok();
  await home('cmp9-souris-3-creux');
  await humanClick(page, await worldPoint(page, [54, -22, 10.5])); await cmd(page, 'Symétrie'); await choose('Plan', 'Plan XZ');
  await expect(row('Opération').locator('select')).toHaveValue('cut'); await ok(); // un creux se copie en creux

  // Molette : face inclinée cliquée puis S, fente de 5, tore d'axe Y.
  await humanClick(page, await worldPoint(page, [18, -14, 20])); await page.keyboard.press('s'); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500);
  const uv = await page.evaluate(() => { const f = window.camlcadSketch.plane, d = [18 - f.origin.x, -f.origin.y, 20.1 - f.origin.z], dot = (v) => d[0] * v.x + d[1] * v.y + d[2] * v.z; return [dot(f.x), dot(f.y)]; });
  await ellipse(...uv, 26, 6); await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('1 ellipse');
  await choose('Opération', 'Couper'); await page.locator('#gizmo-field').click({ clickCount: 3 }); await page.keyboard.type('5'); await ok();
  await cmd(page, 'Tore'); await row('Rayon (axe)').locator('input').fill('9'); await row('Rayon du tube').locator('input').fill('1.8'); await choose(/^Axe/, 'Y');
  await row('Centre').locator('input').nth(0).fill('18'); await row('Centre').locator('input').nth(2).fill('15'); await ok();
  await home('cmp9-souris-4-souris');

  const s = await exportStl(page);
  expect(s.closed).toBe(true);
  expect(s.max[0] - s.min[0]).toBeGreaterThan(113); expect(s.max[0] - s.min[0]).toBeLessThan(118);
  expect(s.min[1]).toBeCloseTo(-30, 3); expect(s.max[1]).toBeCloseTo(30, 3); expect(s.min[2]).toBeCloseTo(0, 3);
  expect(Math.abs(s.volume / 152000 - 1)).toBeLessThan(0.05); // dos et nez tracés à l'œil : ±5 %
  // Les deux creux ont 8 mm de fond ; il reste 44 mm au milieu.
  const [a, b] = rayHits(s.tris, [55.3, -50, 10.7], [0, 1, 0]); expect(a).toBeCloseTo(28, 2); expect(b - a).toBeCloseTo(44, 2);
  // Molette : sommet à 15 + 9 + 1,8 ; à côté d'elle, la fente descend de 5 mm sous la face, mesurés
  // perpendiculairement à elle (sa pente, tracée à l'œil, varie d'une main à l'autre).
  expect(40 - rayHits(s.tris, [18, 0.01, 40], [0, 0, -1])[0]).toBeCloseTo(25.8, 1);
  const top = (x, y) => 40 - rayHits(s.tris, [x, y, 40], [0, 0, -1])[0], slope = (top(20, 9) - top(16, 9)) / 4;
  expect((top(18, 9) - top(18, 2.4)) / Math.hypot(1, slope)).toBeCloseTo(5, 1);
});

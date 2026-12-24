// Black Book, chapitre 9, Practice 2 (bouteille d'eau) au clic humain, aux cotes du plan :
// demi-profil en un trait (longueurs tapées, arc tangent R14, col R12, congé R4, hauteur 73),
// entièrement contraint, révolution, coque de 1 mm ouverte au goulot. Puis un bouchon tourné
// avec 0,3 mm de jeu, et une languette fourchue choisie région par région dans la vue.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
import { exportStl, rayHits } from './geometry.js';

test('Chapitre 9, Practice 2 (bouteille) au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  await open(page);
  const type = async (t) => { await page.keyboard.type(String(t)); await page.keyboard.press('Enter'); };
  const zoom = async (x, y, n) => { await page.mouse.move(...await sketchPoint(page, x, y)); for (let i = 0; i < Math.abs(n); i++) { await page.mouse.wheel(0, n > 0 ? -200 : 200); await page.waitForTimeout(60); } };
  const pt = (k) => page.evaluate((k) => { const p = window.camlcadSketch.pts[k]; return [p.x, p.y]; }, k); // le point tel qu'il est dessiné
  const line = async (from) => { await page.keyboard.press('l'); await humanSketch(page, ...from); };
  // Côté suivant du trait : curseur dans la direction voulue, longueur tapée.
  const go = async (dx, dy, l) => {
    const [x, y] = await page.evaluate(() => { const s = window.camlcadSketch, p = s.pts[s.chain.at(-1)]; return [p.x, p.y]; }), k = Math.max(0.5, Math.min(l * 0.6, 25));
    await page.mouse.move(...await sketchPoint(page, x + dx * k + (dy ? 0.02 : 0), y + dy * k + (dx ? 0.02 : 0)), { steps: 3 }); await type(l);
  };
  const dim = async (v, ...at) => { await page.keyboard.press('d'); for (const p of at) await humanSketch(page, ...p); const i = page.locator('#sketch-ask input'); await i.fill(String(v)); await i.press('Enter'); };
  const ok = async () => { const t = await triangles(page); await page.locator('#dialog').getByRole('button', { name: 'OK' }).click(); await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t); };
  const home = async (n) => { await page.locator('#home').click(); await page.waitForTimeout(500); await shot(page, n); };
  const onXZ = async () => { await page.keyboard.press('s'); await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await page.waitForTimeout(400); };

  // Demi-profil : fond 14, flanc 44, épaule tangente R14, col, bague, retour sur l'axe.
  await onXZ(); await zoom(10, 40, -6); await zoom(20, 60, 3);
  await line([0, 0]); await go(1, 0, 14); await go(0, 1, 44); await page.keyboard.press('Escape');
  await cmd(page, 'Arc tangent'); await humanSketch(page, 14, 44); await page.mouse.move(...await sketchPoint(page, 9.5, 54.3), { steps: 3 }); await type(14);
  await cmd(page, 'Arc 3 points'); for (const p of [[9.5, 54.3], [9.5, 69], [6.8, 62]]) await humanSketch(page, ...p);
  await zoom(...await pt(5), 12); await line(await pt(5)); await go(0, 1, 0.5); await go(-1, 0, 0.5); await go(0, 1, 3);
  await zoom(9, 72, -12); await go(-1, 0, 9); await humanSketch(page, 0, 0); await page.keyboard.press('Escape');
  await dim(9.5, await pt(3), [0, 30]); await dim(12, [6.9, 61]); await dim(73, [0, 30]);
  await page.getByRole('button', { name: 'Congé' }).click(); await humanSketch(page, 14, 0); await page.keyboard.press('ControlOrMeta+A'); await type(4);
  await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
  await shot(page, 'cmp9-bouteille-1-profil');
  await page.getByRole('button', { name: 'Révolution' }).click(); await ok(); await home('cmp9-bouteille-2-revolution');
  await cmd(page, 'Coque'); await page.locator('#dialog input[type=number]').fill('1'); await humanClick(page, await worldPoint(page, [0, 0, 73])); await expect(page.locator('#shell-faces li button')).toHaveCount(1); await ok();
  expect(await code(page)).toMatch(/~openings:\[ Face\.on revolution1 "p\d+-p\d+" \] revolution1/); // le goulot suit la hauteur

  // Bouchon : 0,3 mm autour du goulot, 0,4 au-dessus ; une gorge, un dessus bombé.
  await onXZ(); await zoom(6, 78, 8); await line([0, 80]);
  for (const m of [[0, -1, 6.6], [1, 0, 9.3], [0, -1, 3.2], [1, 0, 1.7], [0, 1, 2], [-1, 0, 0.4], [0, 1, 0.6], [1, 0, 0.4], [0, 1, 3.2]]) await go(...m);
  await page.keyboard.press('Escape'); await line(await pt(0)); await go(1, 0, 5); await page.keyboard.press('Escape');
  await cmd(page, 'Arc 3 points'); await humanSketch(page, ...await pt(9)); await humanSketch(page, ...await pt(10)); await humanSketch(page, 9.4, 78.6);
  await zoom(0, 60, -12); await dim(80, await pt(0), [0, 0]);
  await page.getByRole('button', { name: 'Révolution' }).click(); await ok(); await home('cmp9-bouteille-3-bouchon');

  // Languette : disque et bras, la fente de la charnière laissée vide.
  await cmd(page, 'Plan décalé'); await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await type(78); await page.keyboard.press('s'); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400); await zoom(-3, 0, 8);
  await page.keyboard.press('c'); await humanSketch(page, 1, 0); await page.mouse.move(...await sketchPoint(page, 2, 2), { steps: 3 }); await type(9);
  await page.locator('[data-tool=rect]').click(); for (const p of [[-0.5, -2.6], [-10.6, 2.6], [-8, -1.2], [-12, 1.2]]) await humanSketch(page, ...p);
  await page.keyboard.press('e'); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.locator('#gizmo-field').click({ clickCount: 3 }); await page.keyboard.type('4.5');
  for (const q of [[-6, -1.6], [-2.2, 1.5], [3.5, -1.5]]) await humanClick(page, await worldPoint(page, [...q, 78]));
  await expect(page.locator('#dialog .drow', { hasText: 'Régions' }).locator('input:checked')).toHaveCount(3);
  await expect(page.locator('#gizmo-field')).toHaveValue('4.5'); await shot(page, 'cmp9-bouteille-4-languette'); await ok();
  await home('cmp9-bouteille-5-bouteille');

  const s = await exportStl(page), hits = (o, d) => rayHits(s.tris, o, d);
  expect(s.closed).toBe(true);
  expect(s.max[0]).toBeCloseTo(14, 1); expect(s.min[2]).toBeCloseTo(0, 3); expect(s.max[2]).toBeCloseTo(82.5, 1);
  // Paroi et fond de 1 mm, intérieur libre jusqu'au bouchon.
  const w = hits([-20, 0.31, 25.3], [1, 0, 0]); expect(w).toHaveLength(4); expect(w[0]).toBeCloseTo(6, 1); expect(w[1] - w[0]).toBeCloseTo(1, 1);
  const b = hits([2.3, 1.1, -5], [0, 0, 1]); expect(b[0]).toBeCloseTo(5, 2); expect(b[1]).toBeCloseTo(6, 1); expect(b[2]).toBeCloseTo(78.4, 1);
  // Col : rayon 18,78 − 12 = 6,78 au plus étroit. Bouchon séparé du goulot par 0,3 mm.
  expect(20 - hits([-20, 0.01, 61.89], [1, 0, 0])[0]).toBeCloseTo(6.78, 1);
  const c = hits([-20, 0.01, 71.5], [1, 0, 0]).map((t) => 20 - t); [11, 9.3, 9, 8].forEach((r, i) => expect(c[i]).toBeCloseTo(r, 1));
});

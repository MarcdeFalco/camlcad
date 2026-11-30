// Black Book ch. 6, Practical 2 (écrou papillon) comme un utilisateur (captures « cmp7-* ») :
// paramètre D d'abord ; trapèze sur le plan de face, cotes tapées en expressions de D ; révolution ;
// une aile (cercle Ø12 et lignes) sur le plan de face, extrudée symétrique de 2, sa symétrique ;
// D passe à 14 : la base suit (Ø2D, hauteur D).
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
const box = (page) => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.min.y, b.max.y].map((v) => Math.round(v)); });
test('ch. 6 Practical 2 : écrou papillon au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  await open(page);
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#param-new-name').fill('D'); await page.locator('#param-new-value').fill('10');
  await page.getByRole('button', { name: '+ Ajouter' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await step('fig. 103 trapèze coté en D', async () => {
    await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 0, 25]));
    expect(await page.evaluate(() => window.camlcadSketch.plane.z.toArray().map((v) => Math.round(v) + 0))).toEqual([0, -1, 0]); // plan de face
    await page.locator('[data-tool=point]').click(); await humanSketch(page, 0, 0); // point à l'origine, pour coter le rayon intérieur
    await page.keyboard.press('l');
    for (const [x, y] of [[5, 0], [10, 0], [7.5, 10], [5, 10], [5, 0]]) await humanSketch(page, x, y);
    await page.keyboard.press('Escape');
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    const dim = async (pts, expr) => { await page.keyboard.press('d'); for (const p of pts) await humanSketch(page, ...p); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(expr); await page.keyboard.press('Enter'); };
    await dim([[7.5, 0]], 'd / 2'); await dim([[5, 5]], 'd'); await dim([[6.25, 10]], 'd / 4'); await dim([[0, 0], [5, 0]], 'd / 2');
    await shot(page, 'cmp7-103-cotes');
  });
  await step('fig. 104 révolution', async () => {
    await page.locator('#sketch-revolve').click();
    await expect(page.locator('#dialog')).toContainText('RÉVOLUTION');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => triangles(page), { timeout: 30000 }).toBeGreaterThan(0);
    await expect.poll(() => box(page)).toEqual([-10, 10]); // Ø2D
    expect(await code(page)).toContain('length l0 (d /. 2.)'); // cotes en expressions de D
  });
  await step('fig. 105-106 aile extrudée symétrique de 2', async () => {
    await page.locator('#tree .row', { hasText: 'Plan XZ' }).click();
    await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
    await page.mouse.move(...await sketchPoint(page, 5, 10)); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
    await page.keyboard.press('c'); await humanSketch(page, 14, 17); await page.mouse.move(...await sketchPoint(page, 17, 17), { steps: 3 }); await page.keyboard.type('12'); await page.keyboard.press('Enter');
    await page.keyboard.press('l'); for (const [x, y] of [[9.5, 0], [6, 0], [6, 14], [9.8, 21.3]]) await humanSketch(page, x, y); await page.keyboard.press('Escape');
    await page.keyboard.press('l'); for (const [x, y] of [[9.5, 0], [18.3, 12.8]]) await humanSketch(page, x, y); await page.keyboard.press('Escape');
    await shot(page, 'cmp7-105-aile');
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
    await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    await humanClick(page, await worldPoint(page, [12, 0, 12]));
    await page.locator('#dialog .drow', { hasText: 'Direction' }).locator('select').selectOption({ label: 'Symétrique' });
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('2');
    await shot(page, 'cmp7-106-aile'); await page.keyboard.press('Enter');
    await expect(page.locator('#timeline .feat')).toHaveCount(2);
  });
  await step('fig. 107 symétrie', async () => {
    await page.locator('#timeline .feat').last().click();
    await cmd(page, 'Symétrie');
    await page.locator('#dialog .drow', { hasText: 'Plan' }).locator('select').selectOption({ label: 'Plan YZ' });
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.locator('#timeline .feat')).toHaveCount(3);
    await page.locator('#home').click(); await page.waitForTimeout(600); await shot(page, 'cmp7-107-ecrou');
  });
  await step('fig. 110 D = 14 : la base suit', async () => {
    await page.getByRole('button', { name: 'Paramètres' }).click();
    await page.locator('#dialog .prow', { hasText: 'd' }).first().locator('input[type=number]').fill('14');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => box(page), { timeout: 30000 }).toEqual([-14, 14]);
    await page.waitForTimeout(500); await shot(page, 'cmp7-110-d14');
  });
});

// Black Book ch. 6, Practical 2 (écrou papillon) comme un utilisateur (captures « cmp7-* ») :
// paramètre D d'abord ; trapèze sur le plan de face, cotes tapées en expressions de D ; révolution ;
// une aile (cercle et lignes tangentes, cotes en D) sur le plan de face, extrudée symétrique de 0,2 D,
// sa symétrique ; D = 8, 12, 14, 10 : toute la pièce suit ; filetage intérieur M10.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
const size = (page) => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return g.boundingBox.max.clone().sub(g.boundingBox.min).toArray(); });
// Volume du maillage en mm³ (tétraèdres depuis l'origine), plus fin que l'affichage arrondi ; / D³ ci-dessous.
const volume = (page) => page.evaluate(() => { const g = window.camlcadView.part.geometry, p = g.attributes.position, ix = g.index; let v = 0; const at = (k) => { const i = ix ? ix.getX(k) : k; return [p.getX(i), p.getY(i), p.getZ(i)]; }; for (let k = 0; k < (ix ? ix.count : p.count); k += 3) { const [a, b, c] = [at(k), at(k + 1), at(k + 2)]; v += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } return v / 6; });
// Tronc de cône percé π (1 + 0,75 + 0,5625) / 3 − π / 4 = 1,636 et deux ailes hors du tronc 2 × 0,337.
const VOL = 2.3106;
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
    // Haut du trapèze, court : tracé à main levée il penche, on le met à l'horizontale.
    await page.locator('[data-tool=select]').click(); await humanSketch(page, 6.2, 9.9); await page.getByRole('button', { name: 'Horizontale' }).click(); await page.waitForTimeout(300);
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await shot(page, 'cmp7-103-cotes');
  });
  await step('fig. 104 révolution', async () => {
    await cmd(page, 'Révolution');
    await expect(page.locator('#dialog')).toContainText('RÉVOLUTION');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => triangles(page), { timeout: 30000 }).toBeGreaterThan(0);
    await expect.poll(() => box(page)).toEqual([-10, 10]); // Ø2D
    expect(await code(page)).toContain('length l0 (d /. 2.)'); // cotes en expressions de D
  });
  await step('fig. 105-106 aile cotée en D, extrudée symétrique de 0,2 D', async () => {
    await page.locator('#tree .row', { hasText: 'Plan XZ' }).click();
    await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
    await page.mouse.move(...await sketchPoint(page, 5, 10)); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
    const typed = async (at, v, a) => { await page.mouse.move(...await sketchPoint(page, ...at), { steps: 3 }); await page.keyboard.type(v); if (a) { await page.keyboard.press('Tab'); await page.keyboard.type(a); } await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
    const pick = async (...pts) => { await page.locator('[data-tool=select]').click(); await humanSketch(page, ...pts[0]); for (const p of pts.slice(1)) { await page.keyboard.down('Shift'); await humanSketch(page, ...p); await page.keyboard.up('Shift'); } };
    // Centre du rond à 1,4 D et 1,4 D : deux lignes de construction depuis l'origine.
    await page.keyboard.press('l'); await humanSketch(page, 0, 0); await typed([9, 0.2], '1.4*D', '0'); await typed([14.2, 8], '1.4*D', '90'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await pick([4, 0], [14, 7]); await page.getByRole('button', { name: 'Construction' }).click(); await page.waitForTimeout(200);
    await page.keyboard.press('c'); await humanSketch(page, 14, 14); await typed([17, 15], '1.2*D');
    await page.keyboard.press('l'); for (const [x, y] of [[12, 0], [3, 0], [3, 13], [9.5, 18]]) await humanSketch(page, x, y); await page.keyboard.press('Escape');
    await page.keyboard.press('l'); for (const [x, y] of [[12, 0], [18.6, 10.1]]) await humanSketch(page, x, y); await page.keyboard.press('Escape');
    // Contour posé à peu près (loin du coin du corps, où le point serait fixé), puis coté.
    const dim = async (pts, expr) => { await page.keyboard.press('d'); for (const p of pts) await humanSketch(page, ...p); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(expr); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
    await dim([[3, 6]], '1.4*D'); await dim([[0, 0], [3, 0]], '0.6*D'); await dim([[6, 0], [12, 0]], '0.4*D');
    await shot(page, 'cmp7-105a-aile');
    for (const l of [[7.75, 16], [14.3, 5.06]]) { await pick(l, [18.2, 18.3]); await page.getByRole('button', { name: 'Tangente' }).click(); await page.waitForTimeout(400); }
    await shot(page, 'cmp7-105-aile');
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
    await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    for (const b of await page.locator('#dialog .profiles input').all()) await b.check(); // le rond et le bas de l'aile
    await page.locator('#dialog .drow', { hasText: 'Direction' }).locator('select').selectOption({ label: 'Symétrique' });
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('0.2*D');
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
  await step('fig. 110 D = 8, 12, 14, 10 : toute la pièce suit', async () => {
    for (const d of [8, 12, 14, 10]) {
      await page.getByRole('button', { name: 'Paramètres' }).click();
      await page.locator('#dialog .prow', { hasText: 'd' }).first().locator('input[type=number]').fill(String(d));
      await page.getByRole('button', { name: 'OK' }).click();
      // Bouts des ailes à 1,4 D + 0,6 D, haut à 2 D ; base Ø2D.
      await expect.poll(async () => { const b = await size(page); return [4 * d, 2 * d, 2 * d].every((x, i) => Math.abs(x - b[i]) < 0.06); }, { timeout: 30000 }).toBe(true);
      expect(Math.abs((await volume(page)) / d ** 3 - VOL)).toBeLessThan(0.012);
      await page.waitForTimeout(500); await shot(page, `cmp7-110-d${d}`);
    }
  });
  await step('fig. 108 filetage intérieur M10', async () => {
    const v0 = await volume(page), n0 = await triangles(page);
    await cmd(page, 'Filetage');
    const a = await page.evaluate(() => { const c = window.camlcadView.camera.position; return Math.atan2(c.y, c.x) + Math.PI; }); // paroi du fond, vue par le haut
    await humanClick(page, await worldPoint(page, [5 * Math.cos(a), 5 * Math.sin(a), 9]));
    await expect(page.locator('#dialog')).toContainText('trou Ø10, long de 10 mm');
    await expect(page.locator('#dialog .drow', { hasText: 'Pas' }).locator('input')).toHaveValue('1.5');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => triangles(page), { timeout: 30000 }).toBeGreaterThan(n0 + 200);
    // Trou Ø10 lu au nominal, comme Fusion : resserré au Ø intérieur, filets compris (de la matière en plus).
    expect(await code(page)).toMatch(/cylinder ~r:5\.01 ~h:10\. \(\) - Cad_parts\.Thread\.tap ~d:10\. ~pitch:1\.5/);
    expect(await volume(page)).toBeGreaterThan(v0 + 50); expect(await volume(page)).toBeLessThan(v0 + 200);
    await page.waitForTimeout(500); await shot(page, 'cmp7-108-filetage');
  });
});

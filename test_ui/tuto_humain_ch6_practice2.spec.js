// Black Book ch. 6, Practice 2 (écrou annulaire à encoches) au clic humain, d'après les seules
// cotes de la figure, toutes en fonction du paramètre D (captures « p62-* ») : couronne Ø1,8D
// haute de 0,3D sur un plan décalé de 0,1D, encoches de 0,2D en réseau, noyau Ø1,5D haut de
// 0,5D, alésage Ø D ; puis D = 5, 6, 8 et 10 : tout suit, volume en D³.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, code, humanClick, humanSketch, worldPoint } from './lib.js';
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });
// Boîte et volume (mm³) du maillage affiché.
const measure = (page) => page.evaluate(() => {
  const g = window.camlcadView.part.geometry, p = g.attributes.position, ix = g.index?.array, n = ix ? ix.length : p.count; g.computeBoundingBox();
  let v = 0; const c = (i) => { const k = ix ? ix[i] : i; return [p.getX(k), p.getY(k), p.getZ(k)]; };
  for (let i = 0; i < n; i += 3) { const [a, b, d] = [c(i), c(i + 1), c(i + 2)]; v += (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6; }
  const b = g.boundingBox; return { box: [b.max.x - b.min.x, b.min.z, b.max.z].map((x) => Math.round(x * 100) / 100 + 0), v };
});
test('ch. 6 Practice 2 : écrou annulaire paramétré, au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  const feats = async (n) => { await expect(page.locator('#timeline .feat')).toHaveCount(n); await page.waitForTimeout(500); };
  const home = async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await page.keyboard.press('f'); await page.waitForTimeout(400); };
  const sketchOn = async (name) => { await page.locator('#tree .row', { hasText: name }).first().click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400); };
  const typed = async (at, ...vs) => { await page.mouse.move(...await sketchPoint(page, ...at), { steps: 3 }); await page.keyboard.type(vs.join('\t').split('\t')[0]); if (vs[1]) { await page.keyboard.press('Tab'); await page.keyboard.type(vs[1]); } await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
  const circle = async (v) => { await page.locator('[data-tool=circle]').click(); await humanSketch(page, 0, 0); await typed([4, 1], v); };
  const extrude = async (v, { op, dir } = {}) => {
    await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    if (op) await row(page, 'Opération').locator('select').selectOption({ label: op });
    if (dir) await row(page, 'Direction').locator('select').selectOption({ label: dir });
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(v);
  };
  const finish = async () => { await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e'); };
  await open(page);
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#param-new-name').fill('D'); await page.locator('#param-new-value').fill('10');
  await page.getByRole('button', { name: '+ Ajouter' }).click(); await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: 'Plan décalé' }).click();
  await row(page, 'Distance').locator('input').fill('0,1*D'); await shot(page, 'p62-1-plan'); await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => code(page)).toContain('Geom.Plane.offset (0.1 *. d) Geom.Plane.xy');
  const plane = page.locator('#tree .row', { hasText: 'Construction (1)' }).locator('xpath=following-sibling::*[1]');
  const onPlane = async () => { await plane.click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400); };
  await onPlane(); await circle('1.8*D'); await finish();
  await extrude('0.3*D'); await shot(page, 'p62-2-couronne'); await page.keyboard.press('Enter'); await feats(1);
  // Encoches : un rectangle par le centre taille deux encoches opposées ; six fois sur le tour.
  await onPlane(); await page.locator('[data-tool=crect]').click(); await humanSketch(page, 0, 0); await typed([3, 6], '0.2*D', '2*D'); await shot(page, 'p62-3-encoche'); await finish();
  await extrude('0.3*D', { op: 'Couper', dir: 'Un côté' }); await page.keyboard.press('Enter'); await feats(2);
  await page.locator('#timeline .feat').last().click(); await cmd(page, 'Réseau');
  await row(page, 'Type').locator('select').selectOption({ label: 'Circulaire' });
  await row(page, 'Nombre').last().locator('input').fill('6'); await expect(row(page, 'Angle total').locator('input')).toHaveValue('360');
  await shot(page, 'p62-4-reseau'); await page.getByRole('button', { name: 'OK' }).click(); await feats(3); await home(); await shot(page, 'p62-5-dents');
  // Noyau et alésage : une esquisse, deux régions.
  await sketchOn('Plan XY'); await circle('1.5*D'); await circle('1*D'); await finish();
  await expect(page.locator('#dialog .profiles input')).toHaveCount(2); await page.locator('#dialog .profiles input').nth(1).check();
  await extrude('D/2'); await shot(page, 'p62-6-noyau'); await page.keyboard.press('Enter'); await feats(4);
  await page.keyboard.press('e'); await page.locator('#tree .row', { hasText: /esquisse/ }).last().click();
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.locator('#dialog .profiles input').nth(0).uncheck(); await page.locator('#dialog .profiles input').nth(1).check();
  await extrude('0.5*D', { op: 'Couper', dir: 'Un côté' }); await shot(page, 'p62-7-alesage'); await page.keyboard.press('Enter'); await feats(5);
  await home(); await shot(page, 'p62-8-ecrou');
  for (const d of [10, 8, 6, 5]) {
    if (d !== 10) {
      await page.getByRole('button', { name: 'Paramètres' }).click();
      await page.locator('#dialog .prow', { hasText: 'd' }).first().locator('input[type=number]').fill(String(d)); await page.getByRole('button', { name: 'OK' }).click();
    }
    // à 0,03 mm près (facettes)
    await expect.poll(async () => { const { box } = await measure(page); return [1.8 * d, 0, 0.5 * d].every((x, i) => Math.abs(x - box[i]) < 0.03); }, { timeout: 30000 }).toBe(true);
    // Noyau π/4 (1,5² − 1) / 2 et dents (π (0,9² − 0,75²) − 6 × 0,0301) × 0,3 : 0,670 D³.
    const { v } = await measure(page); expect(Math.abs(v / d ** 3 - 0.67)).toBeLessThan(0.006);
    await page.waitForTimeout(400); await shot(page, `p62-9-d${d}`);
  }
});

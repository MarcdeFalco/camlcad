// Black Book ch. 5, Practice 8 (coulisseau) au clic humain, d'après les seules cotes de la figure
// (captures « pr8-* ») : demi-profil coté, extrudé de 150, symétrie de la pièce, bloc 75 × 50 × 25
// esquissé sur le dessus, perçages Ø20 (profond de 25) et Ø10 (profond de 50) par leurs
// distances aux bords.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, humanClick, humanSketch } from './lib.js';
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });
test('Practice 8 (ch. 5) au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  const feats = async (n) => { await expect(page.locator('#timeline .feat')).toHaveCount(n); await page.waitForTimeout(500); };
  const typed = async (at, v, w) => { await page.mouse.move(...await sketchPoint(page, ...at), { steps: 3 }); await page.keyboard.type(String(v)); await page.keyboard.press('Tab'); await page.keyboard.type(String(w)); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
  const fit = async () => { await page.keyboard.press('f'); await page.waitForTimeout(400); };
  const home = async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await fit(); };
  const extrude = async (d) => {
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
    await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(d));
  };
  await open(page);
  // Demi-profil : dessus du plateau (75 / 2), 15, aile de 15, 15, pied de 25, 15, retour à l'axe.
  await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
  await page.keyboard.press('l'); await humanSketch(page, 0, 0);
  await typed([20, 1], 37.5, 0); await fit();
  await typed([38, -8], 15, 90);
  // Sous le plateau, l'aile : le pied dépasse de 15.
  await typed([45, -15], 15, 90); await fit();
  await typed([52, -22], 15, 90); await fit();
  await typed([40, -30], 25, 90);
  await typed([27, -24], 15, 90);
  await humanSketch(page, 0, -15); await humanSketch(page, 0, 0); await page.waitForTimeout(400);
  await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
  await shot(page, 'pr8-1-profil');
  await extrude(150); await page.keyboard.press('Enter'); await feats(1);
  await cmd(page, 'Symétrie'); await expect(page.locator('#dialog')).toContainText('SYMÉTRIE DE LA PIÈCE');
  await row(page, 'Plan').locator('select').selectOption({ label: 'Plan YZ' }); await page.getByRole('button', { name: 'OK' }).click();
  await feats(2); await home(); await shot(page, 'pr8-2-plateau');
  const y = await page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); return [g.boundingBox.min.y, g.boundingBox.max.y]; });
  // Bloc 75 × 50 depuis le sommet avant du plateau (accroché).
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [20, y[0] + 30, 0])); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500); await fit();
  await page.locator('[data-tool=rect]').click(); await humanSketch(page, -37.5, y[0]); await typed([10, y[0] + 30], 75, 50);
  await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
  await shot(page, 'pr8-3-bloc');
  await extrude(25); await page.keyboard.press('Enter'); await feats(3); await home();
  const hole = async (at, a, b, dia, depth) => {
    await page.getByRole('button', { name: 'Perçage' }).click(); await humanClick(page, await worldPoint(page, at)); await expect(page.locator('#dialog')).toContainText('PERÇAGE');
    await shot(page, `pr8-4-percage-${dia}`);
    await row(page, 'Distance au bord 1').locator('input').fill(String(a)); await row(page, 'Distance au bord 2').locator('input').fill(String(b));
    await row(page, 'Diamètre').locator('input').fill(String(dia));
    await row(page, 'Traversant').locator('input').uncheck(); await row(page, 'Profondeur').locator('input').fill(String(depth));
    await shot(page, `pr8-5-percage-${dia}`);
    await page.getByRole('button', { name: 'OK' }).click();
  };
  await hole([20, y[0] + 8, 25], 25, 37.5, 20, 25); await feats(4);
  await hole([25, y[0], 20], 12.5, 37.5, 10, 50); await feats(5);
  await home(); await shot(page, 'pr8-6-piece');
  // 281,25 + 93,75 − π·10²·25 (7,85) − π·5²·50 (3,93) + croisement des deux trous (1,52).
  await cmd(page, 'Propriétés');
  expect(Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1])).toBeCloseTo(364.7, 0);
  await page.getByRole('button', { name: 'Fermer' }).click();
  expect(await page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.max.x - b.min.x, b.max.y - b.min.y, b.min.z, b.max.z].map((v) => Math.round(v * 10) / 10 + 0); })).toEqual([105, 150, -30, 25]);
});

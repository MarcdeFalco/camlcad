// Black Book ch. 5, Practice 7 (bloc à filetage) au clic humain, d'après les seules cotes de la
// figure (captures « pr7-* ») : demi-section cotée (100, 60 à 140°, 30, 70, rainure à 100° haute
// de 20), poche 30 × 60 dans la pente, symétrie de la pièce, tige Ø60 × 50 filetée M60 × 5,5,
// fente de 15. La profondeur de la fente (38) n'est pas cotée dans le livre : lue sur la figure.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });
const volume = async (page) => {
  await cmd(page, 'Propriétés');
  const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  await page.getByRole('button', { name: 'Fermer' }).click();
  return v;
};
test('Practice 7 (ch. 5) au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  const feats = (n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
  const plane = async () => { await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400); };
  const typed = async (at, v, w) => { await page.mouse.move(...await sketchPoint(page, ...at), { steps: 3 }); await page.keyboard.type(String(v)); if (w != null) { await page.keyboard.press('Tab'); await page.keyboard.type(String(w)); } await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
  const fit = async () => { await page.keyboard.press('f'); await page.waitForTimeout(400); };
  const dim = async (a, b, v) => { await page.keyboard.press('d'); await humanSketch(page, ...a); if (b) await humanSketch(page, ...b); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(v)); await page.keyboard.press('Enter'); await page.waitForTimeout(300); };
  const extrude = async (d, { op, dir } = {}) => {
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
    await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    if (op) await row(page, 'Opération').locator('select').selectOption({ label: op });
    if (dir) await row(page, 'Direction').locator('select').selectOption({ label: dir });
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(d));
  };
  await open(page);
  await step('demi-section', async () => {
    await plane();
    await page.keyboard.press('l'); await humanSketch(page, 0, 0);
    await typed([30, 1], 50, 0); await fit();
    await typed([70, -25], 60, 130); await fit();
    await typed([88, -60], 30, 140); await fit();
    await typed([50, -76], 70, 90); await fit();
    await humanSketch(page, 14, -57); await humanSketch(page, 0, -57); await humanSketch(page, 0, 0); await page.waitForTimeout(400);
    await expect(page.locator('#sketch-status')).not.toContainText('⚠');
    await shot(page, 'pr7-1-section');
    await dim([50, -75.96], [16.3, -66.5], 100);
    // Profondeur de la rainure : deux points choisis, « Écart y ».
    await page.keyboard.press('Escape'); await page.locator('[data-tool=select]').click();
    const [a, b] = await page.evaluate(() => { const s = window.camlcadSketch, l = s.lines[4]; return l.map((i) => [s.pts[i].x, s.pts[i].y]); });
    await humanSketch(page, ...a); await page.keyboard.down('Shift'); await humanSketch(page, ...b); await page.keyboard.up('Shift');
    await page.getByRole('button', { name: 'Écart y' }).click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('20'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await shot(page, 'pr7-2-angle');
    await extrude(100, { dir: 'Symétrique' }); await page.keyboard.press('Enter'); await feats(1); await page.waitForTimeout(500);
  });
  const home = async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await fit(); };
  await step('logement 30 × 60 dans la pente', async () => {
    await home(); await plane(); await fit();
    await page.keyboard.press('l'); await humanSketch(page, 50, 0); await humanSketch(page, 76, -31); await humanSketch(page, 50, -31); await humanSketch(page, 50, 0); await page.waitForTimeout(300);
    await dim([60, -31], null, 30);
    const m = await page.evaluate(() => { const s = window.camlcadSketch, l = s.lines[0]; return l.map((i) => [s.pts[i].x, s.pts[i].y]); });
    await dim([(m[0][0] + m[1][0]) / 2, (m[0][1] + m[1][1]) / 2], [65, m[1][1]], 50);
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await shot(page, 'pr7-3-logement');
    await extrude(60, { op: 'Couper', dir: 'Symétrique' }); await page.keyboard.press('Enter'); await feats(2); await page.waitForTimeout(500);
  });
  await step('toute la pièce symétrisée par le plan YZ', async () => {
    await cmd(page, 'Symétrie'); await expect(page.locator('#dialog')).toContainText('SYMÉTRIE DE LA PIÈCE');
    await row(page, 'Plan').locator('select').selectOption({ label: 'Plan YZ' }); await page.getByRole('button', { name: 'OK' }).click();
    await feats(3); await page.waitForTimeout(500); await home(); await shot(page, 'pr7-4-bloc');
  });
  expect(await volume(page)).toBe(1037); // 1101,08 − 64,35, affiché au cm³
  const onFace = async (at) => { await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, at)); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500); };
  await step('tige Ø60 × 50', async () => {
    await onFace([20, 20, 0]);
    await page.locator('[data-tool=circle]').click(); await humanSketch(page, 0, 0); await typed([20, 8], 60);
    await extrude(50); await page.keyboard.press('Enter'); await feats(4); await page.waitForTimeout(500); await home();
  });
  await step('filetage M60 × 5,5', async () => {
    await cmd(page, 'Filetage');
    const d = await page.evaluate(() => { const c = window.camlcadView.camera.position; return Math.atan2(c.y, c.x); });
    await humanClick(page, await worldPoint(page, [30 * Math.cos(d), 30 * Math.sin(d), 25]));
    await expect(page.locator('#dialog')).toContainText('arbre Ø60, long de 50 mm');
    await row(page, 'Pas').locator('input').fill('5.5');
    await shot(page, 'pr7-5-filetage'); await page.keyboard.press('Enter');
    await feats(5); await expect.poll(() => triangles(page), { timeout: 60000 }).toBeGreaterThan(3000); await page.waitForTimeout(500);
  });
  await step('fente de 15', async () => {
    await onFace([12, 12, 50]);
    await page.locator('[data-tool=crect]').click(); await humanSketch(page, 0, 0); await typed([12, 25], 15, 70);
    await shot(page, 'pr7-6-fente');
    await extrude(-38, { op: 'Couper' }); await shot(page, 'pr7-7-fente'); await page.keyboard.press('Enter'); await feats(6);
    await page.waitForTimeout(800); await home(); await shot(page, 'pr7-8-piece');
  });
  // Bloc 1036,7 + tige filetée 125,4 (filet triangulaire de 0,6134 pas : π·50·(ri² + ri·re + re²)/3, 36 côtés) − fente 31,9.
  const v = await volume(page); expect(Math.abs(v - 1130.2)).toBeLessThan(1);
  expect(await page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z].map((v) => Math.round(v * 10) / 10 + 0); })).toEqual([-88.6, 88.6, -50, 50, -76, 50]);
});

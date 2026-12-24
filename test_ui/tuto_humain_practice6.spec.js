// Black Book ch. 5, Practice 6 (support en V) au clic humain, d'après les seules cotes de la
// figure (captures « pr6-* ») : prisme 220 × 110 × 140, barre 380 × 35 × 55, trous Ø20 à 20 mm du
// bout et 27,5 mm du bord (distances tapées dans le dialogue Perçage), logement 20 × 20 × 50 au
// sommet. Demi-pièces dessinées depuis l'origine, puis symétrie par le plan YZ.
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
test('Practice 6 (ch. 5) au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  const feats = (n) => expect(page.locator('#timeline .feat')).toHaveCount(n);
  const plane = async () => { await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400); };
  const typed = async (v, w) => { await page.keyboard.type(String(v)); await page.keyboard.press('Tab'); await page.keyboard.type(String(w)); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
  const symExtrude = async (d, op) => {
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
    await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    if (op) await row(page, 'Opération').locator('select').selectOption({ label: op });
    await row(page, 'Direction').locator('select').selectOption({ label: 'Symétrique' });
    await page.locator('#gizmo-field').click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type(String(d));
  };
  const mirror = async () => { // la dernière étape de la frise, par le plan YZ
    await page.locator('#timeline .feat').last().click(); await cmd(page, 'Symétrie');
    await row(page, 'Plan').locator('select').selectOption({ label: 'Plan YZ' }); await page.getByRole('button', { name: 'OK' }).click();
  };
  await open(page);
  await step('demi-triangle 110 × 110, extrudé de 140', async () => {
    await plane();
    await page.keyboard.press('l'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 30, 1), { steps: 3 }); await typed(110, 0); await page.keyboard.press('Escape');
    await page.keyboard.press('f'); await page.waitForTimeout(400);
    await page.keyboard.press('l'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 1, 30), { steps: 3 }); await typed(110, 90); await page.keyboard.press('Escape');
    await page.keyboard.press('f'); await page.waitForTimeout(400);
    await page.keyboard.press('l'); await humanSketch(page, 0, 110); await humanSketch(page, 110, 0); await page.keyboard.press('Escape');
    await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
    await shot(page, 'pr6-1-triangle');
    await symExtrude(140); await shot(page, 'pr6-2-extrusion'); await page.keyboard.press('Enter');
    await feats(1); await page.waitForTimeout(500);
  });
  await step('demi-barre 190 × 35, extrudée de 55', async () => {
    await page.locator('#home').click(); await page.waitForTimeout(400);
    await plane();
    await page.locator('[data-tool=rect]').click(); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 40, 20), { steps: 3 }); await typed(190, 35);
    await page.keyboard.press('f'); await page.waitForTimeout(400);
    await shot(page, 'pr6-3-barre');
    await symExtrude(55); await page.keyboard.press('Enter');
    await feats(2);
    await page.locator('#home').click(); await page.waitForTimeout(600); await page.keyboard.press('f'); await page.waitForTimeout(500);
    await shot(page, 'pr6-4-demi');
  });
  await step('trou Ø20 à 20 et 27,5 des bords', async () => {
    await page.getByRole('button', { name: 'Perçage' }).click();
    await humanClick(page, await worldPoint(page, [172, 3, 35]));
    await expect(page.locator('#dialog')).toContainText('PERÇAGE');
    await shot(page, 'pr6-5-percage');
    const d = [1, 2].map((i) => row(page, `Distance au bord ${i}`).locator('input'));
    await d[0].fill('20'); await d[1].fill('27.5');
    await row(page, 'Diamètre').locator('input').fill('20');
    await shot(page, 'pr6-6-percage');
    await page.getByRole('button', { name: 'OK' }).click();
    await feats(3);
    expect(await code(page)).toMatch(/let repere = Face\.on \w+ "[^"]+" in/); // le trou suit sa face
  });
  await step('toute la pièce symétrisée par le plan YZ', async () => {
    await page.getByRole('button', { name: 'Pousser/tirer' }).click(); // commande abandonnée pour une autre : son clic de face aussi
    await cmd(page, 'Symétrie');
    await expect(page.locator('#dialog')).toContainText('SYMÉTRIE DE LA PIÈCE');
    await expect(page.locator('#hint')).toBeHidden();
    await row(page, 'Plan').locator('select').selectOption({ label: 'Plan YZ' });
    await shot(page, 'pr6-7-symetrie'); await page.getByRole('button', { name: 'OK' }).click();
    await feats(4); await page.waitForTimeout(500); await page.keyboard.press('f'); await page.waitForTimeout(500);
  });
  await step('logement 20 × 20 × 50 au sommet', async () => {
    await plane();
    await page.keyboard.press('f'); await page.waitForTimeout(400);
    // Ligne depuis le sommet de la pièce (accroché), 20 à 45° de l'horizontale, puis deux angles droits.
    await page.mouse.move(...await sketchPoint(page, 0, 95)); for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -200); await page.waitForTimeout(60); }
    await page.keyboard.press('l'); await humanSketch(page, 0, 110);
    expect(await page.evaluate(() => { const p = window.camlcadSketch.pts[0]; return [p.x, p.y, p.fixed]; })).toEqual([0, 110, true]);
    await page.mouse.move(...await sketchPoint(page, 10, 98), { steps: 3 }); await typed(20, 45);
    await page.mouse.move(...await sketchPoint(page, 5, 86), { steps: 3 }); await typed(20, 90);
    await page.mouse.move(...await sketchPoint(page, -10, 90), { steps: 3 }); await typed(20, 90);
    await humanSketch(page, 0, 110); await page.waitForTimeout(300);
    await expect(page.locator('#sketch-status')).not.toContainText('⚠');
    await shot(page, 'pr6-8-carre');
    await symExtrude(50, 'Couper'); await shot(page, 'pr6-9-logement'); await page.keyboard.press('Enter');
    await feats(5); await page.waitForTimeout(500);
    await page.locator('#home').click(); await page.waitForTimeout(600); await page.keyboard.press('f'); await page.waitForTimeout(500); await shot(page, 'pr6-10-piece');
  });
  // Prisme 1694 + barre hors du prisme 2 × (80 + 17,5) × 35 × 55 = 375,375 − trous 2 × π·10²·35 (21,99) − logement 20.
  await expect.poll(() => volume(page)).toBeCloseTo(2027.4, 0);
  expect(await page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.min.x, b.max.x, b.min.y, b.max.y, b.min.z, b.max.z].map((v) => Math.round(v * 10) / 10 + 0); })).toEqual([-190, 190, -70, 70, 0, 110]);
  // Les deux trous Ø20 sont centrés à 20 des bouts, sur l'axe.
  expect(await page.evaluate(() => { const p = window.camlcadView.part.geometry.attributes.position, n = [0, 0]; for (let i = 0; i < p.count; i++) [-170, 170].forEach((x, k) => { if (Math.abs(Math.hypot(p.getX(i) - x, p.getY(i)) - 10) < 0.02) n[k]++; }); return n.map((c) => c > 40); })).toEqual([true, true]);
});

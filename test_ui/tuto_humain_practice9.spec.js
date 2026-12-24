// Black Book ch. 5, Practice 9 (levier) au clic humain, d'après les seules cotes de la figure
// (captures « pr9-* ») : Ø80 et Ø50 à 150, deux tangentes, semelle de 10, bossages de 40 et 25
// par les régions de la même esquisse, perçages Ø40 et Ø25 centrés sur les bords ronds,
// nervure de 10 du haut du grand bossage au haut du petit.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, humanClick, humanSketch } from './lib.js';
const row = (page, l) => page.locator('#dialog .drow', { hasText: l });
test('Practice 9 (ch. 5) au clic humain', async ({ page }) => {
  test.setTimeout(300000);
  const feats = async (n) => { await expect(page.locator('#timeline .feat')).toHaveCount(n); await page.waitForTimeout(500); };
  const fit = async () => { await page.keyboard.press('f'); await page.waitForTimeout(400); };
  const home = async () => { await page.locator('#home').click(); await page.waitForTimeout(600); await fit(); };
  const circle = async (x, y, d) => { await page.keyboard.press('c'); await humanSketch(page, x, y); await page.mouse.move(...await sketchPoint(page, x + d / 4, y + 1), { steps: 3 }); await page.keyboard.type(String(d)); await page.keyboard.press('Enter'); await page.waitForTimeout(200); };
  await open(page);
  await page.locator('#tree .row', { hasText: 'Plan XY' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400);
  await circle(0, 0, 80);
  await page.mouse.move(...await sketchPoint(page, 0, 0)); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
  // Entraxe 150 : ligne de construction tapée depuis le centre.
  await page.keyboard.press('l'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 70, 2), { steps: 3 }); await page.keyboard.type('150'); await page.keyboard.press('Tab'); await page.keyboard.type('0'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  await fit();
  await page.locator('[data-tool=select]').click(); await humanSketch(page, 60, 0); await page.getByRole('button', { name: 'Construction' }).click(); await page.waitForTimeout(200);
  await circle(150, 0, 50); await fit();
  await shot(page, 'pr9-1-cercles');
  for (const s of [1, -1]) {
    await page.keyboard.press('l'); await humanSketch(page, 14, 37.5 * s); await humanSketch(page, 163, 21.4 * s); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    for (const [x, y] of [[-28.3, 28.3], [174.8, -3]]) {
      await page.locator('[data-tool=select]').click(); await humanSketch(page, 80, 32 * s);
      await page.keyboard.down('Shift'); await humanSketch(page, x, y); await page.keyboard.up('Shift');
      await page.getByRole('button', { name: 'Tangente' }).click(); await page.waitForTimeout(400);
    }
  }
  await shot(page, 'pr9-2-tangentes');
  await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
  await expect(page.locator('#dialog')).toContainText('EXTRUSION'); await shot(page, 'pr9-3-regions');
  await page.keyboard.type('10'); await shot(page, 'pr9-4-semelle'); await page.keyboard.press('Enter'); await feats(1);
  for (const [at, h] of [[[-20, -20, 0], 40], [[150, -15, 0], 25]]) {
    await page.keyboard.press('e'); await page.locator('#tree .row', { hasText: 'esquisse1' }).click(); await expect(page.locator('#dialog')).toContainText('EXTRUSION');
    await humanClick(page, await worldPoint(page, at)); await page.keyboard.type(String(h)); await shot(page, `pr9-5-bossage-${h}`); await page.keyboard.press('Enter'); await page.waitForTimeout(700);
  }
  await feats(3); await home(); await shot(page, 'pr9-6-bossages');
  const plane = async () => { await page.locator('#tree .row', { hasText: 'Plan XZ' }).click(); await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(400); await fit(); };
  await plane();
  await page.keyboard.press('l'); await humanSketch(page, 40, 40); await humanSketch(page, 125, 25); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await cmd(page, 'Nervure'); await expect(page.locator('#dialog')).toContainText('NERVURE');
  await row(page, 'Épaisseur').locator('input').fill('10'); await shot(page, 'pr9-7-nervure'); await page.keyboard.press('Enter'); await feats(4); await home();
  for (const [at, d, n] of [[[0, -3, 40], 40, 5], [[150, -2, 25], 25, 6]]) {
    await page.getByRole('button', { name: 'Perçage' }).click(); await humanClick(page, await worldPoint(page, at)); await expect(page.locator('#dialog')).toContainText('centre du bord rond');
    await row(page, 'Diamètre').locator('input').fill(String(d)); await shot(page, `pr9-8-percage-${d}`); await page.getByRole('button', { name: 'OK' }).click(); await feats(n);
  }
  await home(); await shot(page, 'pr9-9-piece');
  await cmd(page, 'Propriétés');
  // Semelle tangente 132,94, bossages, moins les trous : 250,65 ; nervure entre les deux bossages : 19,18.
  const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  expect(Math.abs(v - 269.5)).toBeLessThan(0.6);
  await page.getByRole('button', { name: 'Fermer' }).click();
  // Les hauteurs vont aux bons bossages, et la nervure touche le petit jusqu'à la semelle.
  expect(await code(page)).toMatch(/rib ~t:10\. ~on:\S+ ~from:\(Geom\.V2\.v 125\.(0\d)? 25\.\) ~upto:\(Geom\.V2\.v 40\. 40\.\) resultat\d+/);
  expect(await page.evaluate(() => { const p = window.camlcadView.part.geometry.attributes.position, z = [0, 0]; for (let i = 0; i < p.count; i++) { const k = p.getX(i) < 0 ? 0 : p.getX(i) > 160 ? 1 : -1; if (k >= 0) z[k] = Math.max(z[k], p.getZ(i)); } return z.map(Math.round); })).toEqual([40, 25]);
});

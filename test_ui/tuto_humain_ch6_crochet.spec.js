// Black Book ch. 6, Practical 1 (crochet) comme un utilisateur (captures « cmp6-* ») : cercle
// Ø120, ligne de 40 partie du quadrant haut (accroche de quadrant), arc par trois points en
// bas, Ajuster (sans éclat d'arc près du point de contact), congé R20 entre la ligne et le
// cercle (congé d'esquisse ligne / arc), puis un tuyau Ø25 le long du chemin, d'un seul tenant.
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, humanClick, humanSketch } from './lib.js';
const step = async (name, f) => f();
test('ch. 6 Practical 1 : crochet au clic humain', async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.getByRole('button', { name: 'Esquisse' }).click(); await humanClick(page, await worldPoint(page, [25, 25, 0]));
  await step('fig. 92 cercle, ligne, arc', async () => {
    await page.keyboard.press('c'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 20, 5), { steps: 3 });
    await page.keyboard.type('120'); await page.keyboard.press('Enter');
    await page.keyboard.press('f'); await page.waitForTimeout(300);
    await page.mouse.move(...await sketchPoint(page, 0, 20)); for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }
    await page.keyboard.press('l'); await humanSketch(page, 0, 60); await page.mouse.move(...await sketchPoint(page, 0.5, 90), { steps: 3 });
    await page.keyboard.type('40'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
    // Le pied de la ligne est le quadrant haut du cercle (x du centre), pas un point à côté.
    const foot = await page.evaluate(() => window.camlcadSketch.pts[1]);
    expect(foot.x).toBeCloseTo(0, 6); expect(foot.y).toBeCloseTo(60, 6);
    await cmd(page, 'Arc 3 points');
    await humanSketch(page, 49.7, -33.6); await humanSketch(page, 71, -20.6); await humanSketch(page, 59.1, -25.2);
    await shot(page, 'cmp6-92-arc');
  });
  await step('fig. 93 ajuster', async () => {
    await page.keyboard.press('t'); await humanSketch(page, 60, 0);
    await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(2); // l'arc R30 reste entier
    await shot(page, 'cmp6-93-ajuste');
  });
  await step('fig. 94 congé R20 entre la ligne et le cercle', async () => {
    await page.getByRole('button', { name: 'Congé' }).click(); await humanSketch(page, 0, 60);
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('20'); await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.camlcadSketch.arcs.length)).toBe(3);
    await expect(page.locator('#sketch-status')).not.toContainText('⚠');
    await shot(page, 'cmp6-94-conge');
  });
  await step('fig. 98-100 tuyau Ø25', async () => {
    await page.locator('#sketch-pipe').click();
    await expect(page.locator('#dialog')).toContainText('TUYAU');
    await page.locator('#dialog .drow', { hasText: 'Rayon' }).locator('input').fill('12.5');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => triangles(page), { timeout: 60000 }).toBeGreaterThan(0);
    expect(await code(page)).toMatch(/sweep \(Profile\.circle ~r:12\.5\)/); // chemin d'un seul tenant
    await page.locator('#home').click(); await page.waitForTimeout(500); await shot(page, 'cmp6-100-crochet');
  });
});

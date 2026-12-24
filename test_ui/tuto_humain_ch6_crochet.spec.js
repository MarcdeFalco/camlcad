// Black Book ch. 6, Practical 1 (crochet) comme un utilisateur (captures « cmp6-* ») : cercle
// Ø120, ligne de 40 partie du quadrant haut (accroche de quadrant), arc par trois points en
// bas, Ajuster (sans éclat d'arc près du point de contact), congé R20 entre la ligne et le
// cercle (congé d'esquisse ligne / arc) ; comme le livre ensuite : plan décalé au haut du chemin,
// profil Ø25, commande Balayage (chemin et profil déjà dessinés), congé de 10 sur l'arête
// circulaire du bout (disque cliqué, puis le tube).
import { test, expect } from './fixtures.js';
import { cmd, open, shot, sketchPoint, worldPoint, code, triangles, clickAt, humanClick, humanSketch } from './lib.js';
const volume = async (page) => {
  await cmd(page, 'Propriétés');
  const v = Number((await page.locator('#props-volume').textContent()).match(/([\d.]+) cm³/)[1]);
  await page.getByRole('button', { name: 'Fermer' }).click();
  return v;
};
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
  await step('fig. 95 Terminer : le chemin est gardé', async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click();
    await expect.poll(async () => (await code(page)).match(/let%sketch \w+/g)?.length).toBe(1);
  });
  await step('fig. 96-97 plan décalé jusqu’au haut du chemin, profil Ø25', async () => {
    await page.locator('#home').click(); await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Plan décalé' }).click();
    await page.locator('#tree .row', { hasText: 'Plan XZ' }).click();
    await page.locator('#dialog .drow', { hasText: 'Distance' }).locator('input').fill('100');
    await shot(page, 'cmp6-96-plan'); await page.getByRole('button', { name: 'OK' }).click();
    await page.locator('#tree .row', { hasText: /plan\d/ }).last().click();
    await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(500);
    await page.keyboard.press('c'); await humanSketch(page, 0, 0); await page.mouse.move(...await sketchPoint(page, 6, 1), { steps: 3 });
    await page.keyboard.type('25'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
    expect(await page.evaluate(() => { const s = window.camlcadSketch, c = s.circles[0]; return [s.pts[c.c].x, s.pts[c.c].y, c.r]; })).toEqual([0, 0, 12.5]); // au bout de la ligne
    await shot(page, 'cmp6-97-profil');
    await page.getByRole('button', { name: "Terminer l'esquisse" }).click();
    if (await page.locator('#dialog').isVisible()) await page.getByRole('button', { name: 'Annuler' }).click(); // E proposé : le livre ne l'extrude pas
  });
  await step('fig. 98 Balayage : profil le long du chemin', async () => {
    await page.locator('#home').click(); await page.waitForTimeout(400);
    await cmd(page, 'Balayage');
    await expect(page.locator('#dialog')).toContainText('BALAYAGE');
    await expect(page.locator('#dialog')).toContainText('esquisse'); // le profil, choisi d'office
    await shot(page, 'cmp6-98-balayage'); await page.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => triangles(page), { timeout: 60000 }).toBeGreaterThan(0);
    // π 12,5² × longueur du chemin (ligne 22,5, congé R20, arc R60 de 220°, arc R30).
    const v = await volume(page); expect(v).toBeGreaterThan(130); expect(v).toBeLessThan(155);
  });
  await step('fig. 99-100 congé 10 sur l’arête circulaire du bout', async () => {
    const before = await volume(page);
    await page.getByRole('button', { name: 'Ajuster' }).click(); await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Congé' }).click();
    await clickAt(page, await worldPoint(page, [71.46, -21.71, 5])); // le disque du bout
    await expect(page.locator('#hint')).toContainText('seconde face');
    await clickAt(page, await worldPoint(page, [67, -22.2, 12.4])); // le tube
    await expect(page.locator('#dialog')).toContainText('cercle Ø25');
    await page.locator('#dialog .drow', { hasText: 'Rayon' }).locator('input').fill('10');
    const t0 = await triangles(page); await page.getByRole('button', { name: 'OK' }).click();
    await expect.poll(() => triangles(page), { timeout: 60000 }).not.toBe(t0);
    const v = await volume(page); expect(v).toBeLessThan(before); expect(v).toBeGreaterThan(before - 2);
    await page.mouse.move(...await worldPoint(page, [71.46, -21.71, 0])); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -200); await page.waitForTimeout(60); }
    await page.waitForTimeout(400); await shot(page, 'cmp6-100-crochet');
  });
});

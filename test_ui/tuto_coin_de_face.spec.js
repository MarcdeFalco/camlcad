// Point accroché à un coin de la face d'appui : il suit la face. Boîte de largeur « largeur »,
// esquisse sur le dessus, rectangle partant du coin opposé à l'origine (accroché), extrudé ;
// la largeur passe de 20 à 40 : le bossage reste dans le coin (écrit « Face.point_x boite1 "haut" "2" »).
import { test, expect } from './fixtures.js';
import { open, shot, worldPoint, clickAt, clickSketch, sketchPoint, code } from './lib.js';

const bbox = (page) => page.evaluate(() => { const g = window.camlcadView.part.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.max.x, b.max.y, b.max.z].map((v) => Math.round(v)); });
test('coin de face qui suit la largeur', async ({ page }) => {
  await open(page, 'nouveau');
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#param-new-name').fill('largeur'); await page.locator('#param-new-value').fill('20');
  await page.getByRole('button', { name: '+ Ajouter' }).click();
  await page.getByRole('button', { name: 'OK' }).click();
  await page.getByRole('button', { name: 'Boîte' }).click();
  await page.getByRole('button', { name: 'OK' }).click(); // 20 × 20 × 10
  await page.locator('#timeline .feat', { hasText: 'boite' }).dblclick();
  const lit = page.locator('#dialog .lit').nth(0); // x : la largeur
  await lit.getByRole('button', { name: 'ƒx' }).click();
  await lit.locator('.promote input').fill('largeur');
  await lit.getByRole('button', { name: 'créer' }).click();
  await expect.poll(() => code(page)).toMatch(/Geom\.V3\.v largeur 20\. 10\./);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Ajuster' }).click();
  await clickAt(page, await worldPoint(page, [10, 10, 10]));
  await page.getByRole('button', { name: 'Esquisse' }).click();
  await expect(page.locator('#palette')).toBeVisible(); await page.waitForTimeout(600); // la vue se tourne vers la face
  // Rectangle depuis le coin (20, 20) de la face, vers l'intérieur : 8 × 6.
  await page.locator('[data-tool=rect]').click(); await clickSketch(page, 19.7, 19.8);
  await page.mouse.move(...await sketchPoint(page, 15, 16), { steps: 3 });
  await page.keyboard.type('8'); await page.keyboard.press('Tab'); await page.keyboard.type('6'); await page.keyboard.press('Enter');
  const c = await page.evaluate(() => window.camlcadSketch.cons.filter((x) => x.expr?.startsWith('Face.point')).map((x) => x.expr));
  expect(c).toHaveLength(2); // le coin, par la face
  await expect(page.locator('#sketch-status')).toContainText('Entièrement contrainte');
  await page.getByRole('button', { name: "Terminer l'esquisse" }).click(); await page.keyboard.press('e');
  await expect(page.locator('#dialog')).toContainText('EXTRUSION');
  await page.keyboard.type('5'); await page.keyboard.press('Enter');
  await expect(page.locator('#timeline .feat')).toHaveCount(2);
  await expect.poll(() => bbox(page)).toEqual([20, 20, 15]);
  expect(await code(page)).toMatch(/hdistance p\d+ p\d+ \(Face\.point_x boite1 "haut" "\d"\)/);
  await shot(page, '410-coin-de-face');
  // La largeur double : le bossage reste dans le coin (x max = 40, toujours 15 de haut).
  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page.locator('#dialog .prow', { hasText: 'largeur' }).locator('input[type=number]').fill('40');
  await page.getByRole('button', { name: 'OK' }).click();
  await expect.poll(() => bbox(page)).toEqual([40, 20, 15]);
  const top = await page.evaluate(() => { const g = window.camlcadView.part.geometry, p = g.attributes.position; let lo = Infinity; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 14.9) lo = Math.min(lo, p.getX(i)); return Math.round(lo); });
  expect(top).toBe(32); // le bossage de 8 commence à 40 − 8
  await shot(page, '411-coin-de-face-40');
  // L'esquisse se rouvre, son coin à la nouvelle place.
  await page.locator('#tree .row', { hasText: /esquisse\d/ }).dblclick();
  await expect(page.locator('#palette')).toBeVisible();
  await expect(page.locator('#sketch-status')).not.toContainText('⚠');
});
